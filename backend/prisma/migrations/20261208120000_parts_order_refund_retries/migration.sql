CREATE TYPE "RefundSubmission" AS ENUM ('REJECTED', 'UNKNOWN', 'EXISTS');

ALTER TABLE "PartsOrderPayment"
    ADD COLUMN "refundSubmission" "RefundSubmission",
    ADD COLUMN "refundAttemptCount" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "refundAutoRetries" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "refundLastError" TEXT;

UPDATE "PartsOrderPayment"
SET "nextCheckAt" = CURRENT_TIMESTAMP
WHERE "status" = 'REFUND_PENDING' AND "nextCheckAt" IS NULL;
