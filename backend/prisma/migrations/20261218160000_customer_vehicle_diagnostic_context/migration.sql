BEGIN;

ALTER TABLE "CustomerVehicle"
  ADD COLUMN "engineType" TEXT,
  ADD COLUMN "transmission" TEXT,
  ADD COLUMN "drivetrain" TEXT,
  ADD COLUMN "mileageKm" INTEGER,
  DROP CONSTRAINT "CustomerVehicle_fuel_check",
  ADD CONSTRAINT "CustomerVehicle_fuel_check"
    CHECK ("fuel" IN ('PETROL', 'DIESEL', 'HYBRID', 'PHEV', 'ELECTRIC'));

COMMIT;
