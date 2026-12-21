import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { PartsAI } from "../src/services/parts-ai.js";
import { inventoryPriority } from "../src/services/inventory-insights.js";
import { listingDraft } from "../src/services/listing-assistant.js";
import { rankGarage } from "../src/services/garage-recommendations.js";

test("one shared model budget across features, no duplicate work and no cross-feature cache reuse", async () => {
  const ai = new PartsAI({ concurrency: 1 });
  let active = 0, high = 0, calls = 0;
  const run = async () => {
    high = Math.max(high, ++active);
    await delay(3);
    active--;
    return ++calls;
  };
  const values = await Promise.all((["garage", "listing", "intent", "inventory", "listing"] as const).map(key => ai.run(key, "same", run)));
  assert.deepEqual(values.map(v => v.value), [1, 2, 3, 4, 2]);
  assert.equal(high, 1);
  assert.equal(ai.stats().joined, 1);
  assert.equal((await ai.run("inventory", "same", run)).value, 4);
  assert.equal(ai.stats().cached, 1);
  assert.equal(ai.stats().queued, 0);
});

test("a waiting job expires without starting and the next caller can retry", async () => {
  const ai = new PartsAI({ concurrency: 1, queueMs: 15 });
  let release!: (v: number) => void;
  const first = ai.run("intent", "a", () => new Promise<number>(resolve => { release = resolve; }));
  let calls = 0;
  const next = async () => ++calls;
  assert.equal((await ai.run("inventory", "b", next)).issue, "busy");
  assert.equal(calls, 0);
  release(10);
  await first;
  assert.equal((await ai.run("inventory", "b", next)).value, 1);
});

test("two timeouts pause the model, one successful probe restores service", async () => {
  const ai = new PartsAI({ concurrency: 1, cooldownMs: 40, timeoutMs: 20 });
  const stalled = async (signal: AbortSignal) => { await delay(1000, null, { signal }); return 1; };
  for (let i = 0; i < 2; i++) assert.equal((await ai.run("intent", "a", stalled)).issue, "unavailable");
  assert.equal(ai.stats().timeout, 2);
  assert.equal((await ai.run("listing", "b", async () => 5)).issue, "unavailable");
  await delay(45);
  const recovery = ai.run("garage", "c", async () => 2);
  assert.equal((await ai.run("intent", "other", async () => 2)).issue, "unavailable");
  assert.equal((await recovery).value, 2);
  assert.equal((await ai.run("listing", "b", async () => 5)).value, 5);
  assert.equal(ai.stats().cooling, false);
});

test("uncacheable replies retry, cached index zero expires and metrics never contain input", async () => {
  const ai = new PartsAI({ cacheMs: 10 });
  assert.equal((await ai.run("inventory", "private", async () => null)).issue, "invalid");
  assert.equal((await ai.run("inventory", "private", async () => 0)).value, 0);
  assert.equal((await ai.run("inventory", "private", async () => 1)).value, 0);
  await delay(15);
  assert.equal((await ai.run("inventory", "private", async () => 1)).value, 1);
  assert.doesNotMatch(JSON.stringify(ai.stats()), /private/);
});

test("one inference can serve separate shops and garages without leaking their IDs", async () => {
  let calls = 0;
  const request = async () => {
    calls++;
    return Response.json({ message: { content: JSON.stringify({ index: 1, order: [1, 0] }) } });
  };
  for (const id of ["a", "b"]) {
    const item = { id, name: "part", sold: 9, available: 1, daysLeft: 4, reorder: 4 };
    const priority = await inventoryPriority([item, { ...item, id: id + "2" }], request);
    assert.equal(priority.id, id + "2");
    const car = { id, make: "BMW", model: "3 Series", year: 1995, generationId: null };
    const fit = { ...car, trim: null, yearFrom: 1990, yearTo: 1997 };
    const picks = await rankGarage([car], [1, 2].map(n => ({
      id: id + n, category: "HEADLIGHTS", isUniversal: false, fitments: [fit],
    })), request);
    assert.equal(picks.picks[0].id, id + "2");
    assert.deepEqual(picks.picks[0].carIds, [id]);
  }
  assert.equal(calls, 2);
});

test("draft preview rechecks vehicle facts on cache hits and ignores generated quantities", async () => {
  let calls = 0;
  const infer = async () => {
    calls++;
    return Response.json({ message: { content: JSON.stringify({ name: "oil filter", category: "OIL_FILTERS", stock: 99 }) } });
  };
  const text = "oil filter Toyota Corolla 2016 20 shekels";
  const car = { make: "Toyota", makeAr: "تويوتا", model: "Corolla", modelAr: "كورولا", yearFrom: 2000, yearTo: 2025 };
  const one = await listingDraft(text, [car], infer);
  const two = await listingDraft(text, [], infer);
  assert.equal(one.fields.fitment?.yearFrom, 2016);
  assert.equal(two.fields.fitment, undefined);
  assert.equal(two.fields.price, 20);
  assert.equal(two.fields.stock, undefined);
  assert.equal(calls, 1);
});
