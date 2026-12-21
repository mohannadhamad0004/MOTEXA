import assert from "node:assert/strict";
import { test } from "node:test";
import { DemandBusyError, searchIntent, suggestDemandPart, suggestPart } from "../src/services/parts-search-intent.js";

const noNetwork: typeof fetch = async () => { throw new Error("offline"); };
const response = (category: string, phrase: string) =>
  Response.json({ message: { content: JSON.stringify({ category, phrase }) } });

test("bilingual dictionary works offline and preserves brand and position", async () => {
  for (const [q, category, remaining] of [
    ["فحمات بريك", "BRAKE_PADS", ""], ["فلتر زيت Mann", "OIL_FILTERS", "Mann"],
    ["Bosch spark plugs", "SPARK_PLUGS", "Bosch"], ["بواجي", "SPARK_PLUGS", ""],
    ["زيت جير", "TRANSMISSION_FLUID", ""], ["starter motor", "ALTERNATORS_STARTERS", ""],
    ["دينمو", "ALTERNATORS_STARTERS", ""], ["جنوط", "WHEELS", ""], ["ماء رديتر", "COOLANT", ""],
    ["front fog lights", "FOG_LIGHTS", "front"], ["cabin air filter", "CABIN_FILTERS", ""],
  ]) {
    assert.deepEqual(await suggestPart(q, noNetwork), { category, remaining, source: "dictionary" });
  }
});

test("local request is structured and only removes a literal phrase", async () => {
  let url = "";
  let payload;
  const result = await suggestPart("Denso alternator X12", async (endpoint, init) => {
    url = String(endpoint);
    payload = JSON.parse(String(init?.body));
    return response("ALTERNATORS_STARTERS", "alternator");
  });
  assert.equal(url, "http://127.0.0.1:11434/api/chat");
  assert.equal(payload.options.num_gpu, 0);
  assert.equal(payload.think, false);
  assert.deepEqual(result, { category: "ALTERNATORS_STARTERS", remaining: "Denso X12", source: "local-ai" });
});

test("reject generated keywords, stolen brands, numbers, partial words and unknown categories", async () => {
  for (const [cat, phrase] of [["SPARK_PLUGS", "not present"], ["TIRES", "Bosch"], ["TIRES", "X123"],
    ["WHEELS", "rim"], ["UNKNOWN", "trims"], ["__proto__", "trims"]]) {
    assert.equal(await suggestPart("Bosch X123 trims", async () => response(cat, phrase)), null);
  }
});

test("exact codes and oversized input skip inference, offline or bad JSON preserves ordinary search", async () => {
  let requests = 0;
  const bad: typeof fetch = async () => { requests++; return new Response("{"); };
  for (const q of ["1234567", "A-123-B", "RIM-123", "TYRE-١٢", "OEM-BUMPER-12", "x".repeat(101)]) {
    assert.equal(await suggestPart(q, bad), null);
  }
  assert.deepEqual(await suggestPart("RIM-123 RIM", bad), { category: "WHEELS", remaining: "RIM-123", source: "dictionary" });
  assert.equal(requests, 0);
  assert.equal(await suggestPart("clutch", bad), null);
  assert.equal(requests, 1);
  assert.equal(await suggestPart("clutch", noNetwork), null);
});

test("extra vocabulary, rejection clauses and unsupported parts stay offline", async () => {
  const unexpected = async () => { throw new Error("not expected"); };
  for (const [q, category, remaining] of [
    ["alloy rims", "WHEELS", ""], ["front bumper", "BUMPERS_BODY_KITS", "front"],
    ["شمعات الإشعال", "SPARK_PLUGS", ""], ["spark plug wires", "WIRING_FUSES", ""],
    ["لا أريد فلتر زيت بل فلتر هواء", "AIR_FILTERS", ""],
    ["not brake pads, want oil filter", "OIL_FILTERS", ""],
  ]) assert.deepEqual(await suggestPart(q, unexpected), { category, remaining, source: "dictionary" });
  for (const q of ["windshield wipers", "not brake pads", "بدون فلتر زيت", "I do not want brake pads", "لا أريد فلتر زيت"]) {
    assert.deepEqual(await searchIntent(q, unexpected), { suggestion: null });
  }
});

test("overlapping search and demand share one model call, keep the original brand, and cache only valid hits", async () => {
  let calls = 0;
  const classify = async () => { calls++; return response("ALTERNATORS_STARTERS", "alternator"); };
  const q = "Denso alternator";
  const hits = await Promise.all(Array.from({ length: 400 }, (_, i) =>
    i % 2 ? suggestDemandPart(q, classify) : suggestPart(q, classify)));
  for (const hit of hits) assert.deepEqual(hit, { category: "ALTERNATORS_STARTERS", remaining: "Denso", source: "local-ai" });
  assert.deepEqual(await suggestPart(q, classify), hits[0]);
  assert.equal(calls, 1);
  let invalid = 0;
  const malformed = async () => { invalid++; return response("UNKNOWN", ""); };
  await suggestPart(q, malformed);
  await suggestPart(q, malformed);
  assert.equal(invalid, 2);
});

test("unrelated confirmed demand finishes after search, while common searches bypass the queue", async () => {
  let release!: (value: Response) => void;
  let calls = 0;
  const classify = async () => ++calls === 1 ? new Promise<Response>(resolve => { release = resolve; })
    : response("ELECTRICAL", "relay");
  const pending = suggestPart("alternator", classify);
  const first = suggestDemandPart("relay", classify);
  const same = suggestDemandPart("relay", classify);
  assert.equal((await suggestPart("rims", classify))?.category, "WHEELS");
  assert.equal(calls, 1);
  release(response("ALTERNATORS_STARTERS", "alternator"));
  assert.equal((await pending)?.category, "ALTERNATORS_STARTERS");
  assert.equal((await first)?.category, "ELECTRICAL");
  assert.deepEqual(await same, await first);
  assert.equal(calls, 2);
});

test("busy and unavailable results are distinct from an unknown term", async () => {
  let release!: (value: Response) => void;
  const classify = () => new Promise<Response>(resolve => { release = resolve; });
  const pending = suggestPart("relay", classify);
  const queued = Array.from({ length: 4 }, (_, i) => suggestPart("relay type " + i, classify));
  await assert.rejects(suggestDemandPart("new request", classify), DemandBusyError);
  assert.equal((await searchIntent("another", classify)).reason, "busy");
  release(response("ELECTRICAL", "relay"));
  await pending;
  for (const item of queued) {
    release(response("ELECTRICAL", "relay"));
    await item;
  }
  assert.equal((await searchIntent("new request", noNetwork)).reason, "unavailable");
});
