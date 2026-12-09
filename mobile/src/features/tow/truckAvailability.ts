import type { Truck } from "./towService";

type TruckEligibility = Pick<Truck, "canTakeNewWork" | "verification" | "archivedAt" | "expiredDocuments">;
type TruckAvailability = TruckEligibility & Pick<Truck, "operational" | "hasActiveJob">;

export function isTruckEligibleForNewWork(truck: TruckEligibility) {
  return truck.canTakeNewWork ?? (
    truck.verification === "APPROVED" && !truck.archivedAt && !truck.expiredDocuments?.length
  );
}

export function isTruckAvailableForNewWork(truck: TruckAvailability) {
  return truck.operational === "AVAILABLE" && !truck.hasActiveJob && isTruckEligibleForNewWork(truck);
}
