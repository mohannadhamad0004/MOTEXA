import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../prisma.js";
import { completeDocuments, completeProfile, fail } from "./mechanic-policy.js";
import { hasRecordedInterview } from "./mechanic-interview.js";

const event = "ACADEMIC_MECHANIC_VERIFICATION";
const fixtureEmail = /^sample-(0[1-9]|1\d|20)@motexa-academic\.invalid$/;
export const academicBulkLimit = 4;
const root = fileURLToPath(new URL("../../../docs/mechanic-verification/", import.meta.url));
const backendRoot = fileURLToPath(new URL("../../", import.meta.url));
const runtime = path.join(root, "runtime");

const specialtyNames: Record<string, [string, string]> = {
  PETROL_ENGINES: ["Petrol Engines", "محركات البنزين"],
  DIESEL_ENGINES: ["Diesel Engines", "محركات الديزل"],
  ELECTRIC_VEHICLES: ["Electric Vehicles", "المركبات الكهربائية"],
  TRANSMISSION: ["Transmission", "ناقل الحركة"],
  AUTO_ELECTRICAL: ["Auto Electrical", "كهرباء السيارات"],
  SUSPENSION: ["Suspension", "نظام التعليق"],
};

function config() {
  if (process.env.MOTEXA_ACADEMIC_VERIFICATION !== "1" || process.env.NODE_ENV === "production") return null;
  try {
    const db = new URL(process.env.DATABASE_URL ?? "");
    if (["postgresql:", "postgres:"].includes(db.protocol) &&
        ["127.0.0.1", "localhost", "[::1]"].includes(db.hostname) &&
        db.pathname === "/motexa_academic") {
      const managedPython = path.join(runtime, ".private", "venv",
        process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
      return {
        deps: path.resolve(root, process.env.MOTEXA_ACADEMIC_OCR_DEPS || "runtime"),
        storage: path.resolve(backendRoot, process.env.MECHANIC_DOCUMENT_DIR || ".private/academic-mechanic-documents"),
        python: process.env.MOTEXA_ACADEMIC_PYTHON || (existsSync(managedPython) ? managedPython : "python"),
      };
    }
  } catch {
    // The production and standard development workflows have no academic side effects.
  }
  return null;
}

export function mechanicDocumentStorageRoot() {
  return config()?.storage ?? path.resolve(process.env.MECHANIC_DOCUMENT_DIR || ".private/mechanic-documents");
}

export function academicBulkEnabled() {
  return process.env.MOTEXA_ACADEMIC_BULK_APPROVAL === "1" && !!config();
}

export function eligibleForAcademicBulk(candidate: {
  verificationStatus: string; user: { email: string; status: string }; documents: { kind: string }[];
}) {
  return candidate.verificationStatus === "PENDING" && candidate.user.status === "ACTIVE" &&
    fixtureEmail.test(candidate.user.email) && candidate.documents.some(doc => doc.kind === "CERTIFICATE");
}

export async function academicRegistrationId(email: string) {
  const sample = config() && fixtureEmail.exec(email);
  if (!sample) return undefined;
  const fixtures = JSON.parse(await readFile(path.join(root, "dataset/manifest.json"), "utf8")) as
    { sample: string; registration: { id: string } }[];
  return fixtures.find((fixture) => fixture.sample === `sample-${sample[1]}`)?.registration.id;
}

type Applicant = { email: string; fullName: string; status: string; role: string };
type SourceProfile = {
  nationalId: string | null;
  submissionVersion: number;
  specializations: string[];
  documents: { kind: string; id: string; storageKey: string; mimeType: string }[];
};
type Decision = "AWAITING_LICENSE_REVIEW" | "AWAITING_REQUIREMENTS" | "APPROVED" | "REJECTED" | "REUPLOAD_REQUIRED" | "MANUAL_REVIEW";
type Reason = "MATCH" | "MISMATCH" | "EXPIRED" | "UNREADABLE" | "UNCERTAIN" | "UNAVAILABLE";
type Evidence = Record<"id" | "name" | "specialty" | "expiry", string>;
type Outcome = { score: number | null; evidence: Evidence | null; decision: Decision; reason: Reason };
type Prepared = Outcome & { source: string; submissionVersion: number; documentVersion: string; validThrough?: string };
type Stored = Prepared & { mode?: "LICENSE_ONLY"; reviewerId?: string };

function sourceFor(profile: SourceProfile, applicant: Applicant) {
  const document = profile.documents.find((item) => item.kind === "CERTIFICATE");
  if (!document || applicant.role !== "MECHANIC" || applicant.status !== "ACTIVE" ||
      !fixtureEmail.test(applicant.email) ||
      !/^AX-\d{4}$/.test(profile.nationalId ?? "")) return null;

  const specializations = [...profile.specializations].sort();
  const source = createHash("sha256").update(JSON.stringify([
    applicant.fullName, applicant.email, profile.nationalId, specializations, document.id, document.storageKey,
  ])).digest("hex");
  const documentVersion = createHash("sha256").update(document.storageKey).digest("hex");
  return { source, document, documentVersion, specializations };
}

function unavailable(): Outcome {
  return { score: null, evidence: null, decision: "MANUAL_REVIEW", reason: "UNAVAILABLE" };
}

function academicDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

function runVerifier(settings: NonNullable<ReturnType<typeof config>>, image: string, registration: object) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile(settings.python, [
      path.join(root, "verify.py"), "check", "--image", image, "--registration", "-",
      "--deps", settings.deps, "--head", path.join(root, "evaluation/classifier.npz"), "--as-of", academicDate(),
    ], {
      timeout: 30_000, maxBuffer: 16_384, windowsHide: true,
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1", OPENCV_IO_MAX_IMAGE_PIXELS: "4000000" },
    }, (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin?.on("error", () => {});
    child.stdin?.end(JSON.stringify(registration));
  });
}

async function verify(
  settings: NonNullable<ReturnType<typeof config>>,
  candidate: NonNullable<ReturnType<typeof sourceFor>>,
  profile: SourceProfile,
  applicant: Applicant,
): Promise<Outcome & { validThrough?: string }> {
  const { document, specializations } = candidate;
  if (!["image/jpeg", "image/png"].includes(document.mimeType)) {
    return { score: null, evidence: null, decision: "REUPLOAD_REQUIRED", reason: "UNREADABLE" };
  }
  // Uploaded document storage keys are generated by the server.
  if (!/^[a-f0-9-]{36}$/i.test(document.storageKey)) return unavailable();
  const names = specializations.map((specialty) => specialtyNames[specialty]).filter(Boolean);
  if (!names.length) return unavailable();
  try {
    const nameField = /\p{Script=Arabic}/u.test(applicant.fullName) ? "name_ar" : "name";
    const output = JSON.parse(await runVerifier(settings, path.join(settings.storage, document.storageKey), {
      id: profile.nationalId, [nameField]: applicant.fullName,
      specialty: names.map(([en]) => en), specialty_ar: names.map(([, ar]) => ar),
    })) as { score: number | null; evidence: Evidence | null; readable: boolean; documentResult: string; validThrough: string | null };
    if (output.readable === false) return {
      score: output.score, evidence: output.evidence, decision: "REUPLOAD_REQUIRED", reason: "UNREADABLE",
    };
    if (output.documentResult === "approve" && output.validThrough) return {
      score: output.score, evidence: output.evidence, decision: "AWAITING_REQUIREMENTS", reason: "MATCH",
      validThrough: output.validThrough,
    };
    if (output.documentResult === "reject") return {
      score: output.score, evidence: output.evidence, decision: "REJECTED",
      reason: output.evidence?.expiry === "expired" ? "EXPIRED" : "MISMATCH",
    };
    return { score: output.score, evidence: output.evidence, decision: "MANUAL_REVIEW", reason: "UNCERTAIN" };
  } catch {
    // A worker or storage failure is never evidence against the applicant.
    return unavailable();
  }
}

async function latest(client: Pick<Prisma.TransactionClient, "auditLog">, profileId: string, version: number) {
  const row = await client.auditLog.findFirst({
    where: { targetId: profileId, action: event, details: { path: ["submissionVersion"], equals: version } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, details: true },
  });
  return row && { id: row.id, result: row.details as Stored };
}

export async function prepareAcademicSubmission(userId: string) {
  const settings = config();
  if (!settings) return undefined;
  const profile = await prisma.mechanicProfile.findUnique({
    where: { userId }, include: { documents: true, user: true },
  });
  if (!profile || !["DRAFT", "NEEDS_COMPLETION"].includes(profile.verificationStatus) ||
      !completeProfile(profile) || !completeDocuments(profile)) return undefined;
  const candidate = sourceFor(profile, profile.user);
  if (!candidate) return undefined;
  if (profile.verificationStatus === "NEEDS_COMPLETION") {
    const previous = await latest(prisma, profile.id, profile.submissionVersion);
    if (previous?.result.decision === "REUPLOAD_REQUIRED" && previous.result.documentVersion === candidate.documentVersion)
      fail(400, "Upload a clear PNG or JPEG of the training certificate before resubmitting.");
  }
  const outcome = await verify(settings, candidate, profile, profile.user);
  return {
    ...outcome, source: candidate.source, documentVersion: candidate.documentVersion,
    submissionVersion: profile.submissionVersion,
  };
}

const messages: Record<Reason, string> = {
  MATCH: "Your academic application passed document verification and all professional requirements.",
  MISMATCH: "The academic certificate does not match the registration details.",
  EXPIRED: "The academic certificate has expired.",
  UNREADABLE: "Re-upload a clear PNG or JPEG of the academic vocational qualification card.",
  UNCERTAIN: "The academic certificate needs manual review because some evidence is uncertain.",
  UNAVAILABLE: "Academic verification is unavailable. The application is pending manual review.",
};

async function persist(tx: Prisma.TransactionClient, profile: { id: string; userId: string }, result: Stored, eventId?: string) {
  if (eventId) await tx.auditLog.update({ where: { id: eventId }, data: { details: result } });
  else await tx.auditLog.create({ data: { targetId: profile.id, action: event, details: result } });
  const status = {
    AWAITING_LICENSE_REVIEW: null, AWAITING_REQUIREMENTS: null, MANUAL_REVIEW: null, APPROVED: "VERIFIED",
    REJECTED: "REJECTED", REUPLOAD_REQUIRED: "NEEDS_COMPLETION",
  } as const;
  const next = status[result.decision];
  if (!next) return;
  const note = result.mode === "LICENSE_ONLY" && result.decision === "APPROVED"
    ? "Your academic application was approved after your vocational license matched your registration."
    : result.mode === "LICENSE_ONLY" && result.reason === "UNCERTAIN"
      ? "Re-upload a clear vocational license so your registration details can be verified."
      : messages[result.reason];
  await tx.mechanicProfile.update({
    where: { id: profile.id },
    data: { verificationStatus: next, reviewNotes: note, reviewedAt: new Date(), reviewedById: result.reviewerId ?? null },
  });
  await tx.notification.create({ data: {
    userId: profile.userId, relatedUserId: profile.userId, kind: "DECISION",
    title: next === "VERIFIED" ? "Mechanic account approved" :
      next === "NEEDS_COMPLETION" ? "Upload a clearer certificate" : "Application decision",
    body: note,
  } });
}

export async function recordAcademicSubmission(
  tx: Prisma.TransactionClient,
  profile: SourceProfile & { id: string; userId: string },
  applicant: Applicant,
  prepared: Prepared | undefined,
) {
  if (!config()) return;
  const candidate = sourceFor(profile, applicant);
  if (!candidate && !prepared) return;
  if (!candidate || !prepared || prepared.source !== candidate.source ||
      prepared.submissionVersion !== profile.submissionVersion)
    fail(409, "Your registration or document changed. Submit the current application again.");
  // Leave adverse findings queued for the explicit admin action when license-only review is enabled.
  const decision = academicBulkEnabled() && prepared.reason !== "UNAVAILABLE" &&
    prepared.decision !== "AWAITING_REQUIREMENTS" ? "AWAITING_LICENSE_REVIEW" : prepared.decision;
  await persist(tx, profile, { ...prepared, decision, submissionVersion: profile.submissionVersion + 1 });
}

export async function advanceAcademicApproval(tx: Prisma.TransactionClient, profileId: string) {
  // Callers already hold the profile row lock that serializes application writes.
  if (!config()) return;
  const p = await tx.mechanicProfile.findUnique({ where: { id: profileId }, include: { user: true, documents: true } });
  if (!p || p.verificationStatus !== "PENDING" || p.interviewResult !== "PASSED" ||
      !completeProfile(p) || !completeDocuments(p)) return;
  const candidate = sourceFor(p, p.user);
  if (!candidate) return;
  const verification = await latest(tx, p.id, p.submissionVersion);
  if (!verification) return;
  const { result } = verification;
  if (result.source !== candidate.source || result.decision !== "AWAITING_REQUIREMENTS") return;
  if (!result.validThrough) return;
  if (result.validThrough < academicDate()) {
    const evidence = result.evidence && { ...result.evidence, expiry: "expired" };
    await persist(tx, p, { ...result, evidence, decision: "REJECTED", reason: "EXPIRED" }, verification.id);
    return;
  }
  const test = await tx.mechanicTest.findFirst({
    where: { profileId: p.id, submissionVersion: p.submissionVersion },
    orderBy: { attempt: "desc" },
  });
  if (!test?.submittedAt || !test.reviewedAt || test.assessment !== "PASSED" ||
      !await hasRecordedInterview(tx, p)) return;
  const reviews = await tx.mechanicDocumentReview.findMany({ where: { profileId: p.id } });
  const required = ["IDENTITY", "CERTIFICATE", ...(p.offersWorkshop ? ["WORKSHOP_PROOF"] : [])];
  if (!required.every((kind) => p.documents.some((d) => d.kind === kind &&
      reviews.some((r) => r.documentId === d.id && r.storageKey === d.storageKey)))) return;
  await persist(tx, p, { ...result, decision: "APPROVED" }, verification.id);
}

type BulkTarget = { userId: string; submissionVersion: number };

export async function reviewAcademicLicense({ userId, submissionVersion }: BulkTarget, reviewerId: string) {
  const settings = academicBulkEnabled() && config();
  if (!settings) fail(404, "Academic bulk verification is unavailable.");
  const load = (client: Pick<Prisma.TransactionClient, "mechanicProfile">) => client.mechanicProfile.findUnique({
    where: { userId }, include: { user: true, documents: true },
  });
  const profile = await load(prisma);
  if (!profile?.submittedAt || profile.submissionVersion !== submissionVersion || !eligibleForAcademicBulk(profile))
    return { decision: "SKIPPED" } as const;
  const candidate = sourceFor(profile, profile.user);
  if (!candidate) return { decision: "SKIPPED" } as const;

  // Keep OCR outside the transaction, then lock and revalidate the exact upload.
  const outcome = await verify(settings, candidate, profile, profile.user);
  if (outcome.reason === "UNAVAILABLE") return { decision: "UNAVAILABLE" } as const;

  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${userId} FOR UPDATE`;
    const current = await load(tx);
    if (!current?.submittedAt || current.submissionVersion !== submissionVersion || !eligibleForAcademicBulk(current) ||
        sourceFor(current, current.user)?.source !== candidate.source) return { decision: "SKIPPED" } as const;

    const result: Stored = {
      ...outcome, submissionVersion, source: candidate.source, documentVersion: candidate.documentVersion,
      mode: "LICENSE_ONLY", reviewerId,
    };
    if (outcome.decision === "AWAITING_REQUIREMENTS") {
      if (!result.validThrough || result.validThrough < academicDate()) {
        result.decision = "REJECTED";
        result.reason = "EXPIRED";
        if (result.evidence) result.evidence = { ...result.evidence, expiry: "expired" };
      } else result.decision = "APPROVED";
    }
    if (outcome.reason === "UNCERTAIN") result.decision = "REUPLOAD_REQUIRED";
    const existing = await latest(tx, profile.id, submissionVersion);
    await persist(tx, current, result, existing?.id);
    return { decision: result.decision, verification: publicVerification(result) };
  });
}

export async function getAcademicVerification(profileId: string, version: number) {
  if (!config()) return undefined;
  const verification = await latest(prisma, profileId, version);
  if (!verification) return undefined;
  return publicVerification(verification.result);
}

function publicVerification({ score, evidence, decision, reason, submissionVersion }: Stored) {
  return { score, evidence, decision, reason, submissionVersion };
}

export async function requiresAcademicAssessment(tx: Prisma.TransactionClient, profileId: string, version: number) {
  return !!config() && !!await latest(tx, profileId, version);
}
