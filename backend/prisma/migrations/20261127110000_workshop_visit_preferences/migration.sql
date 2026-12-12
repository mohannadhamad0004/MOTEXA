ALTER TABLE "ServiceRequest"
  ADD COLUMN "preferredVisitAt" TIMESTAMP(3),
  ADD COLUMN "issuePhotoBytes" BYTEA,
  ADD COLUMN "issuePhotoDigest" TEXT,
  ADD COLUMN "issuePhotoUpdatedAt" TIMESTAMP(3);
