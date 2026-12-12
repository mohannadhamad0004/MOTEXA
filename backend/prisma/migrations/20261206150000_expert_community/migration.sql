BEGIN;
ALTER TABLE "ConsultationAvailability" ADD COLUMN "whatsappConsentNumber" TEXT;

CREATE TABLE "ExpertQuestion" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "specialization" TEXT,
  "clientKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "ExpertQuestion_customerId_clientKey_key" ON "ExpertQuestion" ("customerId", "clientKey");
CREATE INDEX "ExpertQuestion_createdAt_id_idx" ON "ExpertQuestion" ("createdAt", "id");
CREATE INDEX "ExpertQuestion_specialization_createdAt_id_idx" ON "ExpertQuestion" ("specialization", "createdAt", "id");

CREATE TABLE "ExpertEntry" (
  "id" TEXT PRIMARY KEY,
  "questionId" TEXT NOT NULL REFERENCES "ExpertQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "authorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "parentId" TEXT,
  "body" TEXT NOT NULL,
  "clientKey" TEXT NOT NULL,
  "selected" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExpertEntry_id_questionId_key" UNIQUE ("id", "questionId"),
  FOREIGN KEY ("parentId", "questionId") REFERENCES "ExpertEntry"("id", "questionId") ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK (("kind" = 'EXPERT_REPLY' AND "parentId" IS NULL)
      OR ("kind" IN ('FOLLOW_UP', 'EXPERT_ANSWER') AND "parentId" IS NOT NULL AND NOT "selected"))
);
CREATE UNIQUE INDEX "ExpertEntry_questionId_authorId_clientKey_key" ON "ExpertEntry" ("questionId", "authorId", "clientKey");
CREATE INDEX "ExpertEntry_questionId_parentId_createdAt_id_idx" ON "ExpertEntry" ("questionId", "parentId", "createdAt", "id");
CREATE UNIQUE INDEX "ExpertEntry_one_selected" ON "ExpertEntry" ("questionId") WHERE "selected";

ALTER TABLE "Consultation" ADD COLUMN "communityQuestionId" TEXT REFERENCES "ExpertQuestion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Consultation_communityQuestionId_idx" ON "Consultation" ("communityQuestionId");
COMMIT;
