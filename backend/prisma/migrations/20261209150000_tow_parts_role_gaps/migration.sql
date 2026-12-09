ALTER TABLE "TowCompanyProfile"
  ADD COLUMN "suspendedAt" TIMESTAMP(3),
  ADD COLUMN "suspensionReason" TEXT;

ALTER TABLE "PartsShopProfile"
  ADD COLUMN "suspendedAt" TIMESTAMP(3),
  ADD COLUMN "suspensionReason" TEXT;

ALTER TABLE "PartsProduct" ADD COLUMN "ownerPausedAt" TIMESTAMP(3);
