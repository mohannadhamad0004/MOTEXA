BEGIN;

DELETE FROM "CreateReceipt" WHERE "operation" = 'mechanic-request';

DELETE FROM "ProviderFile"
WHERE "garageId" IS NOT NULL OR "garageMechanicId" IS NOT NULL
   OR "purpose" IN ('GARAGE_DOCUMENT', 'GARAGE_MECHANIC_PHOTO', 'GARAGE_MECHANIC_ID');
DELETE FROM "ProviderMessage" WHERE "garageId" IS NOT NULL;

ALTER TABLE "ProviderFile" DROP COLUMN "garageId", DROP COLUMN "garageMechanicId";
ALTER TABLE "ProviderMessage" DROP COLUMN "garageId";

DROP TABLE "MechanicJobTrail", "MechanicRequest", "GarageMechanic", "GarageProfile";
DROP TABLE "MechanicApplicationDocument", "MechanicSkillApplication", "MechanicApplication";
DROP TABLE "MechanicEmailCheck", "MechanicDocument", "MechanicProfile";

DROP TYPE "MechanicVerificationStatus", "ReviewItemStatus", "MechanicReviewStatus",
  "PreReviewObservation", "MechanicDocumentKind", "MechanicRequestStatus",
  "MechanicServiceMode", "GarageMechanicApproval";

ALTER TYPE "UserRole" RENAME TO "UserRole_old";
CREATE TYPE "UserRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'CUSTOMER', 'PARTS_PROVIDER', 'TOW_PROVIDER', 'TOW_DRIVER');
ALTER TABLE "User" ALTER COLUMN "role" TYPE "UserRole" USING ("role"::text::"UserRole");
DROP TYPE "UserRole_old";

ALTER TYPE "ProviderFilePurpose" RENAME TO "ProviderFilePurpose_old";
CREATE TYPE "ProviderFilePurpose" AS ENUM (
  'TRUCK_PHOTO', 'TRUCK_REGISTRATION', 'TRUCK_INSURANCE', 'TRUCK_OPERATING_LICENSE',
  'TOW_COMPANY_DOCUMENT', 'PRODUCT_IMAGE', 'PARTS_SHOP_DOCUMENT', 'MESSAGE_ATTACHMENT',
  'DRIVER_PHOTO', 'DRIVER_LICENCE'
);
ALTER TABLE "ProviderFile" ALTER COLUMN "purpose" TYPE "ProviderFilePurpose"
  USING ("purpose"::text::"ProviderFilePurpose");
DROP TYPE "ProviderFilePurpose_old";

COMMIT;
