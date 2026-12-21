BEGIN;
ALTER TABLE "CustomerGarageCar"
  ADD COLUMN "engineType" TEXT,
  ADD COLUMN "transmission" TEXT,
  ADD COLUMN "drivetrain" TEXT,
  ADD COLUMN "mileageKm" INTEGER,
  DROP CONSTRAINT "CustomerGarageCar_fuel_check",
  ADD CONSTRAINT "CustomerGarageCar_fuel_check" CHECK ("fuel" IN ('PETROL','DIESEL','HYBRID','PHEV','ELECTRIC')),
  ADD CONSTRAINT "CustomerGarageCar_engineType_check" CHECK ("engineType" IN ('TURBO','NATURALLY_ASPIRATED')),
  ADD CONSTRAINT "CustomerGarageCar_transmission_check" CHECK ("transmission" IN ('MANUAL','AUTOMATIC','CVT','DCT','SINGLE_SPEED','POWER_SPLIT')),
  ADD CONSTRAINT "CustomerGarageCar_drivetrain_check" CHECK ("drivetrain" IN ('FWD','RWD','AWD','4WD')),
  ADD CONSTRAINT "CustomerGarageCar_mileageKm_check" CHECK ("mileageKm" BETWEEN 0 AND 5000000);
COMMIT;
