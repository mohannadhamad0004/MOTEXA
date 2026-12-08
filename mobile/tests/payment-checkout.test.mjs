import assert from "node:assert/strict";
import { test } from "node:test";
import { isCheckoutExit } from "../src/features/orders/checkoutRedirect.ts";

const callback = "https://motexa.test/api/payments/lahza/callback";
const close = "https://api.lahza.io/close";

test("checkout exits only on the callback or gateway close path, with optional redirect parameters", () => {
  assert.equal(isCheckoutExit(`${callback}?reference=order-1`, callback, close), true);
  assert.equal(isCheckoutExit(`${close}?done=1`, callback, close), true);
  assert.equal(isCheckoutExit("https://bank.example/3ds", callback, close), false);
  assert.equal(isCheckoutExit("https://api.lahza.io/close-other", callback, close), false);
  assert.equal(isCheckoutExit("https://api.lahza.io.evil.example/close", callback, close), false);
  assert.equal(isCheckoutExit(`https://bank.example/return?next=${callback}`, callback, close), false);
});
