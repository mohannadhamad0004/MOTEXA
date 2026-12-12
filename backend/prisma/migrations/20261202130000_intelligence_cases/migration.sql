BEGIN;

CREATE TABLE "IntelligenceCase" (
  "id" TEXT PRIMARY KEY,
  "ownerId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "vehicleId" TEXT REFERENCES "CustomerVehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "vehicleSnapshot" JSONB,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "hazardCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "modelUrgency" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "IntelligenceCase_ownerId_updatedAt_idx" ON "IntelligenceCase" ("ownerId", "updatedAt");

CREATE TABLE "IntelligenceTurn" (
  "id" TEXT PRIMARY KEY,
  "caseId" TEXT NOT NULL REFERENCES "IntelligenceCase"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "revision" INTEGER NOT NULL,
  "language" TEXT NOT NULL CHECK ("language" IN ('en', 'ar')),
  "message" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING', 'COMPLETE', 'SUPERSEDED')),
  "report" JSONB,
  "recommendations" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  UNIQUE ("caseId", "revision")
);

COMMIT;
