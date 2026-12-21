import assert from "node:assert/strict";
import test from "node:test";
import { submitDemandEvent } from "../src/features/catalog/demandRetry.ts";

const busy = { status: 429, data: { code: "DEMAND_BUSY" } };
test("busy demand retries once after the server's minimum delay, with jitter", async () => {
  const calls = [];
  await submitDemandEvent(async () => "first", async token => { calls.push(token); return busy; },
    async ms => { assert.ok(ms >= 5000 && ms < 25_000); }, () => 0);
  assert.deepEqual(calls, ["first", "first"]);
});

test("never resubmit on sign-out, session change, new UTC day or stale resume", async () => {
  for (const [next, start, end] of [[null, 0, 5000], ["second", 0, 5000], ["first", 86398000, 86401000], ["first", 0, 36000]]) {
    let calls = 0, now = start;
    await submitDemandEvent(async () => calls ? next : "first", async () => { calls++; return busy; },
      async () => { now = end; }, () => now);
    assert.equal(calls, 1);
  }
});

test("ordinary errors, rate limits and accepted events never trigger a retry", async () => {
  for (const status of [200, 400, 401, 403, 429, 500]) {
    await submitDemandEvent(async () => "first", async () => ({ status, data: { code: "RATE_LIMITED" } }),
      async () => assert.fail("unexpected retry"));
  }
});
