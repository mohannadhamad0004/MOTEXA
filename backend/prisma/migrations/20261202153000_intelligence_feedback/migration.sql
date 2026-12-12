BEGIN;
CREATE TABLE "IntelligenceFeedback" (
  "caseId" TEXT PRIMARY KEY REFERENCES "IntelligenceCase"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "serviceRequestId" TEXT NOT NULL UNIQUE REFERENCES "ServiceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "diagnosis" TEXT,
  "confirmedAt" TIMESTAMP(3),
  CHECK (("diagnosis" IS NULL) = ("confirmedAt" IS NULL))
);
COMMIT;
