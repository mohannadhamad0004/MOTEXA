import assert from "node:assert/strict";
import test from "node:test";
import { towHeadline, towStageLabel } from "../src/features/requests/towPresentation.ts";

test("customer headlines reflect the driver's current stage within an active tow status", () => {
  const english = (en) => en;
  const arabic = (_en, ar) => ar;
  const company = "Al-Noor";

  assert.equal(towHeadline(english, "EN_ROUTE", company, "ON_THE_WAY"), "Al-Noor is on the way");
  assert.equal(towHeadline(english, "EN_ROUTE", company, "ARRIVED"), "Your driver has arrived");
  assert.equal(towHeadline(english, "EN_ROUTE", company, "LOADING"), "Your car is being loaded");
  assert.equal(towHeadline(english, "IN_PROGRESS", company, "TOWING"), "Your car is being towed");
  assert.equal(towHeadline(english, "IN_PROGRESS", company, "DELIVERED"), "Your car has been delivered");
  assert.equal(towHeadline(arabic, "IN_PROGRESS", company, "DELIVERED"), "تم تسليم سيارتك");
  assert.equal(towHeadline(english, "IN_PROGRESS", company), "Al-Noor is working on your car");
  assert.equal(towHeadline(english, "CANCELLED", company, "LOADING"), "Request cancelled");
  assert.equal(towStageLabel(english, "LOADING"), "Loading");
  assert.equal(towStageLabel(arabic, "TOWING"), "جارٍ السحب");
  assert.equal(towStageLabel(english, "CANCELLED"), null);
});
