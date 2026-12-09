import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../prisma.js";
import { notify } from "./provider-onboarding.js";

export const openForBusiness = { verificationStatus: "APPROVED", suspendedAt: null } as const;
export const publicSuspensionReason: [string, string] = ["Provider suspended", "مقدّم الخدمة موقوف"];
export const SUSPENDED_PROVIDER = "This provider is suspended.";
export const SUSPENSION_REASON_REQUIRED = "Enter a reason for this decision.";

type ProviderKind = "TOW_COMPANY" | "PARTS_SHOP";
type Tx = Prisma.TransactionClient;

export class SuspensionError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function lockProvider(tx: Tx, kind: ProviderKind, id: string) {
  if (kind === "TOW_COMPANY") await tx.$queryRaw`SELECT "id" FROM "TowCompanyProfile" WHERE "id" = ${id} FOR UPDATE`;
  else await tx.$queryRaw`SELECT "id" FROM "PartsShopProfile" WHERE "id" = ${id} FOR UPDATE`;
}

export async function changeSuspension(
  kind: ProviderKind, id: string, actorId: string, suspended: boolean, input: unknown,
  onSuspend: (tx: Tx) => Promise<void>,
) {
  const reason = typeof input === "string" ? input.trim().slice(0, 1000) : "";
  if (!reason) throw new SuspensionError(400, SUSPENSION_REASON_REQUIRED);
  return prisma.$transaction(async (tx) => {
    await lockProvider(tx, kind, id);
    const select = { userId: true, verificationStatus: true, suspendedAt: true } as const;
    const provider = kind === "TOW_COMPANY"
      ? await tx.towCompanyProfile.findUnique({ where: { id }, select })
      : await tx.partsShopProfile.findUnique({ where: { id }, select });
    if (!provider) throw new SuspensionError(404, "Provider not found.");
    const where = { id, verificationStatus: "APPROVED" as const, suspendedAt: suspended ? null : { not: null } };
    const data = { suspendedAt: suspended ? new Date() : null, suspensionReason: suspended ? reason : null };
    const claim = kind === "TOW_COMPANY"
      ? await tx.towCompanyProfile.updateMany({ where, data })
      : await tx.partsShopProfile.updateMany({ where, data });
    if (claim.count !== 1) throw new SuspensionError(409, "The provider status changed. Refresh and try again.");
    if (suspended) await onSuspend(tx);
    await tx.auditLog.create({ data: {
      actorId, action: `${kind}_${suspended ? "SUSPENDED" : "RESTORED"}`, targetId: id, details: { reason },
    } });
    await notify([provider.userId], suspended
      ? ["Provider suspended", "تم إيقاف مقدّم الخدمة"]
      : ["Provider restored", "تمت إعادة تفعيل مقدّم الخدمة"], [reason, reason], tx);
    return data;
  }, { timeout: 20_000 });
}
