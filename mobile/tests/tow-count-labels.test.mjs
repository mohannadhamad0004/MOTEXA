import assert from "node:assert/strict";
import test from "node:test";
import { freeDriverCountLabel, towFleetCountLabel } from "../src/features/tow/countLabels.ts";

test("tow availability uses the singular, dual and plural count labels", () => {
  assert.deepEqual([0, 1, 2, 11].map((count) => freeDriverCountLabel(count, false)), [
    "0 free drivers", "1 free driver", "2 free drivers", "11 free drivers",
  ]);
  assert.deepEqual([0, 1, 2, 3, 11].map((count) => freeDriverCountLabel(count, true)), [
    "لا يوجد سائق متاح", "سائق واحد متاح", "سائقان متاحان", "3 سائقين متاحين", "11 سائقًا متاحًا",
  ]);
  assert.equal(towFleetCountLabel(1, 2, false), "1 driver · 2 trucks");
  assert.equal(towFleetCountLabel(0, 1, false), "0 drivers · 1 truck");
  assert.equal(towFleetCountLabel(1, 2, true), "السائقون (1) · الشاحنات (2)");
});
