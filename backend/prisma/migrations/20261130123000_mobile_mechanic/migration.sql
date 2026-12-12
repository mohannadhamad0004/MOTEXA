BEGIN;
ALTER TABLE "MechanicProfile" ADD COLUMN "mobileAvailableAt" TIMESTAMP(3),
  ADD COLUMN "mobileLatitude" DOUBLE PRECISION, ADD COLUMN "mobileLongitude" DOUBLE PRECISION;
ALTER TABLE "ServiceRequest" ADD COLUMN "mobileWorkflow" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Notification" ADD COLUMN "serviceRequestId" TEXT REFERENCES "ServiceRequest"("id") ON DELETE CASCADE;
ALTER TABLE "MechanicMessage" ADD COLUMN "serviceRequestId" TEXT REFERENCES "ServiceRequest"("id") ON DELETE CASCADE;
CREATE INDEX "Notification_serviceRequestId_userId_createdAt_idx" ON "Notification" ("serviceRequestId", "userId", "createdAt");
CREATE INDEX "MechanicMessage_serviceRequestId_createdAt_id_idx" ON "MechanicMessage" ("serviceRequestId", "createdAt", "id");

CREATE TABLE "MobileService" (
  "requestId" TEXT PRIMARY KEY REFERENCES "ServiceRequest"("id") ON DELETE CASCADE,
  "stage" TEXT NOT NULL DEFAULT 'PENDING', "specialization" TEXT NOT NULL, "fingerprint" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL, "address" TEXT, "latitude" DOUBLE PRECISION, "longitude" DOUBLE PRECISION,
  "travelToken" TEXT, "mechanicLatitude" DOUBLE PRECISION, "mechanicLongitude" DOUBLE PRECISION,
  "positionAt" TIMESTAMP(3), "diagnosis" TEXT, "proposal" TEXT, "progress" INTEGER NOT NULL DEFAULT 0,
  "progressNote" TEXT, "completedAt" TIMESTAMP(3), "rating" INTEGER, "review" TEXT,
  CONSTRAINT "MobileService_rating_check" CHECK ("rating" BETWEEN 1 AND 5),
  CONSTRAINT "MobileService_progress_check" CHECK ("progress" BETWEEN 0 AND 100)
);
CREATE INDEX "MobileService_stage_expiresAt_idx" ON "MobileService" ("stage", "expiresAt");
CREATE TABLE "MobileIssuePhoto" (
  "id" TEXT PRIMARY KEY, "requestId" TEXT NOT NULL REFERENCES "MobileService"("requestId") ON DELETE CASCADE,
  "bytes" BYTEA NOT NULL
);
CREATE INDEX "MobileIssuePhoto_requestId_idx" ON "MobileIssuePhoto" ("requestId");
CREATE UNIQUE INDEX "ServiceRequest_one_open_mobile_customer" ON "ServiceRequest" ("customerId")
  WHERE "mobileWorkflow" AND "status" IN ('NEW', 'ACCEPTED', 'IN_PROGRESS');
CREATE UNIQUE INDEX "ServiceRequest_one_pending_mobile_mechanic" ON "ServiceRequest" ("mechanicId")
  WHERE "mobileWorkflow" AND "status" = 'NEW';
COMMIT;
