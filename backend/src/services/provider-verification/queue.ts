import type { Prisma, ProviderVerification } from "../../generated/prisma/client.js";
import { prisma } from "../../prisma.js";
import { fail, loadApp, type App } from "../provider-onboarding.js";
import { approveDemo } from "./demo.js";
import { assess, fingerprint, recommendation, today, type Finding } from "./policy.js";

const key = (app: App) => ({ kind: app.kind, applicationId: app.row.id, version: app.row.submissionVersion });
const jobWhere = (app: App) => ({ kind_applicationId_version: key(app) });

export async function queueCheck(tx: Prisma.TransactionClient, app: App, actorId: string) {
  if (app.row.verificationStatus !== "PENDING") return fail(409, "Only pending applications can be checked.");
  const old = await tx.providerVerification.findUnique({ where: jobWhere(app) });
  const hash = fingerprint(app);
  if (old) {
    const same = old.fingerprint === hash;
    if (same && ["RUNNING","QUEUED"].includes(old.outcome)) return;
    if (same && Date.now() - old.createdAt.getTime() < 60_000) return fail(429, "Wait a minute before checking again.");
    await tx.providerVerification.update({ where: { id: old.id }, data: { fingerprint: hash, outcome: "QUEUED",
      findings: [], createdAt: new Date(), startedAt: null, completedAt: null } });
  } else {
    await tx.providerVerification.create({ data: { ...key(app), fingerprint: hash } });
  }
  await tx.auditLog.create({ data: { action: "VERIFY_QUEUED", actorId, targetId: app.row.id, details: key(app) } });
}

export async function verificationFor(app: App, admin: boolean) {
  if (app.row.verificationStatus === "DRAFT") return null;
  const job = await prisma.providerVerification.findUnique({ where: jobWhere(app) });
  if (!job) return null;
  const stale = job.fingerprint !== fingerprint(app) ||
    (app.row.verificationStatus === "PENDING" && job.completedAt && today() !== today(job.completedAt));
  const outcome = stale ? "STALE" : job.outcome;
  if (!admin) return { outcome: ["QUEUED","RUNNING","DEMO_APPROVED"].includes(outcome) ? outcome : "WITH_ADMIN" };
  return { outcome, completedAt: job.completedAt, findings: stale ? [] : job.findings };
}

async function finish(job: ProviderVerification, findings: Finding[], day: string) {
  return prisma.$transaction(async tx => {
    const kind = job.kind === "TOW" ? "TOW" : "PARTS";
    const app = await loadApp(kind, { id: job.applicationId }, tx);
    const current = app && app.row.verificationStatus === "PENDING" && app.row.submissionVersion === job.version &&
      job.fingerprint === fingerprint(app) && day === today();
    const evidence = current ? findings : [];
    let outcome: string = current ? recommendation(evidence) : "STALE";
    const updated = await tx.providerVerification.updateMany({
      where: { id: job.id, outcome: "RUNNING", startedAt: job.startedAt, fingerprint: job.fingerprint },
      data: { outcome, findings: evidence, completedAt: new Date() },
    });
    if (!updated.count) return;
    if (current && app && outcome === "CONSISTENT" && await approveDemo(tx, app, day)) {
      outcome = "DEMO_APPROVED";
      await tx.providerVerification.update({ where: { id: job.id }, data: { outcome } });
    }
    await tx.auditLog.create({ data: { action: "VERIFY_COMPLETED", actorId: null, targetId: job.applicationId,
      details: { kind, version: job.version, outcome, findings: evidence } } });
  }, { isolationLevel: "Serializable" });
}

// Claim a single job at a time. A restarted server can recover a claim after the reader deadline.
export async function runNextVerification() {
  const available = { OR: [{ outcome: "QUEUED" }, { outcome: "RUNNING", startedAt: { lt: new Date(Date.now() - 120000) } }] };
  const job = await prisma.providerVerification.findFirst({ where: available, orderBy: { createdAt: "asc" } });
  if (!job) return false;
  const startedAt = new Date();
  const claimed = await prisma.providerVerification.updateMany({ where: { id: job.id, fingerprint: job.fingerprint, ...available },
    data: { outcome: "RUNNING", startedAt } });
  if (!claimed.count) return true;
  const day = today();
  const claim = { ...job, startedAt };
  try {
    const app = await loadApp(job.kind === "TOW" ? "TOW" : "PARTS", { id: job.applicationId });
    const findings = app && app.row.verificationStatus === "PENDING" && app.row.submissionVersion === job.version &&
      fingerprint(app) === job.fingerprint ? await assess(app, day) : [];
    await finish(claim, findings, day);
  } catch {
    await finish(claim, [{ field: "PROFILE", code: "UNAVAILABLE" }], day);
  }
  return true;
}

let running = false;
export function wakeVerificationWorker() {
  if (running) return;
  running = true;
  void (async () => {
    try {
      while (await runNextVerification()) { /* sequential to bound CPU and memory */ }
    } catch {
      console.warn("MOTEXA Verify paused. Pending applications remain available for manual review.");
    } finally {
      running = false;
    }
  })();
}
export function startVerificationWorker() {
  // The isolated test harness submits directly and owns its own queue.
  if (process.env.NODE_ENV === "test") return;
  wakeVerificationWorker();
  setInterval(wakeVerificationWorker, 30000).unref();
}
