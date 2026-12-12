BEGIN;
ALTER TABLE "ServiceRequest" ADD COLUMN "responseExpiresAt" TIMESTAMP(3);
CREATE INDEX "ServiceRequest_status_responseExpiresAt_idx" ON "ServiceRequest"("status", "responseExpiresAt");
CREATE TABLE "WorkshopReview" (
  "requestId" TEXT PRIMARY KEY REFERENCES "ServiceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
  "feedback" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMIT;
