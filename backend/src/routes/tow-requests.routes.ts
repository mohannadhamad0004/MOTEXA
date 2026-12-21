import towInsights from "./tow-ai.routes.js";
import { limits } from "../middleware/rate-limit.js";
import { lockProvider, openForBusiness, SUSPENDED_PROVIDER } from "../services/provider-suspension.js";
import { errorBody } from "../services/error-codes.js";
import { DOCUMENTS_EXPIRED_MESSAGE, expiredDocuments, hasExpiredDocument, noExpiredDocument } from "../services/truck-eligibility.js";
import { Router } from "express";
import express from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../prisma.js";
import { readPair } from "../geo.js";
import { requireAuth, requireCustomer, requireTowProvider } from "../middleware/auth.middleware.js";
import { notify, requireVerifiedProvider } from "../services/provider-onboarding.js";
import { DispatchError, checkRequestedDriver, endTrail, freeDrivers, openOffer, routeNewRequest, stageOf } from "../services/tow-dispatch.js";
import { isActiveTow, towJobPoint, towLocationForStaff } from "../services/tow-privacy.js";
import { driverCards, nearestFreeDriver } from "../services/tow-cards.js";
import { CreateReceiptError, createOnce, readCreateKey } from "../services/create-receipt.js";
import { haversineKm } from "../geo.js";

// Tow requests: a customer asks one approved tow company for a tow; the company accepts with one of its trucks.
//  - /api/requests/tow/*     CUSTOMER, only their own requests.
//  - /api/tow/me/requests/*  TOW_PROVIDER, only their own company's requests.
//
// State machine (anything else is 409). Every transition is one atomic conditional update + an AuditLog row.
//   REQUESTED  -> ACCEPTED     company  (picks its own APPROVED + AVAILABLE truck; the truck becomes BUSY)
//   REQUESTED  -> DECLINED     company  (reason required)
//   ACCEPTED   -> EN_ROUTE     company
//   EN_ROUTE   -> IN_PROGRESS  company
//   IN_PROGRESS-> COMPLETED    company  (the truck is released)
//   REQUESTED | ACCEPTED -> CANCELLED   customer (reason optional)
//   ACCEPTED   -> CANCELLED    company  (reason required; the truck is released)
// A released truck becomes AVAILABLE only if it is still APPROVED, otherwise OUT_OF_SERVICE.
// Drivers (services/tow-dispatch.ts): a request may go to one FREE driver of the company (driverId) or to the company (auto-assigned
// when exactly one driver is free, else the owner assigns). A job with a driver is accepted and moved ONLY by that driver
// (/driver/jobs/*); the company endpoints below then refuse accept / status, but the company still cancels and reassigns.
// Every change notifies the other side.
// Privacy: the company sees the customer's NAME and what they typed (phone, addresses); never the email.
// The customer never sees plates, the company's phone, or documents.
const router = Router();
router.use("/tow/insights", towInsights);

const ACTIVE = ["REQUESTED", "ACCEPTED", "EN_ROUTE", "IN_PROGRESS"] as const;
const CHOICES = ["NEAREST", "COMPANY", "DRIVER"] as const;
const STATUSES = ["REQUESTED", "ACCEPTED", "DECLINED", "EN_ROUTE", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
type Status = (typeof STATUSES)[number];
/** What the company may move an accepted job to, and the status it must come from. */
const NEXT: Record<string, { from: Status; stamp: "enRouteAt" | "inProgressAt" | "completedAt" }> = {
  EN_ROUTE: { from: "ACCEPTED", stamp: "enRouteAt" },
  IN_PROGRESS: { from: "EN_ROUTE", stamp: "inProgressAt" },
  COMPLETED: { from: "IN_PROGRESS", stamp: "completedAt" },
};

class HttpError extends Error {
  constructor(public code: number, message: string, public extra: object = {}) {
    super(message);
  }
}
const PROBLEMS = ["WONT_START", "ACCIDENT", "FLAT_TIRE", "OVERHEATING", "OUT_OF_FUEL", "OTHER"] as const;
const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const idParam = (v: unknown) => String(v);
const send = (res: any, e: unknown, label: string) => {
  if (e instanceof CreateReceiptError) return res.status(e.status).json(errorBody(e.message));
  if (e instanceof HttpError) return res.status(e.code).json(errorBody(e.message, e.extra));
  if (e instanceof DispatchError) return res.status(e.code).json(errorBody(e.message));
  console.error(`${label}:`, e);
  return res.status(500).json(errorBody("Internal server error."));
};
const log = (tx: Prisma.TransactionClient, actorId: string, action: string, targetId: string, details: object = {}) =>
  tx.auditLog.create({ data: { actorId, action, targetId, details } });

const customerSide = [requireAuth, requireCustomer, express.json()];
// a company can work on requests only after MOTEXA approved its application
const companySide = [requireAuth, requireTowProvider, requireVerifiedProvider, express.json()];

const include = {
  company: { select: { id: true, companyName: true, city: true, verificationStatus: true, suspendedAt: true } },
  customer: { select: { id: true, fullName: true } }, // never the email
  assignedTruck: { select: { id: true, plateNumber: true } },
  driver: { select: { id: true, phone: true, userId: true, user: { select: { fullName: true } } } },
  trail: { select: { lat: true, lng: true, at: true }, orderBy: { at: "desc" }, take: 1 },
  requestedDriver: { select: { id: true, user: { select: { fullName: true } } } },
  review: { select: { stars: true, comment: true } },
} satisfies Prisma.TowRequestInclude;
type Row = Prisma.TowRequestGetPayload<{ include: typeof include }>;

const timeline = (r: Row) =>
  (
    [
      ["REQUESTED", r.createdAt],
      ["ACCEPTED", r.acceptedAt],
      ["DECLINED", r.declinedAt],
      ["EN_ROUTE", r.enRouteAt],
      ["ARRIVED", r.arrivedAt],
      ["LOADING", r.loadingAt],
      ["IN_PROGRESS", r.inProgressAt],
      ["DELIVERED", r.deliveredAt],
      ["COMPLETED", r.completedAt],
      ["CANCELLED", r.cancelledAt],
    ] as [string, Date | null][]
  )
    .filter(([, at]) => !!at)
    .map(([status, at]) => ({ status, at }));

const truckSnapshot = (r: Row) =>
  r.assignedTruckType ? { type: r.assignedTruckType, make: r.assignedTruckMake, model: r.assignedTruckModel, year: r.assignedTruckYear } : null;

const common = (r: Row) => ({
  id: r.id,
  status: r.status,
  pickupAddress: r.pickupAddress,
  dropoffAddress: r.dropoffAddress,
  contactPhone: r.contactPhone,
  vehicle: { make: r.vehicleMake, model: r.vehicleModel, year: r.vehicleYear },
  // map points, only ever in the customer's and the receiving company's view
  pickup: r.pickupLat !== null && r.pickupLng !== null ? { lat: r.pickupLat, lng: r.pickupLng } : null,
  dropoff: r.dropoffLat !== null && r.dropoffLng !== null ? { lat: r.dropoffLat, lng: r.dropoffLng } : null,
  problemType: r.problemType,
  notes: r.notes,
  declineReason: r.declineReason,
  cancelReason: r.cancelReason,
  cancelledBy: r.cancelledBy,
  timeline: timeline(r),
  stage: stageOf(r),
  arrivedAt: r.arrivedAt,
  loadingAt: r.loadingAt,
  deliveredAt: r.deliveredAt,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

type Cards = Awaited<ReturnType<typeof driverCards>>;
/** The customer sees the responsible company's name and the driver's public card. */
const customerView = (r: Row, cards: Cards) => {
  const card = r.driverId ? cards.get(r.driverId) ?? null : null;
  return {
    ...common(r),
    contactPhone: undefined, // the number the customer typed is not echoed back
    company: { id: r.company.id, name: r.company.companyName, city: r.company.city, verified: r.company.verificationStatus === "APPROVED" },
    truck: truckSnapshot(r),
    canCancel: ["REQUESTED", "ACCEPTED", "EN_ROUTE"].includes(r.status) && !r.loadingAt, // not once the car is being loaded
    // after the driver is on the way, cancelling still works but needs a reason and the company is told
    cancelWarning: r.status === "EN_ROUTE",
    // the open offer: the customer sees how long it waits; a request nobody answered in time says so
    offerExpiresAt: r.status === "REQUESTED" ? r.offerExpiresAt : null,
    timedOut: r.status === "CANCELLED" && r.cancelledBy === "SYSTEM",
    distanceMeters: r.distanceMeters,
    canChat: !!r.driverId && isActiveTow(r.status),
    canReadChat: !!r.driverId && !!r.acceptedAt,
    canReview: r.status === "COMPLETED" && !!r.driverId && !r.review,
    reviewed: r.review ? { stars: r.review.stars, comment: r.review.comment } : null,
    choiceMode: r.choiceMode,
    distanceKm: r.pickupLat !== null && r.pickupLng !== null && r.dropoffLat !== null && r.dropoffLng !== null ? Math.round(haversineKm({ lat: r.pickupLat, lng: r.pickupLng }, { lat: r.dropoffLat, lng: r.dropoffLng }) * 10) / 10 : null, // straight line, not the road
    driver: card ? { ...card, live: towJobPoint(r) } : null,
    requestedDriver: r.requestedDriver ? { id: r.requestedDriver.id, firstName: r.requestedDriver.user.fullName.trim().split(/\s+/)[0] } : null,
  };
};
const viewAll = async (rows: Row[]) => {
  const cards = await driverCards(rows.map((r) => r.driverId).filter((x): x is string => !!x));
  return rows.map((r) => customerView(r, cards));
};

/** What the company sees: the customer's name (not email) and its own truck, plate included. */
const companyView = (r: Row) => ({
  ...common(r),
  ...towLocationForStaff(r),
  customerName: isActiveTow(r.status) ? r.customer.fullName : r.customer.fullName.trim().split(/\s+/)[0],
  truck: truckSnapshot(r) ? { ...truckSnapshot(r), id: r.assignedTruck?.id ?? null, plateNumber: r.assignedTruck?.plateNumber ?? null } : null,
  driver: r.driver ? { id: r.driver.id, name: r.driver.user.fullName, phone: r.driver.phone, live: towJobPoint(r) } : null,
  requestedDriver: r.requestedDriver ? { id: r.requestedDriver.id, name: r.requestedDriver.user.fullName } : null,
  canReassign: !r.company.suspendedAt && (r.status === "REQUESTED" || r.status === "ACCEPTED" || r.status === "EN_ROUTE"),
});

const statusFilter = (q: unknown) => {
  if (q === undefined || q === "") return undefined;
  if (typeof q !== "string" || !STATUSES.includes(q as never)) throw new HttpError(400, "Invalid status filter.");
  return q as Status;
};

/** Gives the truck back after a job ends or is cancelled. Only a truck still marked BUSY is touched. */
async function releaseTruck(tx: Prisma.TransactionClient, truckId: string | null) {
  if (!truckId) return;
  const truck = await tx.truck.findUnique({ where: { id: truckId }, select: { verificationStatus: true, archivedAt: true, files: { select: { purpose: true, expiresAt: true } } } });
  if (!truck) return;
  // The job that just ended is finished normally. Only afterwards is the truck held back if it may not take NEW work.
  const eligible = truck.verificationStatus === "APPROVED" && !truck.archivedAt && expiredDocuments(truck.files).length === 0;
  await tx.truck.updateMany({
    where: { id: truckId, operationalStatus: "BUSY" },
    data: { operationalStatus: eligible ? "AVAILABLE" : "OUT_OF_SERVICE" },
  });
}

// =====================================================================
// Customer
// =====================================================================

const phoneOk = (v: string) => /^[0-9+()\-\s]{6,20}$/.test(v) && v.replace(/\D/g, "").length >= 5;

router.post("/requests/tow", ...customerSide, limits.create, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const b = req.body ?? {};
    let companyId = text(b.companyId, 64);
    const pickupAddress = text(b.pickupAddress, 300);
    const dropoffAddress = text(b.dropoffAddress, 300);
    const contactPhone = text(b.contactPhone, 20);
    const vehicleMake = text(b.vehicleMake, 60);
    const vehicleModel = text(b.vehicleModel, 60);
    const notes = b.notes === undefined || b.notes === null || b.notes === "" ? null : text(b.notes, 500);
    // optional: one FREE driver of that company (else the request goes to the company)
    let driverId = b.driverId === undefined || b.driverId === null || b.driverId === "" ? null : text(b.driverId, 64);
    // how the customer chose: the nearest available driver, a company, or one driver
    const mode: (typeof CHOICES)[number] = CHOICES.includes(b.mode) ? b.mode : driverId ? "DRIVER" : "COMPANY";
    if (mode === "DRIVER" && !driverId) throw new HttpError(400, "driverId is required to choose a driver.");
    if (mode === "COMPANY") driverId = null;
    if (!companyId && mode === "COMPANY") throw new HttpError(400, "companyId is required.");
    if (!pickupAddress || pickupAddress.length < 3) throw new HttpError(400, "Pickup address is required.");
    if (!dropoffAddress || dropoffAddress.length < 3) throw new HttpError(400, "Destination address is required.");
    if (!contactPhone || !phoneOk(contactPhone)) throw new HttpError(400, "A valid contact phone number is required.");
    if (!vehicleMake || !vehicleModel) throw new HttpError(400, "Car make and model are required.");
    if (typeof b.problemType !== "string" || !PROBLEMS.includes(b.problemType as never)) throw new HttpError(400, `problemType is required: ${PROBLEMS.join(", ")}.`);
    const problemType = b.problemType as (typeof PROBLEMS)[number];
    const pickup = readPair(b, "pickupLat", "pickupLng", "Pickup location");
    if ("error" in pickup) throw new HttpError(400, pickup.error);
    const dropoff = readPair(b, "dropoffLat", "dropoffLng", "Destination location");
    if ("error" in dropoff) throw new HttpError(400, dropoff.error);
    const y = b.vehicleYear;
    if (y !== undefined && y !== null && !(Number.isInteger(y) && y >= 1950 && y <= new Date().getFullYear() + 1)) throw new HttpError(400, "Car year is invalid.");

    const key = readCreateKey(req.get("Idempotency-Key"));
    const id = await prisma.$transaction(tx => createOnce(tx, me.id, "tow-request", key, b, async () => {
      if (mode === "DRIVER" && !companyId) {
        const dr = await tx.towDriver.findFirst({ where: { id: driverId!, approval: "APPROVED", company: openForBusiness }, select: { companyId: true } });
        if (!dr) throw new HttpError(404, "Driver not found.");
        companyId = dr.companyId;
      }
      if (mode === "NEAREST") {
        if (pickup.lat === null || pickup.lng === null) throw new HttpError(400, "Pickup location is required to find the nearest driver.");
        const best = await nearestFreeDriver(tx, { lat: pickup.lat, lng: pickup.lng });
        if (!best) throw new HttpError(409, "No driver is available right now. Choose a company or try again soon.");
        companyId = best.companyId;
        driverId = best.id;
      }
      await lockProvider(tx, "TOW_COMPANY", companyId!);
      const company = await tx.towCompanyProfile.findFirst({ where: { id: companyId!, ...openForBusiness }, select: { id: true } });
      if (!company) throw new HttpError(404, "Company not found.");
      const available = await tx.truck.count({ where: { companyId: company.id, verificationStatus: "APPROVED", operationalStatus: "AVAILABLE", archivedAt: null, ...noExpiredDocument() } });
      if (!available) throw new HttpError(409, "This company has no available truck right now.");
      const active = await tx.towRequest.findFirst({ where: { customerId: me.id, companyId: company.id, status: { in: [...ACTIVE] } }, select: { id: true } });
      if (active) throw new HttpError(409, "You already have an active request with this company.", { existingRequestId: active.id });
      if (mode === "COMPANY" && !(await freeDrivers(tx, company.id)).length) {
        throw new HttpError(409, "No driver is available at this company right now. Choose another company or try again soon.");
      }
      if (driverId) await checkRequestedDriver(tx, company.id, driverId);
      const created = await tx.towRequest.create({
        data: { customerId: me.id, companyId: company.id, ...(driverId ? { driverId, ...(mode === "DRIVER" ? { requestedDriverId: driverId } : {}) } : {}), choiceMode: mode, pickupAddress, dropoffAddress, contactPhone, vehicleMake, vehicleModel, vehicleYear: y ?? null, problemType, notes, pickupLat: pickup.lat, pickupLng: pickup.lng, dropoffLat: dropoff.lat, dropoffLng: dropoff.lng },
      });
      await log(tx, me.id, "TOW_REQUEST_CREATED", created.id, { companyId: company.id, driverId });
      await routeNewRequest(created.id, tx);
      return created.id;
    }));
    const row = await prisma.towRequest.findUniqueOrThrow({ where: { id, customerId: me.id }, include });
    return res.status(201).json({ success: true, request: (await viewAll([row]))[0] });
  } catch (e) {
    // the partial unique index (one active request per customer + company) caught a double tap / second device
    if ((e as { code?: string }).code === "P2002") return send(res, new HttpError(409, "You already have an active request with this company."), "Tow request create error");
    return send(res, e, "Tow request create error");
  }
});

router.get("/requests/tow", ...customerSide, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const status = statusFilter(req.query.status);
    const rows = await prisma.towRequest.findMany({ where: { customerId: me.id, ...(status ? { status } : {}) }, include, orderBy: { updatedAt: "desc" }, take: 100 });
    return res.json({ success: true, requests: await viewAll(rows) });
  } catch (e) {
    return send(res, e, "Tow requests list error");
  }
});

const ownRequest = async (res: any, id: string) => {
  const me = res.locals.authUser as { id: string };
  const row = await prisma.towRequest.findFirst({ where: { id, customerId: me.id }, include });
  if (!row) throw new HttpError(404, "Request not found.");
  return row;
};

router.get("/requests/tow/:id", ...customerSide, async (req, res) => {
  try {
    return res.json({ success: true, request: (await viewAll([await ownRequest(res, idParam(req.params.id))]))[0] });
  } catch (e) {
    return send(res, e, "Tow request error");
  }
});

router.patch("/requests/tow/:id/cancel", ...customerSide, limits.cancel, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const reason = req.body?.reason === undefined || req.body.reason === null || req.body.reason === "" ? null : text(req.body.reason, 500);
    const current = await ownRequest(res, idParam(req.params.id));
    if (current.loadingAt || !["REQUESTED", "ACCEPTED", "EN_ROUTE"].includes(current.status)) {
      throw new HttpError(409, "This request can no longer be cancelled.");
    }
    // free until the driver is on the way; after that a reason is required and the company is warned
    const late = current.status === "EN_ROUTE";
    if (late && !reason) throw new HttpError(400, "Please give a reason: your driver is already on the way.");
    await prisma.$transaction(async (tx) => {
      // Atomic on the status we read: a request that moved on in the meantime (e.g. EN_ROUTE) is refused.
      const done = await tx.towRequest.updateMany({
        where: { id: current.id, customerId: me.id, status: current.status, driverId: current.driverId, loadingAt: null },
        data: { status: "CANCELLED", cancelledAt: new Date(), cancelledBy: "CUSTOMER", cancelReason: reason },
      });
      if (!done.count) throw new HttpError(409, "This request can no longer be cancelled.");
      const fresh = await tx.towRequest.findUniqueOrThrow({ where: { id: current.id }, select: { assignedTruckId: true } });
      await releaseTruck(tx, fresh.assignedTruckId);
      await endTrail(tx, current.id, current.driverId);
      await log(tx, me.id, "TOW_REQUEST_CANCELLED", current.id, { by: "CUSTOMER", reason, late });
    });
    const owner = await prisma.towCompanyProfile.findUniqueOrThrow({ where: { id: current.companyId }, select: { userId: true } });
    await notify([owner.userId, ...(current.driver ? [current.driver.userId] : [])], ["Tow request cancelled", "تم إلغاء طلب سحب"], late ? ["The customer cancelled after the driver was on the way.", "ألغى الزبون بعد أن كان السائق في الطريق."] : ["The customer cancelled the request.", "ألغى الزبون الطلب."]);
    return res.json({ success: true, request: (await viewAll([await ownRequest(res, current.id)]))[0] });
  } catch (e) {
    return send(res, e, "Tow request cancel error");
  }
});

// =====================================================================
// Tow company
// =====================================================================

async function myCompany(res: any) {
  const me = res.locals.authUser as { id: string };
  const c = await prisma.towCompanyProfile.findUnique({ where: { userId: me.id }, select: { id: true, verificationStatus: true, suspendedAt: true } });
  if (!c) throw new HttpError(404, "No tow company is linked to this account.");
  return c;
}
const companyRequest = async (res: any, id: string) => {
  const company = await myCompany(res);
  const row = await prisma.towRequest.findFirst({ where: { id, companyId: company.id }, include });
  if (!row) throw new HttpError(404, "Request not found.");
  return { company, row };
};
const REJECTED_MSG = "Your company application was rejected. You cannot accept or decline new requests.";

router.get("/tow/me/requests", ...companySide, async (req, res) => {
  try {
    const company = await myCompany(res);
    const status = statusFilter(req.query.status);
    const rows = await prisma.towRequest.findMany({ where: { companyId: company.id, ...(status ? { status } : {}) }, include, orderBy: { updatedAt: "desc" }, take: 100 });
    return res.json({ success: true, requests: rows.map(companyView) });
  } catch (e) {
    return send(res, e, "Company requests list error");
  }
});

router.get("/tow/me/requests/:id", ...companySide, async (req, res) => {
  try {
    const { row } = await companyRequest(res, idParam(req.params.id));
    return res.json({ success: true, request: companyView(row) });
  } catch (e) {
    return send(res, e, "Company request error");
  }
});

router.patch("/tow/me/requests/:id/accept", ...companySide, limits.dispatch, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const { company, row } = await companyRequest(res, idParam(req.params.id));
    if (company.verificationStatus === "REJECTED") throw new HttpError(403, REJECTED_MSG);
    if (row.driverId) throw new HttpError(409, "This job is with a driver: the driver accepts it (or reassign it).");
    if (row.offerExpiresAt && row.offerExpiresAt.getTime() <= Date.now()) throw new HttpError(409, "This offer has expired.");
    const truckId = text(req.body?.truckId, 64);
    if (!truckId) throw new HttpError(400, "truckId is required.");
    await prisma.$transaction(async (tx) => {
      await lockProvider(tx, "TOW_COMPANY", company.id);
      if (!await tx.towCompanyProfile.findFirst({ where: { id: company.id, ...openForBusiness }, select: { id: true } })) {
        throw new HttpError(409, SUSPENDED_PROVIDER);
      }
      // Another company's truck looks like it does not exist.
      const truck = await tx.truck.findFirst({ where: { id: truckId, companyId: company.id } });
      if (!truck) throw new HttpError(404, "Truck not found.");
      // Atomic claim: only an APPROVED + AVAILABLE truck can be taken, and only once.
      const claimed = await tx.truck.updateMany({
        where: { id: truck.id, companyId: company.id, verificationStatus: "APPROVED", operationalStatus: "AVAILABLE", archivedAt: null, ...noExpiredDocument() },
        data: { operationalStatus: "BUSY" },
      });
      if (!claimed.count) {
        // say WHY when the cause is an expired document, so the company knows what to renew
        const expired = await tx.truck.findFirst({ where: { id: truck.id, ...hasExpiredDocument() }, select: { id: true } });
        if (expired) throw new HttpError(409, DOCUMENTS_EXPIRED_MESSAGE, { reason: "DOCUMENTS_EXPIRED" });
        throw new HttpError(409, "This truck is not available. Choose an approved, available truck.");
      }
      const now = new Date();
      const moved = await tx.towRequest.updateMany({
        where: { id: row.id, companyId: company.id, driverId: null, status: "REQUESTED", ...openOffer(now) },
        data: {
          status: "ACCEPTED",
          acceptedAt: now,
          assignedTruckId: truck.id,
          assignedTruckType: truck.truckType,
          assignedTruckMake: truck.make,
          assignedTruckModel: truck.model,
          assignedTruckYear: truck.year,
        },
      });
      if (!moved.count) throw new HttpError(409, "This request is no longer waiting for an answer."); // rolls the truck claim back
      await log(tx, me.id, "TOW_REQUEST_ACCEPTED", row.id, { truckId: truck.id });
    });
    await notify([row.customerId], ["Your tow is accepted", "تم قبول طلب السحب"], [`${row.company.companyName} accepted your request.`, `قبلت ${row.company.companyName} طلبك.`]);
    return res.json({ success: true, request: companyView((await companyRequest(res, row.id)).row) });
  } catch (e) {
    return send(res, e, "Tow request accept error");
  }
});

router.patch("/tow/me/requests/:id/decline", ...companySide, limits.dispatch, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const { company, row } = await companyRequest(res, idParam(req.params.id));
    if (company.verificationStatus === "REJECTED") throw new HttpError(403, REJECTED_MSG);
    const reason = text(req.body?.reason, 500);
    if (!reason) throw new HttpError(400, "A reason is required to decline.");
    await prisma.$transaction(async (tx) => {
      const done = await tx.towRequest.updateMany({ where: { id: row.id, companyId: company.id, status: "REQUESTED" }, data: { status: "DECLINED", declinedAt: new Date(), declineReason: reason } });
      if (!done.count) throw new HttpError(409, "This request is no longer waiting for an answer.");
      await log(tx, me.id, "TOW_REQUEST_DECLINED", row.id, { reason });
    });
    await notify([row.customerId, ...(row.driver && row.driver.userId !== me.id ? [row.driver.userId] : [])], ["Tow request declined", "تم رفض طلب السحب"], [reason, reason]);
    return res.json({ success: true, request: companyView((await companyRequest(res, row.id)).row) });
  } catch (e) {
    return send(res, e, "Tow request decline error");
  }
});

router.patch("/tow/me/requests/:id/status", ...companySide, limits.dispatch, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const { row } = await companyRequest(res, idParam(req.params.id));
    const to = req.body?.status;
    const step = typeof to === "string" ? NEXT[to] : undefined;
    if (!step) throw new HttpError(400, "status must be EN_ROUTE, IN_PROGRESS or COMPLETED.");
    if (row.driverId) throw new HttpError(409, "Only the assigned driver updates this job.");
    await prisma.$transaction(async (tx) => {
      const done = await tx.towRequest.updateMany({ where: { id: row.id, companyId: row.companyId, status: step.from }, data: { status: to as Status, [step.stamp]: new Date() } });
      if (!done.count) throw new HttpError(409, `A request can only move to ${to} from ${step.from}.`);
      if (to === "COMPLETED") await releaseTruck(tx, row.assignedTruckId);
      await log(tx, me.id, `TOW_REQUEST_${to}`, row.id, {});
    });
    await notify([row.customerId], ["Your tow was updated", "تم تحديث طلب السحب"], [`Status: ${String(to).toLowerCase().replace("_", " ")}.`, `الحالة: ${to}.`]);
    return res.json({ success: true, request: companyView((await companyRequest(res, row.id)).row) });
  } catch (e) {
    return send(res, e, "Tow request status error");
  }
});

// The company may cancel an ACCEPTED or EN_ROUTE job (not once towing started). Reason required; the truck is released.
router.patch("/tow/me/requests/:id/cancel", ...companySide, limits.cancel, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const { row } = await companyRequest(res, idParam(req.params.id));
    const reason = text(req.body?.reason, 500);
    if (!reason) throw new HttpError(400, "A reason is required to cancel.");
    await prisma.$transaction(async (tx) => {
      const done = await tx.towRequest.updateMany({
        where: { id: row.id, companyId: row.companyId, status: { in: ["ACCEPTED", "EN_ROUTE"] } },
        data: { status: "CANCELLED", cancelledAt: new Date(), cancelledBy: "COMPANY", cancelReason: reason },
      });
      if (!done.count) throw new HttpError(409, "Only an accepted or on-the-way request can be cancelled.");
      await releaseTruck(tx, row.assignedTruckId);
      await endTrail(tx, row.id, row.driverId);
      await log(tx, me.id, "TOW_REQUEST_CANCELLED", row.id, { by: "COMPANY", reason });
    });
    await notify([row.customerId, ...(row.driver && row.driver.userId !== me.id ? [row.driver.userId] : [])], ["Tow request cancelled", "تم إلغاء طلب السحب"], [reason, reason]);
    return res.json({ success: true, request: companyView((await companyRequest(res, row.id)).row) });
  } catch (e) {
    return send(res, e, "Tow request company cancel error");
  }
});

export default router;
