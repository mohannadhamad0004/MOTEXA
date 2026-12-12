BEGIN;
-- CreateTable
CREATE TABLE "ConsultationAvailability" (
    "mechanicId" TEXT NOT NULL,
    "available" BOOLEAN NOT NULL DEFAULT false,
    "avatar" BYTEA,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultationAvailability_pkey" PRIMARY KEY ("mechanicId")
);

-- CreateTable
CREATE TABLE "Consultation" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "vehicleSnapshot" JSONB NOT NULL,
    "requestId" TEXT,
    "clientKey" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'MATCHING',
    "category" TEXT NOT NULL,
    "specialization" TEXT,
    "description" TEXT NOT NULL,
    "beganAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "report" JSONB,
    "rating" INTEGER,
    "feedback" TEXT,

    CONSTRAINT "Consultation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultationInvitation" (
    "consultationId" TEXT NOT NULL,
    "mechanicId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'INVITED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultationInvitation_pkey" PRIMARY KEY ("consultationId","mechanicId")
);

-- CreateTable
CREATE TABLE "ConsultationMessage" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "clientKey" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),

    CONSTRAINT "ConsultationMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultationMedia" (
    "id" TEXT NOT NULL,
    "uploaderId" TEXT NOT NULL,
    "consultationId" TEXT,
    "messageId" TEXT,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "duration" DOUBLE PRECISION,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultationMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultationPresence" (
    "consultationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL,
    "typingUntil" TIMESTAMP(3),

    CONSTRAINT "ConsultationPresence_pkey" PRIMARY KEY ("consultationId","userId")
);

-- CreateTable
CREATE TABLE "ConsultationCall" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "callerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RINGING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "ConsultationCall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultationSignal" (
    "id" SERIAL NOT NULL,
    "callId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultationSignal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultationHandoff" (
    "requestId" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,

    CONSTRAINT "ConsultationHandoff_pkey" PRIMARY KEY ("requestId")
);

-- CreateIndex
CREATE INDEX "ConsultationAvailability_available_idx" ON "ConsultationAvailability"("available");

-- CreateIndex
CREATE UNIQUE INDEX "Consultation_requestId_key" ON "Consultation"("requestId");

-- CreateIndex
CREATE INDEX "Consultation_customerId_createdAt_id_idx" ON "Consultation"("customerId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Consultation_status_expiresAt_idx" ON "Consultation"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Consultation_customerId_clientKey_key" ON "Consultation"("customerId", "clientKey");

-- CreateIndex
CREATE INDEX "ConsultationInvitation_mechanicId_createdAt_consultationId_idx" ON "ConsultationInvitation"("mechanicId", "createdAt", "consultationId");

-- CreateIndex
CREATE INDEX "ConsultationMessage_consultationId_createdAt_id_idx" ON "ConsultationMessage"("consultationId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ConsultationMessage_consultationId_senderId_clientKey_key" ON "ConsultationMessage"("consultationId", "senderId", "clientKey");

-- CreateIndex
CREATE INDEX "ConsultationMedia_consultationId_messageId_idx" ON "ConsultationMedia"("consultationId", "messageId");

-- CreateIndex
CREATE INDEX "ConsultationMedia_uploaderId_createdAt_idx" ON "ConsultationMedia"("uploaderId", "createdAt");

-- CreateIndex
CREATE INDEX "ConsultationCall_consultationId_createdAt_id_idx" ON "ConsultationCall"("consultationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "ConsultationSignal_callId_id_idx" ON "ConsultationSignal"("callId", "id");

-- CreateIndex
CREATE INDEX "ConsultationHandoff_consultationId_idx" ON "ConsultationHandoff"("consultationId");

-- AddForeignKey
ALTER TABLE "ConsultationAvailability" ADD CONSTRAINT "ConsultationAvailability_mechanicId_fkey" FOREIGN KEY ("mechanicId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "CustomerVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ServiceRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationInvitation" ADD CONSTRAINT "ConsultationInvitation_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationInvitation" ADD CONSTRAINT "ConsultationInvitation_mechanicId_fkey" FOREIGN KEY ("mechanicId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationMessage" ADD CONSTRAINT "ConsultationMessage_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationMessage" ADD CONSTRAINT "ConsultationMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationMedia" ADD CONSTRAINT "ConsultationMedia_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationMedia" ADD CONSTRAINT "ConsultationMedia_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationMedia" ADD CONSTRAINT "ConsultationMedia_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ConsultationMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationPresence" ADD CONSTRAINT "ConsultationPresence_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationPresence" ADD CONSTRAINT "ConsultationPresence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationCall" ADD CONSTRAINT "ConsultationCall_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationCall" ADD CONSTRAINT "ConsultationCall_callerId_fkey" FOREIGN KEY ("callerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationSignal" ADD CONSTRAINT "ConsultationSignal_callId_fkey" FOREIGN KEY ("callId") REFERENCES "ConsultationCall"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationHandoff" ADD CONSTRAINT "ConsultationHandoff_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ServiceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationHandoff" ADD CONSTRAINT "ConsultationHandoff_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The existing active ServiceRequest index enforces cross-service occupancy.
CREATE UNIQUE INDEX "Consultation_one_open_customer" ON "Consultation" ("customerId")
 WHERE "status" IN ('MATCHING','ACTIVE');
CREATE UNIQUE INDEX "ConsultationCall_one_open" ON "ConsultationCall" ("consultationId")
 WHERE "status" IN ('RINGING','ACTIVE');
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_status_check"
 CHECK ("status" IN ('MATCHING','ACTIVE','COMPLETED','CANCELLED','FAILED','EXPIRED','UNMATCHED'));
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_completed_report_check"
 CHECK ("status" <> 'COMPLETED' OR ("report" IS NOT NULL AND "requestId" IS NOT NULL)),
 ADD CONSTRAINT "Consultation_rating_check" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "ConsultationInvitation" ADD CONSTRAINT "ConsultationInvitation_status_check"
 CHECK ("status" IN ('INVITED','ACCEPTED','DECLINED','WITHDRAWN','UNAVAILABLE','SELECTED','CLOSED'));
ALTER TABLE "ConsultationCall" ADD CONSTRAINT "ConsultationCall_status_check"
 CHECK ("status" IN ('RINGING','ACTIVE','ENDED','DECLINED','MISSED','FAILED')),
 ADD CONSTRAINT "ConsultationCall_kind_check" CHECK ("kind" IN ('AUDIO','VIDEO'));
COMMIT;
