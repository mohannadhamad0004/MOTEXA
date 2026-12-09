import assert from "node:assert/strict";
import test from "node:test";
import { isTruckAvailableForNewWork, isTruckEligibleForNewWork } from "../src/features/tow/truckAvailability.ts";

test("truck availability respects approval, expiry, archives, active jobs and the operator switch", () => {
  const available = { verification: "APPROVED", operational: "AVAILABLE", hasActiveJob: false };
  assert.equal(isTruckAvailableForNewWork(available), true);
  assert.equal(isTruckAvailableForNewWork({ ...available, canTakeNewWork: false }), false);
  assert.equal(isTruckAvailableForNewWork({ ...available, verification: "PENDING" }), false);
  assert.equal(isTruckAvailableForNewWork({ ...available, archivedAt: "2026-12-09" }), false);
  assert.equal(isTruckAvailableForNewWork({ ...available, expiredDocuments: [{ kind: "INSURANCE", expiresAt: "2026-12-08" }] }), false);
  assert.equal(isTruckAvailableForNewWork({ ...available, hasActiveJob: true }), false);
  const switchedOff = { ...available, operational: "OUT_OF_SERVICE" };
  assert.equal(isTruckEligibleForNewWork(switchedOff), true);
  assert.equal(isTruckAvailableForNewWork(switchedOff), false);
});
