BEGIN;
CREATE TABLE "IntelligenceHandoff" (
    "id" TEXT NOT NULL,
    "turnId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "requestId" TEXT,
    "consultationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntelligenceHandoff_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "IntelligenceHandoff_turn_fkey" FOREIGN KEY ("turnId") REFERENCES "IntelligenceTurn"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "IntelligenceHandoff_request_fkey" FOREIGN KEY ("requestId") REFERENCES "ServiceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "IntelligenceHandoff_consultation_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "IntelligenceHandoff_mode_check" CHECK ("mode" IN ('WORKSHOP', 'ON_SITE', 'ONLINE') AND ("consultationId" IS NULL OR "mode" = 'ONLINE'))
);
CREATE UNIQUE INDEX "IntelligenceHandoff_requestId_key" ON "IntelligenceHandoff"("requestId");
CREATE UNIQUE INDEX "IntelligenceHandoff_consultationId_key" ON "IntelligenceHandoff"("consultationId");
CREATE UNIQUE INDEX "IntelligenceHandoff_turnId_mode_key" ON "IntelligenceHandoff"("turnId", "mode");
COMMIT;
