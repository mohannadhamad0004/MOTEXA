import test from "node:test";
import assert from "node:assert/strict";
import { barPath, tabPosition } from "../src/components/garage/tabGeometry.ts";

test("the indicator follows the visible tab in either language, including after resize", () => {
  for (const count of [3, 4, 5, 6]) {
    for (let i = 0; i < count; i++) {
      for (const rtl of [false, true]) {
        for (const width of [288, 360, 720]) {
          const center = tabPosition(i, count, rtl) * width;
          const slot = rtl ? count - 1 - i : i;
          assert.ok(Math.abs(center - (slot + 0.5) * width / count) < 1e-6);
          const path = barPath(width, count, center);
          assert.ok(path.includes(` ${center} 46`));
          assert.doesNotMatch(path, /NaN|Infinity/);
          assert.ok(path.endsWith("Z"));
        }
      }
    }
  }
});

test("no invalid paths before layout or when there are no tabs", () => {
  assert.equal(barPath(0, 5, 0), "");
  assert.equal(barPath(360, 0, 180), "");
});
