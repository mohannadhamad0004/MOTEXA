import { limits } from "../middleware/rate-limit.js";
import express, { Router } from "express";
import { prisma } from "../prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { canonicalCity } from "../cities.js";
import { ACTIVE_WORK_APPLY, APPLY_KINDS, type ApplyKind, activeCustomerWork, applicationsOf } from "../services/applications.js";

const router = Router();
const PHONE = /^\+?[0-9 ()-]{8,24}$/;
const CUSTOMERS_ONLY = "Only a customer account can apply to work with MOTEXA.";
const ALREADY_APPLIED = "You already have an application. One account can apply for one kind of work.";
type Common = { userId: string; ownerName: string; phone: string; city: string; verificationStatus: "DRAFT" };
/** Per kind: does it need a business name, and how is its DRAFT profile (= the application) created. */
const START: Record<ApplyKind, { businessName: boolean; create: (tx: Prisma.TransactionClient, common: Common, businessName: string) => Promise<{ id: string }> }> = {
  TOW: { businessName: true, create: (tx, common, name) => tx.towCompanyProfile.create({ data: { ...common, companyName: name }, select: { id: true } }) },
  PARTS: { businessName: true, create: (tx, common, name) => tx.partsShopProfile.create({ data: { ...common, shopName: name }, select: { id: true } }) },
};

router.post("/apply/:kind", requireAuth, limits.apply, express.json(), async (req, res) => {
  const bad = (status: number, code: string, message: string) => ({ status, body: { success: false, code, message } });
  const respond = ({ status, body }: { status: number; body: object }) => res.status(status).json(body);
  try {
    const path = String(req.params.kind);
    const kind = Object.hasOwn(APPLY_KINDS, path) ? APPLY_KINDS[path as keyof typeof APPLY_KINDS] : undefined;
    if (!kind) return respond(bad(404, "UNKNOWN_KIND", "Choose a tow company or parts shop."));
    const me = res.locals.authUser as { id: string; role: string };
    if (me.role !== "CUSTOMER") return respond(bad(403, "CUSTOMERS_ONLY", CUSTOMERS_ONLY));
    const b = req.body ?? {};
    if (b.acknowledgeProviderAccount !== true || b.acceptTerms !== true)
      return respond(bad(400, "CONFIRM_REQUIRED", "Confirm that this account becomes a provider account after approval, and accept the terms."));

    const reply = await prisma.$transaction(async (tx) => {
      // The profiles live in separate tables. Serialize application starts for the account.
      const [account] = await tx.$queryRaw<{ role: string; fullName: string }[]>`
        SELECT "role", "fullName" FROM "User" WHERE "id" = ${me.id} FOR UPDATE
      `;
      if (account?.role !== "CUSTOMER") return bad(403, "CUSTOMERS_ONLY", CUSTOMERS_ONLY);

      const existing = await applicationsOf(me.id, tx);
      const same = existing.find((a) => a.kind === kind);
      if (same) return { status: 200, body: { success: true, application: same, created: false } };
      if (existing.some((a) => a.status !== "REJECTED")) return bad(409, "ALREADY_APPLIED", ALREADY_APPLIED);
      if (await activeCustomerWork(me.id, tx)) return bad(409, "ACTIVE_WORK", ACTIVE_WORK_APPLY);

      const businessName = typeof b.businessName === "string" ? b.businessName.trim().slice(0, 120) : "";
      const phone = typeof b.phone === "string" ? b.phone.trim().slice(0, 24) : "";
      const city = canonicalCity(b.city);
      if (START[kind].businessName && businessName.length < 2) return bad(400, "BUSINESS_NAME_INVALID", "Enter the business name.");
      if (!PHONE.test(phone)) return bad(400, "PHONE_INVALID", "Enter a valid phone number.");
      if (!city) return bad(400, "CITY_NOT_IN_LIST", "Choose your city from the list.");
      const common: Common = { userId: me.id, ownerName: account.fullName, phone, city, verificationStatus: "DRAFT" };
      const { id: targetId } = await START[kind].create(tx, common, businessName);
      await tx.auditLog.create({ data: { actorId: me.id, action: "APPLICATION_STARTED", targetId, details: { kind } } });
      return { status: 201, body: { success: true, application: { kind, status: "DRAFT" }, created: true } };
    });
    return respond(reply);
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return respond(bad(409, "ALREADY_APPLIED", ALREADY_APPLIED));
    console.error("Apply error:", e);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
});

export default router;
