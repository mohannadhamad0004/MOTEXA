// "Work with MOTEXA" (docs/agents/AUTH-REDESIGN.md, stage B): a signed-in CUSTOMER applies to become a provider. The application is
// the existing DRAFT profile (TowCompanyProfile / PartsShopProfile) attached to their own account; the role stays
// CUSTOMER until the admin of that department approves it, and only that approval promotes it (one role per account).
import type { Prisma, UserRole } from "../generated/prisma/client.js";
import { prisma } from "../prisma.js";
import { FINAL as FINAL_ORDER } from "./parts-orders.js";

export const APPLY_KINDS = { tow: "TOW", parts: "PARTS" } as const;
export type ApplyKind = (typeof APPLY_KINDS)[keyof typeof APPLY_KINDS];
/** The role an approval gives, per kind (a new kind adds one entry here and one in apply.routes.ts START). */
export const ROLE_FOR: Record<ApplyKind, UserRole> = { TOW: "TOW_PROVIDER", PARTS: "PARTS_PROVIDER" };

/** The applications of an account, as { kind, status } (empty for most customers). */
export async function applicationsOf(userId: string, db: Prisma.TransactionClient = prisma) {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: {
      towCompanyProfile: { select: { verificationStatus: true, rejectionReason: true } },
      partsShopProfile: { select: { verificationStatus: true, rejectionReason: true } },
    },
  });
  const out: { kind: ApplyKind; status: string; rejectionReason?: string }[] = [];
  const businesses = [
    ["TOW", u?.towCompanyProfile],
    ["PARTS", u?.partsShopProfile],
  ] as const;
  for (const [kind, profile] of businesses) {
    if (!profile) continue;
    const { verificationStatus: status, rejectionReason } = profile;
    out.push({ kind, status, ...(status === "REJECTED" && rejectionReason ? { rejectionReason } : {}) });
  }
  return out;
}

/** A customer's open tow requests and parts orders: they would be cut off from them once the account becomes a provider. */
export async function activeCustomerWork(userId: string, db: Prisma.TransactionClient = prisma) {
  const [tow, orders] = [
    await db.towRequest.count({ where: { customerId: userId, status: { in: ["REQUESTED", "ACCEPTED", "EN_ROUTE", "IN_PROGRESS"] } } }),
    await db.partsOrder.count({ where: { customerId: userId, status: { notIn: FINAL_ORDER } } }),
  ];
  return tow + orders;
}
export const ACTIVE_WORK_APPLY = "Finish or cancel your active requests and orders before applying.";
export const ACTIVE_WORK_APPROVE = "The applicant still has an active request or order as a customer. Approve it after that ends.";

/** null = the approval may go ahead; otherwise why not (a customer applicant who still has open requests or orders). */
export async function approvalBlocked(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return u?.role === "CUSTOMER" && (await activeCustomerWork(userId)) > 0 ? ACTIVE_WORK_APPROVE : null;
}

/**
 * Inside the approving admin's transaction: a CUSTOMER applicant becomes TOW_PROVIDER or PARTS_PROVIDER. Their sessions end
 * (sessionVersion), so the next sign-in lands in the provider area. Accounts that already have a provider role are left alone.
 */
export async function promoteApplicant(tx: Prisma.TransactionClient, userId: string, kind: ApplyKind, actorId: string | null) {
  const role = ROLE_FOR[kind];
  const r = await tx.user.updateMany({ where: { id: userId, role: "CUSTOMER" }, data: { role, sessionVersion: { increment: 1 } } });
  if (r.count) await tx.auditLog.create({ data: { actorId, action: "ROLE_PROMOTED", targetId: userId, details: { from: "CUSTOMER", to: role, kind } } });
}
