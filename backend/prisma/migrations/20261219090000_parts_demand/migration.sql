CREATE TABLE "PartsDemand" (
    "id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "topicCustomer" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "make" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "missing" BOOLEAN NOT NULL,
    CONSTRAINT "PartsDemand_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PartsDemand_day_topicCustomer_key" ON "PartsDemand"("day", "topicCustomer");
