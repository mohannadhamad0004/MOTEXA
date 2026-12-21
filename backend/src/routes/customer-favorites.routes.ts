import { Router, type RequestHandler } from "express";
import { prisma } from "../prisma.js";
import { requireCustomer } from "../middleware/auth.middleware.js";
import { createLimiter } from "../services/auth-session.service.js";
import { openForBusiness } from "../services/provider-suspension.js";
import { freeDriverWhere } from "../services/tow-dispatch.js";
import { shortName } from "../services/tow-cards.js";

// Mounted under the authenticated catalog. Never accept an owner from the client.
export const customerFavorites = Router();
customerFavorites.use(requireCustomer, (_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

// Saving providers must never consume a customer's order or dispatch quota.
const writes = createLimiter("customer-favorites", 60, 60_000);
const limitWrites: RequestHandler = async (_req, res, next) => {
  if (await writes.hit(res.locals.authUser.id)) return next();
  res.set("Retry-After", "60").status(429).json({ success: false, code: "RATE_LIMITED", message: "Please try again later." });
};

const publicTruck = { verificationStatus: "APPROVED", archivedAt: null, company: openForBusiness } as const;
const publicDriver = { approval: "APPROVED", user: { status: "ACTIVE" }, company: openForBusiness } as const;

function target(kind: string, id: string) {
  if (!id || id.length > 64) return null;
  switch (kind) {
    case "shop": return { shopId: id };
    case "company": return { companyId: id };
    case "truck": return { truckId: id };
    case "driver": return { driverId: id };
    default: return null;
  }
}

customerFavorites.get("/", async (_req, res) => {
  const customerId = res.locals.authUser.id;
  const saved = await prisma.customerFavorite.findMany({
    where: { customerId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { shopId: true, companyId: true, driverId: true, truckId: true },
  });
  const ids = (key: keyof typeof saved[number]) => saved.flatMap(row => row[key] ? [row[key]!] : []);
  const shops = ids("shopId"), companies = ids("companyId"), trucks = ids("truckId"), drivers = ids("driverId");
  const cards = new Map<string, { kind: string; id: string; name: string; nameAr?: string | null; companyId?: string; companyName?: string }>();
  await Promise.all([
    shops.length && prisma.partsShopProfile.findMany({
      where: { ...openForBusiness, id: { in: shops } }, select: { id: true, shopName: true, shopNameAr: true },
    }).then(rows => rows.forEach(s => cards.set("shop:" + s.id, { kind: "shop", id: s.id, name: s.shopName, nameAr: s.shopNameAr }))),
    companies.length && prisma.towCompanyProfile.findMany({
      where: { ...openForBusiness, id: { in: companies } }, select: { id: true, companyName: true },
    }).then(rows => rows.forEach(c => cards.set("company:" + c.id, { kind: "company", id: c.id, name: c.companyName }))),
    trucks.length && prisma.truck.findMany({
      where: { ...publicTruck, id: { in: trucks } },
      select: { id: true, make: true, model: true, year: true, companyId: true, company: { select: { companyName: true } } },
    }).then(rows => rows.forEach(t => cards.set("truck:" + t.id, {
      kind: "truck", id: t.id, name: [t.make, t.model, t.year].filter(Boolean).join(" "),
      companyId: t.companyId, companyName: t.company.companyName,
    }))),
    drivers.length && prisma.towDriver.findMany({
      where: { ...publicDriver, id: { in: drivers } },
      select: { id: true, user: { select: { fullName: true } }, companyId: true, company: { select: { companyName: true } } },
    }).then(rows => rows.forEach(d => cards.set("driver:" + d.id, {
      kind: "driver", id: d.id, name: shortName(d.user.fullName),
      companyId: d.companyId, companyName: d.company.companyName,
    }))),
  ]);
  const favorites = saved.map(row => {
    if (row.shopId) return cards.get("shop:" + row.shopId);
    if (row.companyId) return cards.get("company:" + row.companyId);
    if (row.driverId) return cards.get("driver:" + row.driverId);
    return cards.get("truck:" + row.truckId);
  }).filter(Boolean);
  res.json({ success: true, favorites });
});

customerFavorites.put("/:kind/:id", limitWrites, async (req, res) => {
  const customerId: string = res.locals.authUser.id;
  const { kind, id } = req.params;
  if (typeof kind !== "string" || typeof id !== "string") return res.sendStatus(400);
  const link = target(kind, id);
  if (!link) return res.status(400).json({ success: false, message: "Invalid favorite." });
  const found = await prisma.$transaction(async tx => {
    const select = { id: true };
    const visible = kind === "shop" ? await tx.partsShopProfile.findFirst({ where: { id, ...openForBusiness }, select })
      : kind === "company" ? await tx.towCompanyProfile.findFirst({ where: { id, ...openForBusiness }, select })
      : kind === "truck" ? await tx.truck.findFirst({ where: { id, ...publicTruck }, select })
      : await tx.towDriver.findFirst({ where: { id, ...freeDriverWhere() }, select });
    if (!visible) return false;
    const added = await tx.customerFavorite.createMany({ data: [{ customerId, ...link }], skipDuplicates: true });
    if (added.count) await tx.auditLog.create({ data: { actorId: customerId, action: "CUSTOMER_FAVORITE_ADDED", targetId: id, details: { kind } } });
    return true;
  });
  if (!found) return res.status(404).json({ success: false, message: "Favorite not available." });
  res.json({ success: true });
});

customerFavorites.delete("/:kind/:id", limitWrites, async (req, res) => {
  const customerId: string = res.locals.authUser.id;
  const { kind, id } = req.params;
  if (typeof kind !== "string" || typeof id !== "string") return res.sendStatus(400);
  const link = target(kind, id);
  if (!link) return res.status(400).json({ success: false, message: "Invalid favorite." });
  await prisma.$transaction(async tx => {
    const removed = await tx.customerFavorite.deleteMany({ where: { customerId, ...link } });
    if (removed.count) await tx.auditLog.create({ data: { actorId: customerId, action: "CUSTOMER_FAVORITE_REMOVED", targetId: id, details: { kind } } });
  });
  res.json({ success: true });
});
