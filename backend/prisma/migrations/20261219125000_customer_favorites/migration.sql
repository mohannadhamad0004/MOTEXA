CREATE TABLE "CustomerFavorite" (
    "id" TEXT PRIMARY KEY,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customerId" TEXT NOT NULL,
    "shopId" TEXT,
    "companyId" TEXT,
    "truckId" TEXT,
    "driverId" TEXT,
    CONSTRAINT "CustomerFavorite_one_target" CHECK (num_nonnulls("shopId", "companyId", "truckId", "driverId") = 1),
    CONSTRAINT "CustomerFavorite_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CustomerFavorite_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "PartsShopProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CustomerFavorite_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "TowCompanyProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CustomerFavorite_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "Truck"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CustomerFavorite_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "TowDriver"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CustomerFavorite_customerId_shopId_key" ON "CustomerFavorite"("customerId", "shopId");
CREATE UNIQUE INDEX "CustomerFavorite_customerId_companyId_key" ON "CustomerFavorite"("customerId", "companyId");
CREATE UNIQUE INDEX "CustomerFavorite_customerId_truckId_key" ON "CustomerFavorite"("customerId", "truckId");
CREATE UNIQUE INDEX "CustomerFavorite_customerId_driverId_key" ON "CustomerFavorite"("customerId", "driverId");
