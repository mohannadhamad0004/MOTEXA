import { test } from "node:test";
import assert from "node:assert/strict";
import { garageCandidates, rankGarage } from "../src/services/garage-recommendations.js";

const one = { id: "my-first-id", make: "Toyota", model: "Corolla", year: 2016, generationId: null, isActive: true };
const two = { id: "my-second-id", make: "BMW", model: "3 Series", year: 1995, generationId: "e36", isActive: false };
const fit = (car: typeof one | typeof two) => ({
  make: car.make, model: car.model, yearFrom: car.year - 2, yearTo: car.year,
  trim: null, generationId: car.generationId,
});
const wheels = { id: "w", category: "WHEELS", fitments: [], isUniversal: true };
const bumper = { id: "b", category: "BUMPERS_BODY_KITS", fitments: [fit(two)], isUniversal: false };
const service = { id: "a", category: "OIL_FILTERS", fitments: [fit(one)], isUniversal: false };
const unavailable: typeof fetch = async () => { throw Error("offline"); };

test("a garage with no cars gets no picks, even for universal parts", async () => {
  assert.deepEqual((await rankGarage([], [wheels, bumper], unavailable)).picks, []);
});

test("switching the active car leaves matches intact, including the inactive car", async () => {
  const products = [wheels, bumper, service];
  const result = await rankGarage([one, two], products, unavailable);
  const switched = await rankGarage([{ ...one, isActive: false }, { ...two, isActive: true }], products, unavailable);
  assert.deepEqual(result, switched);
  assert.equal(result.source, "catalog");
  assert.deepEqual(result.picks.map(p => p.carIds), [[two.id], [one.id], []]);
});

test("products are unique across cars, generation mismatches and unknown fits are excluded", () => {
  const both = { ...service, fitments: [fit(one), fit(two), fit(two)] };
  assert.deepEqual(garageCandidates([one, two], [both])[0].carIds, [one.id, two.id]);
  assert.deepEqual(garageCandidates([two], [
    { ...bumper, fitments: [] }, { ...bumper, fitments: [{ ...fit(two), yearTo: 1994 }] },
    { ...bumper, fitments: [{ ...fit(two), generationId: "other" }] }, service,
  ]), []);
  assert.equal(garageCandidates([{ ...two, generationId: null }], [bumper])[0].checkVariant, true);
  assert.equal(garageCandidates([one], [{ ...service, fitments: [{ ...fit(one), trim: "Sport" }] }])[0].checkVariant, true);
});

test("a second vehicle is represented even with a long list for the first", async () => {
  const many = Array.from({ length: 22 }, (_, i) => ({ ...service, id: String(i) }));
  const result = await rankGarage([one, two], [...many, bumper], unavailable);
  assert.equal(result.picks.length, 10);
  assert.ok(result.picks.slice(0, 2).some(p => p.id === bumper.id));
});

test("a single option or a forced order does not trigger inference", async () => {
  let called = false;
  await rankGarage([two], [bumper], async () => { called = true; throw Error(); });
  const result = await rankGarage([two], [wheels, bumper], async () => { called = true; throw Error(); });
  assert.deepEqual(result.picks.map(p => p.id), ["b", "w"]);
  assert.equal(result.source, "catalog");
  assert.equal(called, false);
});

const answer = (order: unknown) => Response.json({ message: { content: JSON.stringify({ order }) } });

test("reject partial, duplicate, invented, and malformed model rankings", async () => {
  for (const order of [[1], [1, 1], [0, 99], ["0", "1"], null]) {
    const result = await rankGarage([one, two], [service, bumper], async () => answer(order));
    assert.equal(result.source, "catalog");
    assert.deepEqual(result.picks.map(p => p.id), ["a", "b"]);
  }
});

test("AI reorders valid choices without receiving active flags, customer IDs or raw seller text", async () => {
  let payload = "";
  const result = await rankGarage([one, two], [service, bumper], async (_, init) => {
    payload = String(init?.body);
    return answer([1, 0]);
  });
  assert.equal(result.source, "local-ai");
  assert.doesNotMatch(payload, /my-first-id|my-second-id|isActive|nickname/);
  assert.deepEqual(result.picks.map(p => p.id), ["b", "a"]);
});
