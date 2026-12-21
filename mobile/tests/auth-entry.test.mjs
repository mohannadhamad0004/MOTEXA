import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { landingFor } from "../src/core/session/landing.ts";
import { holdPassword, heldPassword, dropPassword } from "../src/core/session/pendingSignup.ts";

const source = file => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");

test("unified sign-in retains all application destinations and declines unassigned departments", () => {
  for (const [role, target] of Object.entries({
    CUSTOMER: "/customer", PARTS_PROVIDER: "/provider/parts",
    TOW_PROVIDER: "/provider/tow", TOW_DRIVER: "/driver", SUPER_ADMIN: "/admin/(tabs)",
  })) assert.equal(landingFor(role, []), target);
  for (const permission of ["MANAGE_TOWING", "MANAGE_SPARE_PARTS"]) {
    assert.equal(landingFor("ADMIN", [permission]), "/dept");
  }
  assert.equal(landingFor("ADMIN", []), null);
  assert.equal(landingFor("UNKNOWN", []), null);
});

test("the shared introduction and forms stay independent of partner routes and role selection", () => {
  const intro = source("app/index.tsx");
  const login = source("app/auth/login.tsx");
  const signup = source("app/auth/signup.tsx");
  const reset = source("components/PasswordRecoveryScreen.tsx");
  for (const screen of [intro, login, signup, reset]) {
    assert.doesNotMatch(screen, /choose-role|selectedRole|MechanicUI|mechanic-api|MechanicRegistration/);
    assert.match(screen, /<AuthHeader/);
  }
  assert.match(intro, /router\.replace\(["']\/auth\/login["']\)/);
  assert.match(login, /landingFor\(user\.role, permissions\)/);
  assert.match(login, /saveSession\(token, data\.refreshToken\)/);
  for (const route of ["auth/signup", "auth/forgot-password", "work-with-motexa"]) {
    assert.ok(login.includes("/" + route));
  }
  assert.ok(signup.includes("/auth/register"));
  for (const screen of [login, signup]) {
    assert.ok(screen.includes("/auth/verify-email"));
    assert.match(screen, /holdPassword\(/);
    assert.doesNotMatch(screen, /params:\s*\{[^}]*password/i);
  }
  for (const stage of ["request-otp", "verify-otp", "reset"]) {
    assert.ok(reset.includes('post("' + stage + '"'));
  }
});

test("email verification only resumes the matching account and clears in-memory state", () => {
  const email = "first@example.test";
  try {
    holdPassword(email, "memory-only");
    assert.equal(heldPassword(email), "memory-only");
    assert.equal(heldPassword("other@example.test"), "");
  } finally {
    dropPassword();
  }
  assert.equal(heldPassword(email), "");
});
