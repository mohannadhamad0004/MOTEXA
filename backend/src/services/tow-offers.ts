// Open tow offers that nobody answered in time (TOW_OFFER_MINUTES, default 3).
//  - "Nearest available": the job is re-offered to the next nearest FREE driver that was not tried yet (possibly another company);
//    when nobody is left it ends like the others.
//  - "Choose a company" / "Choose a driver": it ends (CANCELLED by SYSTEM, reason TIMEOUT); the customer is told and can choose
//    another company or driver.
// Every change is audited and notified. Runs every 20 s while the server is up, and can be called directly (tests).
import { prisma } from "../prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import { notify } from "./provider-onboarding.js";
import { freeDriversNear } from "./tow-cards.js";
import { newDeadline } from "./tow-dispatch.js";
import { lockProvider, openForBusiness, publicSuspensionReason } from "./provider-suspension.js";

const B = (en: string, ar: string) => [en, ar] as [string, string];

export async function closeSuspendedOffers(tx: Prisma.TransactionClient, companyId: string, actorId: string) {
  const pending = await tx.towRequest.findMany({ where: { companyId, status: "REQUESTED" }, orderBy: { id: "asc" } });
  const now = new Date();
  for (const job of pending) {
    const nearest = job.choiceMode === "NEAREST";
    const changed = await tx.towRequest.updateMany({
      where: { id: job.id, companyId, status: "REQUESTED" },
      data: nearest ? {
        driverId: null, offerExpiresAt: now, cancelReason: publicSuspensionReason[0],
        triedDriverIds: [...new Set([...job.triedDriverIds, ...(job.driverId ? [job.driverId] : [])])],
      } : { status: "CANCELLED", cancelledAt: now, cancelledBy: "SYSTEM", cancelReason: publicSuspensionReason[0] },
    });
    if (!changed.count) continue;
    await tx.auditLog.create({ data: {
      actorId, action: nearest ? "TOW_OFFER_REQUEUED_ON_SUSPENSION" : "TOW_REQUEST_CANCELLED",
      targetId: job.id, details: { companyId, reason: publicSuspensionReason[0] },
    } });
    if (!nearest) await notify([job.customerId], B("Tow request cancelled", "تم إلغاء طلب السحب"), publicSuspensionReason, tx);
    if (job.driverId) {
      const driver = await tx.towDriver.findUnique({ where: { id: job.driverId }, select: { userId: true } });
      if (driver) await notify([driver.userId], B("Tow offer withdrawn", "تم سحب عرض المهمة"), publicSuspensionReason, tx);
    }
  }
  await tx.towDriver.updateMany({
    where: { companyId, jobs: { none: { status: { in: ["ACCEPTED", "EN_ROUTE", "IN_PROGRESS"] } } } },
    data: { lastLat: null, lastLng: null, lastAt: null },
  });
}

export async function sweepOffers(now = new Date()) {
  const due = await prisma.towRequest.findMany({ where: { status: "REQUESTED", offerExpiresAt: { lt: now } }, include: { driver: { select: { userId: true } }, company: { select: { userId: true } } }, take: 50 });
  let changed = 0;
  offers: for (const r of due) {
    const suspended = r.cancelReason === publicSuspensionReason[0];
    const tried = [...new Set([...r.triedDriverIds, ...(r.driverId ? [r.driverId] : [])])];
    if (r.choiceMode === "NEAREST" && r.pickupLat !== null && r.pickupLng !== null) {
      const candidates = (await freeDriversNear({ lat: r.pickupLat, lng: r.pickupLng }))
        .filter(d => !tried.includes(d.id) && (!suspended || d._companyId !== r.companyId));
      for (const next of candidates) {
        let moved: number;
        try {
          moved = await prisma.$transaction(async tx => {
            await lockProvider(tx, "TOW_COMPANY", next._companyId);
            const nd = await tx.towDriver.findFirst({
              where: { id: next.id, companyId: next._companyId, company: openForBusiness, offline: false, approval: "APPROVED" },
              select: { userId: true, company: { select: { userId: true } } },
            });
            if (!nd) return -1;
            const change = await tx.towRequest.updateMany({
              where: { id: r.id, companyId: r.companyId, status: "REQUESTED", driverId: r.driverId, offerExpiresAt: { lt: now } },
              data: { driverId: next.id, companyId: next._companyId, triedDriverIds: tried, offerExpiresAt: newDeadline(), cancelReason: null },
            });
            if (!change.count) return 0;
            await tx.auditLog.create({ data: { actorId: null, action: "TOW_OFFER_REOFFERED", targetId: r.id, details: { from: r.driverId, to: next.id } } });
            await notify([r.customerId], B("We offered your tow to another driver", "عرضنا طلبك على سائق آخر"),
              suspended ? publicSuspensionReason : B("The first driver did not answer in time.", "لم يردّ السائق الأول في الوقت المناسب."), tx);
            await notify([nd.userId, nd.company.userId], B("New tow job", "مهمة سحب جديدة"), B("Open MOTEXA to accept or decline.", "افتح موتكسا للقبول أو الرفض."), tx);
            return 1;
          });
        } catch (e) {
          // The customer can have an active request with a different company. Skip its drivers.
          if ((e as { code?: string }).code === "P2002") continue;
          throw e;
        }
        if (moved === -1) continue;
        if (!moved) continue offers;
        changed++;
        if (r.driver) await notify([r.driver.userId], B("A job expired", "انتهت مهلة مهمة"), B("You did not answer in time, so it moved to another driver.", "لم تردّ في الوقت المناسب فانتقلت إلى سائق آخر."));
        continue offers;
      }
    }
    const ended = await prisma.$transaction(async tx => {
      const claim = await tx.towRequest.updateMany({
        where: { id: r.id, companyId: r.companyId, status: "REQUESTED", driverId: r.driverId, cancelReason: r.cancelReason, offerExpiresAt: { lt: now } },
        data: { status: "CANCELLED", cancelledAt: now, cancelledBy: "SYSTEM", cancelReason: suspended ? publicSuspensionReason[0] : "TIMEOUT", triedDriverIds: tried },
      });
      if (!claim.count) return false;
      await tx.auditLog.create({ data: { actorId: null, action: suspended ? "TOW_REQUEST_CANCELLED" : "TOW_OFFER_TIMED_OUT", targetId: r.id, details: { driverId: r.driverId, mode: r.choiceMode } } });
      if (suspended) await notify([r.customerId], B("Tow request cancelled", "تم إلغاء طلب السحب"), publicSuspensionReason, tx);
      else {
        await notify([r.customerId], B("Nobody accepted in time", "لم يقبل أحد في الوقت المناسب"), B("Choose another company or driver, or try Nearest available.", "اختر شركة أو سائقًا آخر، أو جرّب «الأقرب المتاح»."), tx);
        await notify([r.company.userId, ...(r.driver ? [r.driver.userId] : [])], B("A tow request expired", "انتهت مهلة طلب سحب"), B("It was not accepted in time.", "لم يُقبل في الوقت المناسب."), tx);
      }
      return true;
    });
    if (!ended) continue;
    changed++;
  }
  return changed;
}

let timer: ReturnType<typeof setInterval> | null = null;
export function startOfferSweeper() {
  if (timer) return;
  timer = setInterval(() => void sweepOffers().catch((e) => console.error("Offer sweep error:", e)), 20_000);
  timer.unref();
}
