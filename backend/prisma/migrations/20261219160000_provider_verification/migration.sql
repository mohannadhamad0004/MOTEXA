CREATE TABLE "ProviderVerification" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "outcome" TEXT NOT NULL DEFAULT 'QUEUED',
  "findings" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "ProviderVerification_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderVerification_kind_applicationId_version_key" ON "ProviderVerification"("kind","applicationId","version");
CREATE INDEX "ProviderVerification_outcome_createdAt_idx" ON "ProviderVerification"("outcome","createdAt");
