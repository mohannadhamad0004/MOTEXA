CREATE TABLE "CreateReceipt" (
    "actorId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "resourceId" TEXT,
    CONSTRAINT "CreateReceipt_pkey" PRIMARY KEY ("actorId", "operation", "key"),
    CONSTRAINT "CreateReceipt_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "RateLimit" ADD COLUMN "inFlight" INTEGER NOT NULL DEFAULT 0;
