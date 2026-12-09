import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { errorTextFor } from "../src/core/session/errorText.ts";

const src = path => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("suspension and admin cancellation use the existing reason-required confirmation", () => {
  const review = src("features/department/applicationReview.tsx");
  assert.match(review, /reason: \{ label: t\("Reason the owner will see"[^\n]+required: true/);
  assert.match(review, /GET", `\$\{suspensionPath\}\/suspension-impact/);
  const cancel = src("app/dept/orders/[id].tsx");
  assert.match(cancel, /actions=\{o && !finished/);
  assert.match(cancel, /reason: \{ label: t\("Reason"[^\n]+required: true/);
  assert.match(cancel, /adminOrders\.cancel\(o\.id, reason\)/);
});

test("suspended provider home exposes existing work and the driver switch is gated", () => {
  const provider = src("features/providerhub/ProviderHome.tsx");
  assert.match(provider, /action: suspended[\s\S]+Active jobs[\s\S]+exists|action: suspended[^\n]*\n[^\n]*Active jobs/);
  assert.match(provider, /Suspended: \$\{suspensionReason\}/);
  assert.match(src("app/driver/index.tsx"), /const canGoOnline = d\?\.approval === "APPROVED" && !d\.companySuspendedAt/);
});

test("terminal order chat has a finished note and both staff maps disable routing for approximate pins", () => {
  for (const role of ["customer/order", "provider/parts/orders"]) {
    assert.match(src(`app/${role}/chat/[id].tsx`), /finishedNote=\{t\("This order is finished\.", "انتهى هذا الطلب\."\)\}/);
  }
  const thread = src("components/manage/Thread.tsx");
  assert.match(thread, /access\.finished \? finishedNote/);
  assert.match(thread, /if \(busy \|\| readOnlyNote/);
  assert.match(src("features/orders/orderBits.tsx"), /const routing = !approximate && !!delivery && !!from/);
  for (const screen of ["app/dept/orders/[id].tsx", "app/provider/parts/orders/map/[id].tsx"]) {
    assert.match(src(screen), /approximate=\{o\.delivery\?\.approximate\}/);
  }
});

test("suspension and finished chat errors are bilingual", () => {
  assert.equal(errorTextFor("PROVIDER_SUSPENDED", "en", ""), "This provider is suspended.");
  assert.equal(errorTextFor("PROVIDER_SUSPENDED", "ar", ""), "مقدّم الخدمة موقوف.");
  assert.equal(errorTextFor("ORDER_FINISHED", "ar", ""), "انتهى هذا الطلب.");
});

test("company dispatch presents loading and delivery in their timeline order", () => {
  const dispatch = src("app/provider/tow/dispatch/[id].tsx");
  const labels = src("features/requests/requestBits.ts");
  assert.match(dispatch, /DRIVER_PATH[^\n]+"ARRIVED", "LOADING", "IN_PROGRESS", "DELIVERED", "COMPLETED"/);
  assert.match(dispatch, /buildTimeline\(r\.driver \? DRIVER_PATH : COMPANY_PATH, r\.timeline/);
  assert.match(labels, /LOADING: t\("Loading", "تحميل المركبة"\)/);
  assert.match(labels, /DELIVERED: t\("Delivered", "تم التسليم"\)/);
});
