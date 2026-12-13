-- Sockets for the mechanics merge (docs/merge/PREP-EDITS.md items 6 and 7). Additive only.
-- The new role value is not used anywhere in this migration (PostgreSQL: a value added in a transaction can't be used in it).
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'MECHANIC';

-- Notification: optional metadata for the mechanics module. No default on "kind", so existing tow / parts rows stay NULL.
-- The FK "serviceRequestId" -> "ServiceRequest"("id") ON DELETE CASCADE is added by the core mechanics migration with that table.
ALTER TABLE "Notification" ADD COLUMN "kind" TEXT,
ADD COLUMN "serviceRequestId" TEXT,
ADD COLUMN "relatedUserId" TEXT;

CREATE INDEX "Notification_serviceRequestId_userId_createdAt_idx" ON "Notification"("serviceRequestId", "userId", "createdAt");

-- My Garage: optional fuel for the AI car assistant.
ALTER TABLE "CustomerGarageCar" ADD COLUMN "fuel" TEXT;
ALTER TABLE "CustomerGarageCar" ADD CONSTRAINT "CustomerGarageCar_fuel_check"
  CHECK ("fuel" IS NULL OR "fuel" IN ('PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC'));
