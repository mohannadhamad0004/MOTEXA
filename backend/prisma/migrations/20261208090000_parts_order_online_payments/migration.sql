ALTER TYPE "PartsPayment" ADD VALUE 'ONLINE_CARD';

CREATE TYPE "PaymentStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'PAID', 'FAILED', 'REFUND_PENDING', 'REFUNDED');

ALTER TABLE "PartsOrder" ADD COLUMN "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
ADD COLUMN "onlinePaidAt" TIMESTAMP(3);

CREATE TABLE "PartsOrderPayment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'LAHZA',
    "reference" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "authorizationUrl" TEXT,
    "callbackUrl" TEXT,
    "providerTxnId" TEXT,
    "rawVerify" JSONB,
    "paidAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "refundReference" TEXT,
    "refundAmountMinor" INTEGER,
    "refundCurrency" TEXT,
    "refundRequestedAt" TIMESTAMP(3),
    "nextCheckAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PartsOrderPayment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PartsOrderPayment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PartsOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PartsOrderPayment_orderId_key" ON "PartsOrderPayment"("orderId");
CREATE UNIQUE INDEX "PartsOrderPayment_reference_key" ON "PartsOrderPayment"("reference");
CREATE INDEX "PartsOrderPayment_nextCheckAt_idx" ON "PartsOrderPayment"("nextCheckAt");
CREATE INDEX "PartsOrder_payment_status_createdAt_idx" ON "PartsOrder"("payment", "status", "createdAt");
