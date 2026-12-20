import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../prisma.js";
import { completeDocuments, completeProfile, fail } from "./mechanic-policy.js";
import { hasRecordedInterview } from "./mechanic-interview.js";

const event = "ACADEMIC_MECHANIC_VERIFICATION";
const queueEvent = "ACADEMIC_LICENSE_QUEUE_DECISION";
const fixtureEmail = /^sample-(0[1-9]|1\d|20)@motexa-academic\.invalid$/;
const academicAccount = /^[a-z0-9][a-z0-9._+-]{0,63}@motexa-academic\.invalid$/;
export const academicBulkLimit = 4;
const root = process.env.MOTEXA_ACADEMIC_ROOT
  ? path.resolve(process.env.MOTEXA_ACADEMIC_ROOT)
  : fileURLToPath(new URL("../../../docs/mechanic-verification/", import.meta.url));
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

type DemoDocument={storageKey:string;sha256:string};
const demoRoster=new Map<string,DemoDocument>();
if(process.env.MOTEXA_ACADEMIC_SHARED_DEMO==="1"){
  try{
    const rows:unknown=JSON.parse(readFileSync(path.join(backendRoot,".private","academic-demo-roster.json"),"utf8"));
    if(Array.isArray(rows)){
      for(const row of rows){
        if(typeof row?.userId==="string"&&/^[a-f0-9-]{36}$/i.test(row.userId)&&
          typeof row?.storageKey==="string"&&/^[a-f0-9-]{36}$/i.test(row.storageKey)&&
          typeof row?.sha256==="string"&&/^[a-f0-9]{64}$/i.test(row.sha256)){
          demoRoster.set(row.userId,{storageKey:row.storageKey,sha256:row.sha256});
        }
      }
    }
  }catch{
    // Missing demo data leaves the shared-demo feature disabled.
  }
}
const regularDocumentRoot=()=>path.resolve(process.env.MECHANIC_DOCUMENT_DIR||".private/mechanic-documents");

function config() {
  if (process.env.MOTEXA_ACADEMIC_VERIFICATION !== "1" || process.env.NODE_ENV === "production") return null;
  try {
    const db = new URL(process.env.DATABASE_URL ?? "");
    const sharedDemo=db.pathname==="/motexa_db"&&demoRoster.size>0&&process.env.MOTEXA_ACADEMIC_QUEUE==="1";
    if (["postgresql:", "postgres:"].includes(db.protocol) &&
        ["127.0.0.1", "localhost", "[::1]"].includes(db.hostname) &&
        (db.pathname === "/motexa_academic" || sharedDemo)) {
      const managedPython = path.join(runtime, ".private", "venv",
        process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
      return {
        deps: path.resolve(root, process.env.MOTEXA_ACADEMIC_OCR_DEPS || "runtime"),
        storage: sharedDemo?regularDocumentRoot():
          path.resolve(backendRoot, process.env.MECHANIC_DOCUMENT_DIR || ".private/academic-mechanic-documents"),
        sharedDemo,
        python: process.env.MOTEXA_ACADEMIC_PYTHON || (existsSync(managedPython) ? managedPython : "python"),
      };
    }
  } catch {
    // The production and standard development workflows have no academic side effects.
  }
  return null;
}

export function mechanicDocumentStorageRoot() {
  return config()?.storage ?? regularDocumentRoot();
}

export function academicBulkEnabled() {
  return process.env.MOTEXA_ACADEMIC_BULK_APPROVAL === "1" && !!config() && !academicQueueEnabled();
}

export function academicQueueEnabled(){
  return process.env.MOTEXA_ACADEMIC_QUEUE === "1" && !!config();
}

export function sharedAcademicDemoUserIds(){
  return config()?.sharedDemo?[...demoRoster.keys()]:undefined;
}

export function isAcademicQueueSignup(email:string){
  return academicQueueEnabled() && !config()?.sharedDemo && academicAccount.test(email);
}

export function eligibleForAcademicQueue(candidate: {
  userId?:string;verificationStatus:string;user:{email:string;status:string};
}){
  return candidate.verificationStatus==="PENDING"&&candidate.user.status==="ACTIVE"&&academicQueueEnabled()&&
    (config()?.sharedDemo?!!candidate.userId&&demoRoster.has(candidate.userId):isAcademicQueueSignup(candidate.user.email));
}

export function eligibleForAcademicBulk(candidate: {
  verificationStatus: string; user: { email: string; status: string }; documents: { kind: string }[];
}) {
  return candidate.verificationStatus === "PENDING" && candidate.user.status === "ACTIVE" &&
    fixtureEmail.test(candidate.user.email) && candidate.documents.some(doc => doc.kind === "CERTIFICATE");
}

export async function academicRegistrationId(email: string) {
  const sample = !academicQueueEnabled() && config() && fixtureEmail.exec(email);
  if (!sample) return undefined;
  const fixtures = JSON.parse(await readFile(path.join(root, "dataset/manifest.json"), "utf8")) as
    { sample: string; registration: { id: string } }[];
  return fixtures.find((fixture) => fixture.sample === `sample-${sample[1]}`)?.registration.id;
}

type Applicant = { id?:string; email: string; fullName: string; status: string; role: string };
type SourceProfile = {
  nationalId: string | null;
  submissionVersion: number;
  specializations: string[];
  documents: { kind: string; id: string; storageKey: string; mimeType: string }[];
};
type Decision = "AWAITING_LICENSE_REVIEW" | "AWAITING_REQUIREMENTS" | "APPROVED" | "REJECTED" | "REUPLOAD_REQUIRED" | "MANUAL_REVIEW";
type Reason = "MATCH" | "MISMATCH" | "EXPIRED" | "UNREADABLE" | "INCOMPLETE" | "UNSUPPORTED" | "UNCERTAIN" | "UNAVAILABLE";
type Evidence = Record<"id" | "name" | "specialty" | "expiry", string>;
const reviewerSuggestions = ["CONSISTENT_FIELDS", "CHECK_REGISTRATION", "CHECK_EXPIRY", "RETAKE_IMAGE", "REVIEW_FIELDS"] as const;
type ReviewerSuggestion = typeof reviewerSuggestions[number];
type Outcome = { score: number | null; evidence: Evidence | null; decision: Decision; reason: Reason; reviewerSuggestion?: ReviewerSuggestion };
type Prepared = Outcome & { source: string; submissionVersion: number; documentVersion: string; validThrough?: string };
type DocumentFields = {qualificationNumber:string|null;issueDate:string|null;expiryDate:string|null;
  fullName?:string|null;nationalId?:string|null;specialty?:string|null;issuer?:string|null};
type Stored = Prepared & { mode?: "LICENSE_ONLY"|"ACADEMIC_QUEUE"; reviewerId?: string; documentFields?:DocumentFields; recommendation?: Decision; finalized?: boolean; documentId?: string };

function sourceFor(profile: SourceProfile, applicant: Applicant, queued=false) {
  const document = profile.documents.find((item) => item.kind === "CERTIFICATE");
  if (!document || applicant.role !== "MECHANIC" || applicant.status !== "ACTIVE" ||
      !(queued?(config()?.sharedDemo
        ? !!applicant.id&&demoRoster.get(applicant.id)?.storageKey===document.storageKey
        : isAcademicQueueSignup(applicant.email)):fixtureEmail.test(applicant.email)) ||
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

function runVerifier(settings: NonNullable<ReturnType<typeof config>>, image: string, registration: object, requireMarker: boolean) {
  const reviewModel = path.join(root, "evaluation", "review-assistant.npz");
  const reviewArgs = requireMarker && existsSync(reviewModel) ? ["--review-model", reviewModel] : [];
  return new Promise<string>((resolve, reject) => {
    const child = execFile(settings.python, [
      path.join(root, "verify.py"), "check", "--image", image, "--registration", "-",
      "--deps", settings.deps, "--head", path.join(root, "evaluation/classifier.npz"), "--as-of", academicDate(), ...(requireMarker?["--license-scan"]:[]), ...reviewArgs,
    ], {
      timeout: 50_000, maxBuffer: 16_384, windowsHide: true,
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
  validateDocumentFields=false,
): Promise<Outcome & { validThrough?: string; documentFields?:DocumentFields }> {
  const { document, specializations } = candidate;
  if (!["image/jpeg", "image/png"].includes(document.mimeType)) {
    return { score: null, evidence: null, decision: "REUPLOAD_REQUIRED", reason: "UNREADABLE" };
  }
  // Uploaded document storage keys are generated by the server.
  if (!/^[a-f0-9-]{36}$/i.test(document.storageKey)) return unavailable();
  const names = specializations.map((specialty) => specialtyNames[specialty]).filter(Boolean);
  if (!names.length) return unavailable();
  try {
    const image=path.join(settings.storage,document.storageKey);
    if(settings.sharedDemo){
      const specimen=applicant.id&&demoRoster.get(applicant.id);
      if(!specimen||specimen.storageKey!==document.storageKey||
        createHash("sha256").update(await readFile(image)).digest("hex")!==specimen.sha256)
        return {score:null,evidence:null,decision:"MANUAL_REVIEW",reason:"UNSUPPORTED"};
    }
    const nameField = /\p{Script=Arabic}/u.test(applicant.fullName) ? "name_ar" : "name";
    const output = JSON.parse(await runVerifier(settings,image,{
      id: profile.nationalId, [nameField]: applicant.fullName,
      specialty: names.map(([en]) => en), specialty_ar: names.map(([, ar]) => ar),
    },validateDocumentFields)) as { score: number | null; evidence: Evidence | null; readable: boolean; documentResult: string;
      validThrough: string | null; documentFields?:DocumentFields; documentType?:string; reviewerSuggestion?:ReviewerSuggestion };
    const documentFields=output.documentFields;
    const reviewerSuggestion = validateDocumentFields && output.reviewerSuggestion && reviewerSuggestions.includes(output.reviewerSuggestion)
      ? { reviewerSuggestion: output.reviewerSuggestion } : {};
    const resultFields=validateDocumentFields?{documentFields,...reviewerSuggestion}:{};

    if (validateDocumentFields&&output.documentType==="unsupported")
      return {score:null,evidence:null,decision:"MANUAL_REVIEW",reason:"UNSUPPORTED"};
    if (output.readable === false) return {
      ...resultFields, score: output.score, evidence: output.evidence, decision: "REUPLOAD_REQUIRED", reason: "UNREADABLE",
    };
    if(validateDocumentFields&&documentFields&&(!documentFields.qualificationNumber||
        !documentFields.issueDate||!documentFields.expiryDate)&&output.documentResult!=="reject")
      return {...resultFields,score:output.score,evidence:output.evidence,decision:"REUPLOAD_REQUIRED",reason:"INCOMPLETE"};
    if (output.documentResult === "approve" && output.validThrough) {
      if(validateDocumentFields&&(!documentFields?.qualificationNumber||!documentFields.issueDate||
          documentFields.issueDate>academicDate()||documentFields.issueDate>output.validThrough)){
        return {...resultFields,score:output.score,evidence:output.evidence,decision:"MANUAL_REVIEW",reason:"UNCERTAIN"};
      }
      return {...resultFields,score:output.score,evidence:output.evidence,decision:"AWAITING_REQUIREMENTS",
        reason:"MATCH",validThrough:output.validThrough};
    }
    if (output.documentResult === "reject") return {
      ...resultFields,score: output.score, evidence: output.evidence, decision: "REJECTED",
      reason: output.evidence?.expiry === "expired" ? "EXPIRED" : "MISMATCH",
    };
    return { ...resultFields, score: output.score, evidence: output.evidence, decision: "MANUAL_REVIEW", reason: "UNCERTAIN" };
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
  if (!settings || academicQueueEnabled()) return undefined;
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
  INCOMPLETE: "Provide the missing fields on a complete vocational license.",
  UNSUPPORTED: "The image could not be identified as a vocational license.",
  UNCERTAIN: "The academic certificate needs manual review because some evidence is uncertain.",
  UNAVAILABLE: "Academic verification is unavailable. The application is pending manual review.",
};

async function persist(tx: Prisma.TransactionClient, profile: { id: string; userId: string }, result: Stored, eventId?: string) {
  if (eventId) await tx.auditLog.update({ where: { id: eventId }, data: { details: result } });
  else await tx.auditLog.create({ data: {targetId:profile.id,actorId:result.reviewerId,
    action:result.mode==="ACADEMIC_QUEUE"?queueEvent:event,details:result} });
  const status = {
    AWAITING_LICENSE_REVIEW: null, AWAITING_REQUIREMENTS: null, MANUAL_REVIEW: null, APPROVED: "VERIFIED",
    REJECTED: "REJECTED", REUPLOAD_REQUIRED: "NEEDS_COMPLETION",
  } as const;
  const next = status[result.decision];
  if (!next) {
    if(result.mode==="ACADEMIC_QUEUE"&&result.finalized&&result.decision==="MANUAL_REVIEW"){
      await tx.notification.create({data:{userId:profile.userId,relatedUserId:profile.userId,kind:"DECISION",
        title:"Application under manual review",body:"A reviewer will check your vocational license and application."}});
    }
    return;
  }
  const note = (result.mode === "LICENSE_ONLY" || result.mode === "ACADEMIC_QUEUE") && result.decision === "APPROVED"
    ? "Your academic application was approved after your vocational license matched your registration."
    : result.mode === "LICENSE_ONLY" && result.reason === "UNCERTAIN"
      ? "Re-upload a clear vocational license so your registration details can be verified."
      : result.mode==="ACADEMIC_QUEUE"&&result.decision==="REUPLOAD_REQUIRED"
        ? "Provide a complete and legible vocational license for manual review."
        : result.mode==="ACADEMIC_QUEUE"&&result.decision==="REJECTED"&&result.reason==="MATCH"
          ? "The reviewer did not accept the vocational license after checking the original document."
          : messages[result.reason];
  await tx.mechanicProfile.update({
    where: { id: profile.id },
    data: { verificationStatus: next, reviewNotes: note, reviewedAt: new Date(), reviewedById: result.reviewerId ?? null },
  });
  await tx.notification.create({ data: {
    userId: profile.userId, relatedUserId: profile.userId, kind: "DECISION",
    title: next === "VERIFIED" ? (result.mode==="ACADEMIC_QUEUE"?"Academic application approved":"Mechanic account approved") :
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
  if (!config() || academicQueueEnabled()) return;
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
  if (!config() || academicQueueEnabled()) return;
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

export async function reviewAcademicLicense(
  {userId,submissionVersion}:BulkTarget,reviewerId:string,lease?:{id:string;token:string},
){
  if(lease)return reviewQueuedLicense({userId,submissionVersion},reviewerId,lease);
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

async function reviewQueuedLicense(target:BulkTarget,reviewerId:string,lease:{id:string;token:string}){
  const settings=config();
  if(!settings||!academicQueueEnabled())fail(404,"Academic queue is unavailable.");
  const {userId,submissionVersion}=target;
  const load=(db:Pick<Prisma.TransactionClient,"mechanicProfile">)=>db.mechanicProfile.findUnique({
    where:{userId},include:{user:true,documents:true},
  });
  const eligible=(profile:Awaited<ReturnType<typeof load>>)=>profile?.submittedAt&&
    profile.submissionVersion===submissionVersion&&eligibleForAcademicQueue(profile);
  const initial=await load(prisma);
  const reviewerBeforeScan=await prisma.user.findFirst({where:{id:reviewerId,status:"ACTIVE",
    OR:[{role:"SUPER_ADMIN"},{role:"ADMIN",adminPermissions:{some:{permission:"MANAGE_MECHANICS"}}}]},select:{id:true}});
  const source=reviewerBeforeScan&&initial&&eligible(initial)?sourceFor(initial,initial.user,true):null;
  const outcome=source&&initial?await verify(settings,source,initial,initial.user,true):null;

  return prisma.$transaction(async tx=>{
    const [task]=await tx.$queryRaw<{id:string}[]>`
      SELECT "id" FROM "AcademicVerificationTask" WHERE "id"=${lease.id} AND "state"='RUNNING'
        AND "leaseToken"=${lease.token} AND "leaseUntil">=now() FOR UPDATE`;
    if(!task)return;
    const finish=async (result:{decision:string;verification?:ReturnType<typeof publicVerification>})=>{
      await tx.$executeRaw`UPDATE "AcademicVerificationTask" SET "state"='DONE',"finishedAt"=now(),
        "leaseToken"=NULL,"leaseUntil"=NULL,"result"=${JSON.stringify(result)}::jsonb WHERE "id"=${task.id}`;
    };
    const reviewer=await tx.user.findFirst({where:{id:reviewerId,status:"ACTIVE",
      OR:[{role:"SUPER_ADMIN"},{role:"ADMIN",adminPermissions:{some:{permission:"MANAGE_MECHANICS"}}}]},select:{id:true}});
    if(!reviewer){await finish({decision:"SKIPPED"});return;}
    await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${userId} FOR UPDATE`;
    const current=await load(tx);
    if(!current||!eligible(current)){await finish({decision:"SKIPPED"});return;}
    const currentSource=sourceFor(current,current.user,true);
    if(currentSource?.source!==source?.source){await finish({decision:"SKIPPED"});return;}
    const missing=!current.documents.some(doc=>doc.kind==="CERTIFICATE");
    const result:Stored={
      ...(outcome??{score:null,evidence:null,decision:missing?"REUPLOAD_REQUIRED":"MANUAL_REVIEW",
        reason:missing?"UNREADABLE":"UNCERTAIN"}),
      submissionVersion,source:source?.source??"",documentVersion:source?.documentVersion??"",
      reviewerId,mode:"ACADEMIC_QUEUE",documentId:source?.document.id,
    };
    if(result.decision==="AWAITING_REQUIREMENTS"){
      if(!result.validThrough||result.validThrough<academicDate()){
        result.decision="REJECTED";
        result.reason="EXPIRED";
        if(result.evidence)result.evidence={...result.evidence,expiry:"expired"};
      }else result.decision="APPROVED";
    }
    const pending:Stored={...result,recommendation:result.decision,decision:"AWAITING_LICENSE_REVIEW",finalized:false};
    await persist(tx,current,pending);
    await finish({decision:pending.decision,verification:publicVerification(pending)});
  });
}

export async function getAcademicVerification(profileId: string, version: number) {
  if (!config()) return undefined;
  if(academicQueueEnabled()){
    const row=await prisma.auditLog.findFirst({where:{targetId:profileId,action:queueEvent,
      details:{path:["submissionVersion"],equals:version}},orderBy:{createdAt:"desc"},select:{details:true}});
    if(row)return publicVerification(row.details as Stored);
  }
  const verification = await latest(prisma, profileId, version);
  if (!verification) return undefined;
  return publicVerification(verification.result);
}

function publicVerification({score,evidence,decision,reason,submissionVersion,documentFields,mode,reviewerSuggestion,
  recommendation,finalized,documentId}:Stored) {
  return {score,evidence,decision,reason,submissionVersion,...(mode==="ACADEMIC_QUEUE"?{mode}:{}),
    ...(documentFields?{documentFields}:{}),...(reviewerSuggestion?{reviewerSuggestion}:{}),
    ...(recommendation?{recommendation,finalized,documentId}:{})};
}

const reviewDecisions = {accept:"APPROVED",reject:"REJECTED",completion:"REUPLOAD_REQUIRED",manual:"MANUAL_REVIEW"} as const;
export async function finalizeAcademicTask(taskId:string,reviewerId:string,choice:unknown,reviewed:unknown) {
  if (!academicQueueEnabled()) fail(404,"Academic queue is unavailable.");
  if(typeof choice!=="string"||!Object.hasOwn(reviewDecisions,choice)||reviewed!==true)
    fail(400,"Review the original evidence and choose a decision.");
  const decision=reviewDecisions[choice as keyof typeof reviewDecisions];
  return prisma.$transaction(async tx=>{
    const [task]=await tx.$queryRaw<{userId:string;submissionVersion:number}[]>`
      SELECT t."userId",t."submissionVersion" FROM "AcademicVerificationTask" t
      JOIN "AcademicVerificationBatch" b ON b."id"=t."batchId"
      WHERE t."id"=${taskId} AND b."reviewerId"=${reviewerId} AND t."state"='DONE'
      FOR UPDATE OF t`;
    if(!task)fail(404,"Completed scan not found.");
    await tx.$queryRaw`SELECT "id" FROM "MechanicProfile" WHERE "userId"=${task.userId} FOR UPDATE`;
    const profile=await tx.mechanicProfile.findUnique({where:{userId:task.userId},include:{user:true,documents:true}});
    if(!profile||!profile.submittedAt||profile.submissionVersion!==task.submissionVersion||!eligibleForAcademicQueue(profile))
      fail(409,"The application changed after the scan.");
    const row=await tx.auditLog.findFirst({where:{targetId:profile.id,action:queueEvent,
      details:{path:["submissionVersion"],equals:task.submissionVersion}},orderBy:{createdAt:"desc"}});
    const scan=row?.details as Stored|undefined;
    if(!row||!scan||scan.finalized||scan.decision!=="AWAITING_LICENSE_REVIEW"||
        scan.source!==(sourceFor(profile,profile.user,true)?.source??""))
      fail(409,"The scan has already been reviewed or the document changed.");
    if(scan.documentId&&decision!=="MANUAL_REVIEW"){
      const opened=await tx.auditLog.findFirst({where:{actorId:reviewerId,targetId:profile.id,
        action:"MECHANIC_DOCUMENT_VIEWED",createdAt:{gte:row.createdAt},
        details:{path:["documentId"],equals:scan.documentId}},select:{id:true}});
      if(!opened)fail(409,"Open the original document before recording this decision.");
    }
    if(decision==="APPROVED"&&(scan.recommendation!=="APPROVED"||!scan.validThrough||scan.validThrough<academicDate()))
      fail(409,"Only a current, matching license can be accepted through this path. Use manual review.");
    const result:Stored={...scan,reviewerId,decision,finalized:true};
    await persist(tx,profile,result,row.id);
    const verification=publicVerification(result);
    await tx.$executeRaw`UPDATE "AcademicVerificationTask"
      SET "result"=${JSON.stringify({decision,verification})}::jsonb WHERE "id"=${taskId}`;
    return verification;
  });
}

export async function requiresAcademicAssessment(tx: Prisma.TransactionClient, profileId: string, version: number) {
  return !!config() && !!await latest(tx, profileId, version);
}
