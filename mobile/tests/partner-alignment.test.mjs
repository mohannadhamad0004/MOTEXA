import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getApiOrigin } from "../src/components/api-origin.ts";

test("shared origin works with both API conventions and web same-origin hosting", () => {
  const previous = process.env.EXPO_PUBLIC_API_URL;
  const original = globalThis.window;
  try {
    delete process.env.EXPO_PUBLIC_API_URL;
    assert.equal(getApiOrigin(), undefined);
    globalThis.window = { location: { protocol: "https:", origin: "https://app.example" } };
    assert.equal(getApiOrigin(), "https://app.example");
    for (const suffix of ["", "/", "/api", "/api///"]) {
      process.env.EXPO_PUBLIC_API_URL = " https://service.example" + suffix + " ";
      assert.equal(getApiOrigin() + "/api/auth/me", "https://service.example/api/auth/me");
    }
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previous;
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});

const source = file => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
test("activation forwards the verified proof only for the current invitation", () => {
  const screen = source("app/auth/admin-activation.tsx");
  assert.match(screen, /InvitationActivation key=\{token\}/);
  assert.match(screen, /setActivationProof\(result\.activationProof\)/);
  assert.match(screen, /post\("activate", \{ token, password, activationProof \}\)/);
  assert.match(screen, /error.status === 403[\s\S]*?setActivationProof\(null\)[\s\S]*?setStep\("verify"\)/);
  assert.doesNotMatch(screen, /SecureStore|AsyncStorage|localStorage/);
});
