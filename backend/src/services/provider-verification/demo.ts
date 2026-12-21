import type { Prisma } from "../../generated/prisma/client.js";
import { activeCustomerWork, promoteApplicant } from "../applications.js";
import { checklist, loadApp, missingForSubmit, type App } from "../provider-onboarding.js";
import { fingerprint, today } from "./policy.js";

// This switch cannot be set by a request. Prisma also verifies the effective test DB name.
// Pin exact, independently generated demo submissions, never just a name, email or OCR score.
export function pinnedDemo(app: App) {
  if (process.env.NODE_ENV !== "test" || process.env.MOTEXA_TEST_RUN !== "1") return false;
  const url = new URL(process.env.DATABASE_URL!);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || !/^\/motexa(?:_[a-z0-9_]+)?_test$/.test(url.pathname)) return false;
  return app.row.user.email === "verify-" + app.kind.toLowerCase() + "@motexa-demo.invalid" &&
    process.env["MOTEXA_VERIFY_DEMO_" + app.kind] === fingerprint(app) && app.row.submissionVersion === 1;
}

// Caller checks the job fingerprint, version, pending state and all OCR findings in this transaction.
export async function approveDemo(tx: Prisma.TransactionClient, app: App, day: string) {
  if (!pinnedDemo(app) || day !== today() || missingForSubmit(app).length) return false;
  const r = app.row;
  const owner = await tx.user.findUnique({ where: { id: r.userId } });
  if (owner?.status !== "ACTIVE" || owner.role !== "CUSTOMER" || r.suspendedAt || r.reviewedAt ||
      await activeCustomerWork(owner.id, tx)) return false;
  const docs = r.files.filter(f => !f.messageId);
  if (app.kind === "TOW") {
    if (app.row.trucks.length !== 1) return false;
    const truck = app.row.trucks[0]!;
    if (truck.archivedAt || truck.verificationStatus !== "PENDING" || truck.reviewedAt) return false;
    docs.push(...truck.files);
  }
  const required = app.kind === "TOW" ? 6 : 4;
  if (docs.length !== required || docs.some(f => f.reviewStatus !== "PENDING" || f.reviewedAt || f.ownerUserId !== owner.id)) return false;
  const actorId = null;
  const reviewedAt = new Date();
  const accepted = await tx.providerFile.updateMany({ where: { id: { in: docs.map(f => f.id) }, reviewStatus: "PENDING" },
    data: { reviewStatus: "ACCEPTED", reviewedAt } });
  const updated = await loadApp(app.kind, { id: r.id }, tx);
  if (accepted.count !== required || !updated || !checklist(updated).every(c => c.ok)) throw Error("Demo checklist changed");
  const where = { id: r.id, submissionVersion: r.submissionVersion, verificationStatus: "PENDING" as const };
  const data = { verificationStatus: "APPROVED" as const, reviewedAt, reviewedById: null, flaggedFields: [], rejectionReason: null };
  const approved = app.kind === "PARTS" ? await tx.partsShopProfile.updateMany({ where, data })
    : await tx.towCompanyProfile.updateMany({ where, data });
  if (!approved.count) throw Error("Already reviewed");
  if (app.kind === "TOW") await tx.truck.update({ where: { id: app.row.trucks[0]!.id }, data: {
    verificationStatus: "APPROVED", reviewedAt, reviewedById: null, rejectionReason: null,
  } });
  await promoteApplicant(tx, owner.id, app.kind, actorId);
  await tx.auditLog.create({ data: { actorId, targetId: r.id, action: "PROVIDER_APPROVED",
    details: { kind: app.kind, source: "MOTEXA_VERIFY_DEMO", version: r.submissionVersion, documents: docs.map(f => f.id) } } });
  await tx.notification.create({ data: { userId: owner.id, title: "MOTEXA Verify",
    body: "Demo application approved. Sign in again.||تمت الموافقة على الطلب التجريبي. سجّل الدخول مجددًا." } });
  return true;
}
