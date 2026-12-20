CREATE TABLE "AcademicVerificationBatch" (
  "id" TEXT PRIMARY KEY,
  "reviewerId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AcademicVerificationBatch_reviewer_created_idx"
  ON "AcademicVerificationBatch" ("reviewerId", "createdAt" DESC);

CREATE TABLE "AcademicVerificationTask" (
  "id" TEXT PRIMARY KEY,
  "batchId" TEXT NOT NULL REFERENCES "AcademicVerificationBatch" ("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL,
  "submissionVersion" INTEGER NOT NULL,
  "applicantName" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'QUEUED' CHECK ("state" IN ('QUEUED', 'RUNNING', 'DONE')),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "leaseUntil" TIMESTAMPTZ,
  "leaseToken" TEXT,
  "finishedAt" TIMESTAMPTZ,
  "result" JSONB,
  UNIQUE ("batchId", "position"),
  UNIQUE ("userId", "submissionVersion")
);
CREATE INDEX "AcademicVerificationTask_claim_idx" ON "AcademicVerificationTask" ("state", "leaseUntil", "batchId", "position");
