import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { once } from "node:events";
import express from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../src/prisma.js";
import partsOrderRoutes from "../src/routes/parts-orders.routes.js";
import { providerSummary } from "../src/services/provider-portal.js";
import { reconcileRefund } from "../src/services/parts-order-payments.js";
import { cancelPlacedOnSuspension } from "../src/services/parts-orders.js";
import { changeSuspension } from "../src/services/provider-suspension.js";
import { hasPhoto } from "../src/uploads/providerFiles.js";
import { createOrderCustomer, removeOrderCustomer } from "./order-customer-fixture.js";

const TEST_KEY = "sk_test_local-fixture";
const LIVE_KEY = "sk_live_local-fixture";
const totalCalls = { initialize: 0, verify: 0, refund: 0 };
const attempts = new Map<string, { amount: number; currency: string }>();
const verifyChanges = new Map<string, Record<string, unknown>>();
let refundStatus = "processed";
let refundError = false;
let refundExists = false;
let rejectRefund = false;
let refundNetworkError = false;
let refundLookupError = false;
let server: Server;
let base: string;
let customer: string;
let customerId: string;
let owner: string;
let admin: string;
let notificationUsers: string[];
let started: Date;
let product: { id: string; shopId: string; amount: number };
const created: string[] = [];
const jsonData = (data: unknown) => Response.json({ status: true, data });
const realFetch = globalThis.fetch;

before(async () => {
  assert.equal(process.env.NODE_ENV, "test");
  const select = { id: true, sessionVersion: true };
  const [adminUser, p] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "admin.parts@motexa.test" }, select }),
    prisma.partsProduct.findFirstOrThrow({ where: { isHidden: false, stock: { gt: prisma.partsProduct.fields.reservedStock }, price: { gt: 0 }, ...hasPhoto,
      shop: { verificationStatus: "APPROVED", user: { status: "ACTIVE", role: "PARTS_PROVIDER" } } },
      include: { shop: { include: { user: { select } } } } }),
  ]);
  const customerUser = await createOrderCustomer();
  customerId = customerUser.id;
  const sign = (user: typeof customerUser) => jwt.sign({ sessionVersion: user.sessionVersion }, process.env.JWT_SECRET!, { subject: user.id, expiresIn: "20m" });
  customer = sign(customerUser);
  owner = sign(p.shop.user);
  notificationUsers = [customerUser.id, p.shop.user.id];
  admin = sign(adminUser);
  product = { id: p.id, shopId: p.shopId, amount: Math.round(Number(p.price) * 100) };

  const app = express();
  app.use("/api", partsOrderRoutes);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;

  mock.method(globalThis, "fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    if (url.origin !== "https://api.lahza.io") return realFetch(input, init);
    const authorization = new Headers(init?.headers).get("authorization");
    assert.ok(authorization === `Bearer ${TEST_KEY}` || authorization === `Bearer ${LIVE_KEY}`);
    const domain = authorization === `Bearer ${TEST_KEY}` ? "test" : "live";
    if (url.pathname === "/transaction/initialize") {
      totalCalls.initialize++;
      const data = JSON.parse(String(init?.body));
      assert.deepEqual(data.channels, ["card"]);
      assert.equal(typeof data.amount, "string");
      assert.equal(data.currency, "ILS");
      assert.equal(data.callback_url, "https://motexa.test/api/payments/lahza/callback");
      assert.ok(!attempts.has(data.reference), "a hosted reference must be initialized once");
      attempts.set(data.reference, { amount: Number(data.amount), currency: data.currency });
      return jsonData({ reference: data.reference, authorization_url: `https://checkout.lahza.io/${data.reference}` });
    }
    const verifyPrefix = "/transaction/verify/";
    if (url.pathname.startsWith(verifyPrefix)) {
      totalCalls.verify++;
      const reference = url.pathname.slice(verifyPrefix.length);
      const stored = attempts.get(reference);
      if (!stored) return Response.json({ status: false }, { status: 404 });
      return jsonData({ id: 13, ...stored, reference, domain, status: "pending", authorization: { authorization_code: "private-authorization" }, ...verifyChanges.get(reference) });
    }
    if (url.pathname === "/refund") {
      const entries = [...verifyChanges].reverse();
      const [reference, change] = entries.find(([, result]) => result.status === "success")!;
      const charged = { ...attempts.get(reference)!, ...change };
      if (init?.method === "GET") {
        assert.equal(url.searchParams.get("reference"), charged.reference ?? reference);
        if (refundLookupError) return Response.json({ status: false }, { status: 502 });
        return jsonData(refundExists ? [{ transaction: "13", amount: String(charged.amount), currency: charged.currency, domain, status: refundStatus }] : []);
      }
      totalCalls.refund++;
      assert.deepEqual(JSON.parse(String(init?.body)), {
        transaction: charged.reference && charged.reference !== reference ? "13" : reference,
        currency: charged.currency,
      });
      if (rejectRefund) return Response.json({ status: false, message: `Currency rejected for ${TEST_KEY}` }, { status: 400 });
      if (refundNetworkError) throw new TypeError("fetch failed");
      refundExists = true;
      if (refundError) return Response.json({ status: false }, { status: 502 });
      return jsonData({ transaction: { id: 13, reference: charged.reference ?? reference }, domain, amount: charged.amount, currency: charged.currency, status: refundStatus });
    }
    throw new Error(`Unexpected fixture call ${url.pathname}`);
  });
});

beforeEach(() => {
  started = new Date();
  process.env.LAHZA_SECRET_KEY = TEST_KEY;
  process.env.LAHZA_CURRENCY = "";
  process.env.LAHZA_CALLBACK_URL = "";
  attempts.clear();
  verifyChanges.clear();
  refundStatus = "processed";
  refundError = false;
  refundExists = false;
  rejectRefund = false;
  refundNetworkError = false;
  refundLookupError = false;
  Object.assign(totalCalls, { initialize: 0, verify: 0, refund: 0 });
});

afterEach(async () => {
  // This suite uses the isolated database created by the runner. Preserve the audit history there.
  if (created.length) {
    await prisma.$transaction(async (tx) => {
      const notices = await tx.notification.findMany({ where: { userId: { in: notificationUsers }, createdAt: { gte: started } }, select: { id: true } });
      const noticeIds = notices.map(n => n.id);
      await tx.notification.deleteMany({ where: { id: { in: noticeIds } } });
      await tx.partsOrder.deleteMany({ where: { id: { in: created } } });
      await tx.auditLog.createMany({ data: [...created, ...noticeIds].map(targetId => ({
        actorId: null, action: "TEST_DATA_REMOVED", targetId, details: { by: "Codex" },
      })) });
    });
    created.length = 0;
  }
});

after(async () => {
  mock.restoreAll();
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (customerId) await removeOrderCustomer(customerId);
  await prisma.$disconnect();
});

function request(path: string, token?: string, method = "GET", body?: unknown) {
  return realFetch(`${base}${path}`, { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
}

const orderBody = () => ({ shopId: product.shopId, items: [{ productId: product.id, quantity: 1 }], fulfilment: "PICKUP", payment: "ONLINE_CARD" });
const orderPath = (id: string) => `/parts-orders/${id}/pay`;
const orderDetail = (id: string) => `/catalog/orders/${id}`;
const audit = (id: string, action: string) => prisma.auditLog.count({ where: { targetId: id, action } });
const payment = (id: string) => prisma.partsOrderPayment.findUniqueOrThrow({ where: { orderId: id } });

async function place(extra?: object) {
  const r = await request("/catalog/orders", customer, "POST", { ...orderBody(), ...extra });
  assert.equal(r.status, 201, await r.clone().text());
  const { order } = await r.json();
  created.push(order.id);
  return order;
}

async function open(id: string) {
  const r = await request(orderPath(id), customer, "POST");
  assert.equal(r.status, 200, await r.clone().text());
  return r.json();
}

function webhook(reference: string, signature?: string) {
  const body = `{ "event": "charge.success", "data": { "reference": "${reference}" } }\n`;
  const signed = createHmac("sha256", process.env.LAHZA_SECRET_KEY!).update(body).digest("hex");
  return realFetch(`${base}/payments/lahza/webhook`, { method: "POST", headers: { "content-type": "application/json", "x-lahza-signature": signature ?? signed }, body });
}

test("missing key hides card payment and fails online placement, while cash still places normally", async () => {
  process.env.LAHZA_SECRET_KEY = "";
  assert.deepEqual(await (await request("/parts-orders/payment-options", customer)).json(), { onlineCard: false });
  assert.equal((await request("/catalog/orders", customer, "POST", orderBody())).status, 503);
  const cash = await place({ payment: undefined });
  assert.equal(cash.payment, "PAY_AT_SHOP");
  assert.equal(cash.paymentStatus, "NOT_REQUIRED");
  assert.equal((await request(`/parts/me/orders/${cash.id}`, owner)).status, 200);
});

test("rejects client amounts and references, and initializes concurrent retries with the server amount once", async () => {
  assert.equal((await request("/catalog/orders", customer, "POST", { ...orderBody(), total: 0.01 })).status, 400);
  assert.equal((await request("/catalog/orders", customer, "POST", { ...orderBody(), items: [{ productId: product.id, quantity: 1, unitPrice: 0.01 }] })).status, 400);
  const o = await place();
  assert.equal((await request(orderPath(o.id), customer, "POST", { amount: 1 })).status, 400);
  assert.equal((await request(`${orderPath(o.id)}/confirm`, customer, "POST", { reference: "other" })).status, 400);
  const [a, b] = await Promise.all([open(o.id), open(o.id)]);
  assert.deepEqual(a, b);
  assert.equal(totalCalls.initialize, 1);
  assert.equal(attempts.get(a.reference)?.amount, product.amount);
  assert.equal(a.closeUrl, "https://api.lahza.io/close");
});

test("pending order is hidden throughout the shop portal, and signed webhook plus double confirmation deliver value once", async () => {
  const ownerId = jwt.decode(owner, { json: true })!.sub as string;
  const before = await prisma.notification.count({ where: { userId: ownerId } });
  const o = await place();
  assert.equal(o.paymentStatus, "PENDING");
  const shopPath = `/parts/me/orders/${o.id}`;
  assert.equal((await request(shopPath, owner)).status, 404);
  assert.equal((await request(`${shopPath}/messages`, owner)).status, 404);
  assert.equal((await request(`${shopPath}/status`, owner, "POST", { to: "ACCEPTED" })).status, 404);
  assert.equal((await request(`${orderDetail(o.id)}/messages`, customer, "POST", { body: "Pending" })).status, 409);
  const list = await (await request("/parts/me/orders", owner)).json();
  assert.ok(!list.orders.some((row: { id: string }) => row.id === o.id));
  assert.ok(!(await providerSummary(ownerId, "parts")).recent.some((row) => row.id === o.id));
  assert.equal(await prisma.notification.count({ where: { userId: ownerId } }), before);
  const { reference } = await open(o.id);
  verifyChanges.set(reference, { status: "success" });
  assert.equal((await webhook(reference, "0".repeat(64))).status, 401);
  assert.equal(totalCalls.verify, 0);
  const responses = await Promise.all([request(`${orderPath(o.id)}/confirm`, customer, "POST"), request(`${orderPath(o.id)}/confirm`, customer, "POST"), webhook(reference)]);
  assert.ok(responses.every((r) => r.status === 200));
  assert.equal(await audit(o.id, "PARTS_PAYMENT_PAID"), 1);
  assert.equal(await prisma.partsOrderMessage.count({ where: { orderId: o.id } }), 1);
  assert.equal(await prisma.notification.count({ where: { userId: ownerId } }), before + 1);
  const paid = await (await request(shopPath, owner)).json();
  assert.equal(paid.order.paymentStatus, "PAID");
  assert.ok(!JSON.stringify(paid).includes(reference));
  assert.equal((await payment(o.id)).status, "PAID");
});

for (const [field, change] of Object.entries({ amount: { amount: 1 }, currency: { currency: "USD" }, reference: { reference: "unexpected-ref" }, mode: { domain: "live" } })) {
  test(`a successful verification with a mismatched ${field} is audited and refunded without showing the order`, async () => {
    const o = await place();
    const { reference } = await open(o.id);
    verifyChanges.set(reference, { status: "success", ...change });
    const response = await request(`${orderPath(o.id)}/confirm`, customer, "POST");
    const { order } = await response.json();
    assert.equal(order.paymentStatus, "REFUNDED");
    assert.equal(response.status, 200);
    assert.equal(await audit(o.id, "PARTS_PAYMENT_VERIFY_MISMATCH"), 1);
    assert.equal(await audit(o.id, "PARTS_PAYMENT_PAID"), 0);
    assert.equal(totalCalls.refund, 1);
    assert.equal((await request(`/parts/me/orders/${o.id}`, owner)).status, 404);
  });
}

test("a configured live key accepts a matching live verification", async () => {
  process.env.LAHZA_SECRET_KEY = LIVE_KEY;
  const o = await place();
  const { reference } = await open(o.id);
  verifyChanges.set(reference, { status: "success", amount: String(product.amount) });
  const { order } = await (await request(`${orderPath(o.id)}/confirm`, customer, "POST")).json();
  assert.equal(order.paymentStatus, "PAID");
});

for (const [key, expected] of [[TEST_KEY, "PAID"], [LIVE_KEY, "REFUNDED"]] as const) {
  test(`Verify without a domain and with a string amount under ${key === TEST_KEY ? "test" : "live"} credentials`, async () => {
    process.env.LAHZA_SECRET_KEY = key;
    const order = await place();
    const { reference } = await open(order.id);
    verifyChanges.set(reference, { status: "success", amount: String(product.amount), domain: undefined });
    const response = await request(`${orderPath(order.id)}/confirm`, customer, "POST");
    assert.equal((await response.json()).order.paymentStatus, expected);
  });
}

test("delivery charges the saved fee including zero and keeps agreement pricing cash-only", async () => {
  const where = { id: product.shopId };
  const original = await prisma.partsShopProfile.findUniqueOrThrow({ where, select: { deliveryEnabled: true, deliveryFee: true } });
  const delivery = { fulfilment: "DELIVERY", deliveryLat: 32.22, deliveryLng: 35.26 };
  try {
    for (const fee of [0, 3.25]) {
      await prisma.partsShopProfile.update({ where, data: { deliveryEnabled: true, deliveryFee: fee } });
      const order = await place(delivery);
      const { reference } = await open(order.id);
      assert.equal(attempts.get(reference)?.amount, product.amount + Math.round(fee * 100));
    }
    await prisma.partsShopProfile.update({ where, data: { deliveryFee: null } });
    assert.equal((await request("/catalog/orders", customer, "POST", { ...orderBody(), ...delivery })).status, 400);
    assert.equal((await place({ ...delivery, payment: "CASH_ON_DELIVERY" })).paymentStatus, "NOT_REQUIRED");
  } finally {
    await prisma.partsShopProfile.update({ where, data: original });
  }
});

test("a pending mismatch is audited without a refund and can later verify correctly", async () => {
  const order = await place();
  const { reference } = await open(order.id);
  verifyChanges.set(reference, { status: "pending", currency: "USD" });
  const response = await request(`${orderPath(order.id)}/confirm`, customer, "POST");
  assert.equal((await response.json()).order.paymentStatus, "PENDING");
  await request(`${orderPath(order.id)}/confirm`, customer, "POST");
  assert.equal(await audit(order.id, "PARTS_PAYMENT_VERIFY_MISMATCH"), 1);
  assert.equal(totalCalls.refund, 0);
  assert.equal((await request(`/parts/me/orders/${order.id}`, owner)).status, 404);
  verifyChanges.set(reference, { status: "success" });
  assert.equal((await webhook(reference)).status, 200);
  assert.equal((await payment(order.id)).status, "PAID");
});

for (const lostResponse of [false, true]) test(`refund reconciles when Verify omitted its ID (lost refund response: ${lostResponse})`, async () => {
  const order = await place();
  const { reference } = await open(order.id);
  refundStatus = "pending";
  refundError = lostResponse;
  verifyChanges.set(reference, { status: "success", id: null, amount: product.amount + 1 });
  await webhook(reference);
  assert.equal((await payment(order.id)).status, "REFUND_PENDING");
  assert.equal((await payment(order.id)).providerTxnId, lostResponse ? null : "13");
  refundStatus = "processed";
  await reconcileRefund(order.id);
  assert.equal((await payment(order.id)).status, "REFUNDED");
  assert.equal(totalCalls.refund, 1);
});

test("read expires unpaid orders and a later signed charge is refunded", async () => {
  const o = await place();
  const { reference } = await open(o.id);
  await prisma.partsOrder.update({ where: { id: o.id }, data: { createdAt: new Date(Date.now() - 31 * 60_000) } });
  verifyChanges.set(reference, { status: "success" });
  const [detail, lateCharge] = await Promise.all([request(orderDetail(o.id), customer), webhook(reference)]);
  assert.equal(lateCharge.status, 200);
  const { order } = await detail.json();
  assert.equal(order.status, "CANCELLED");
  assert.ok(["FAILED", "REFUND_PENDING", "REFUNDED"].includes(order.paymentStatus));
  assert.equal(order.cancelReason, "Payment not completed");
  assert.equal(await audit(o.id, "PARTS_PAYMENT_EXPIRED"), 1);
  assert.equal((await request(orderPath(o.id), customer, "POST")).status, 409);
  assert.equal((await webhook(reference)).status, 200);
  assert.equal((await payment(o.id)).status, "REFUNDED");
  assert.equal(totalCalls.refund, 1);
  assert.equal(await audit(o.id, "PARTS_PAYMENT_PAID"), 0);
  assert.equal((await request(`/parts/me/orders/${o.id}`, owner)).status, 404);
});

test("shop rejection refunds a paid order and keeps the order visible as rejected", async () => {
  const o = await place();
  const { reference } = await open(o.id);
  verifyChanges.set(reference, { status: "success" });
  await webhook(reference);
  const response = await request(`/parts/me/orders/${o.id}/status`, owner, "POST", { to: "REJECTED", reason: "Part unavailable" });
  const { order } = await response.json();
  assert.equal(order.status, "REJECTED");
  assert.equal(order.paymentStatus, "REFUNDED");
  assert.equal(totalCalls.refund, 1);
});

test("Parts Admin concurrent cancel submits one refund on an accepted order", async () => {
  const order = await place();
  const checkout = await open(order.id);
  verifyChanges.set(checkout.reference, { status: "success" });
  assert.equal((await webhook(checkout.reference)).status, 200);
  assert.equal((await request(`/parts/me/orders/${order.id}/status`, owner, "POST", { to: "ACCEPTED" })).status, 200);
  const cancel = () => request(`/parts/admin/orders/${order.id}/cancel`, admin, "POST", { reason: "Test admin cancellation" });
  assert.deepEqual((await Promise.all([cancel(), cancel()])).map(r => r.status).sort(), [200, 409]);
  assert.equal(totalCalls.refund, 1);
  assert.equal((await payment(order.id)).status, "REFUNDED");
  assert.equal(await audit(order.id, "PARTS_ORDER_CANCELLED"), 1);
  assert.equal((await prisma.partsOrder.findUniqueOrThrow({ where: { id: order.id } })).stockReserved, false);
});

test("suspension queues a paid refund and retains pending-checkout late charge reconciliation", async () => {
  const fixtureOwner = await prisma.user.create({ data: {
    email: `parts-suspension-${randomUUID()}@example.invalid`, fullName: "Parts Suspension Test",
    passwordHash: "unused", role: "PARTS_PROVIDER", status: "ACTIVE",
  } });
  const fixtureShop = await prisma.partsShopProfile.create({ data: {
    userId: fixtureOwner.id, shopName: "Suspension Test", phone: "0598100002", city: "Nablus", verificationStatus: "APPROVED",
  } });
  const part = await prisma.partsProduct.create({ data: {
    shopId: fixtureShop.id, name: "Suspension Part", brand: "Fixture", partNumber: "S-P", partNumberNormalized: "sp", price: 12, stock: 3,
    files: { create: { purpose: "PRODUCT_IMAGE", ownerUserId: fixtureOwner.id, visibility: "PUBLIC", mimeType: "image/jpeg",
      originalName: "photo.jpg", storageKey: `${randomUUID()}.jpg`, sizeBytes: 4096, sha256: "fixture" } },
  } });
  const input = { shopId: fixtureShop.id, items: [{ productId: part.id, quantity: 1 }] };
  const paid = await place(input);
  const paidCheckout = await open(paid.id);
  verifyChanges.set(paidCheckout.reference, { status: "success" });
  assert.equal((await webhook(paidCheckout.reference)).status, 200);
  const unpaid = await place(input);
  const unpaidCheckout = await open(unpaid.id);
  const adminId = (await prisma.user.findUniqueOrThrow({ where: { email: "admin.parts@motexa.test" }, select: { id: true } })).id;
  await changeSuspension("PARTS_SHOP", fixtureShop.id, adminId, true, "Suspend for test",
    tx => cancelPlacedOnSuspension(tx, fixtureShop.id, adminId));
  try {
    assert.equal((await payment(paid.id)).status, "REFUND_PENDING");
    assert.equal((await payment(unpaid.id)).status, "FAILED");
    await reconcileRefund(paid.id);
    assert.equal((await payment(paid.id)).status, "REFUNDED");
    refundExists = false;
    verifyChanges.set(unpaidCheckout.reference, { status: "success" });
    assert.equal((await webhook(unpaidCheckout.reference)).status, 200);
    assert.equal((await payment(unpaid.id)).status, "REFUNDED");
    assert.equal(totalCalls.refund, 2);
  } finally {
    await changeSuspension("PARTS_SHOP", fixtureShop.id, adminId, false, "Restore after test", async () => {});
    await prisma.$transaction([
      prisma.user.delete({ where: { id: fixtureOwner.id } }),
      prisma.auditLog.createMany({ data: [fixtureOwner.id, fixtureShop.id, part.id].map(targetId =>
        ({ targetId, action: "TEST_DATA_REMOVED", details: { by: "Codex" } })) }),
    ]);
  }
});

test("failure remains in the admin refund list and a processed refund reconciles without a second POST", async () => {
  const o = await place();
  const { reference } = await open(o.id);
  verifyChanges.set(reference, { status: "success" });
  await webhook(reference);
  refundError = true;
  refundStatus = "pending";
  const { order } = await (await request(`${orderDetail(o.id)}/cancel`, customer, "POST")).json();
  assert.equal(order.status, "CANCELLED");
  assert.equal(order.paymentStatus, "REFUND_PENDING");
  const { orders } = await (await request("/parts/admin/orders?paymentStatus=REFUND_PENDING", admin)).json();
  assert.ok(orders.some((row: { id: string }) => row.id === o.id));
  assert.equal(await audit(o.id, "PARTS_PAYMENT_REFUND_FAILED"), 1);
  refundStatus = "processed";
  await reconcileRefund(o.id);
  assert.equal((await payment(o.id)).status, "REFUNDED");
  assert.equal(totalCalls.refund, 1);
});

test("switch to cash keeps a late charge attached for refund while the cash order can proceed", async () => {
  const o = await place();
  const { reference } = await open(o.id);
  const { order } = await (await request(`${orderPath(o.id)}/cash`, customer, "POST")).json();
  assert.equal(order.payment, "PAY_AT_SHOP");
  assert.equal(order.paymentStatus, "NOT_REQUIRED");
  assert.equal((await request(`/parts/me/orders/${o.id}`, owner)).status, 200);
  verifyChanges.set(reference, { status: "success" });
  refundStatus = "pending";
  assert.equal((await webhook(reference)).status, 200);
  const { order: latest } = await (await request(orderDetail(o.id), customer)).json();
  assert.equal(latest.paymentStatus, "NOT_REQUIRED");
  assert.equal(latest.onlineRefundStatus, "REFUND_PENDING");
});

const retryPath = (id: string) => `/parts/admin/orders/${id}/refund/retry`;
const retryAsAdmin = (id: string) => request(retryPath(id), admin, "POST");
const passRetryDelay = (id: string) => prisma.partsOrderPayment.update({ where: { orderId: id },
  data: { refundRequestedAt: new Date(Date.now() - 6 * 60_000), nextCheckAt: new Date() } });

async function rejectPaidOrder() {
  const order = await place();
  const { reference } = await open(order.id);
  verifyChanges.set(reference, { status: "success" });
  await webhook(reference);
  const response = await request(`/parts/me/orders/${order.id}/status`, owner, "POST", { to: "REJECTED", reason: "Part unavailable" });
  assert.equal(response.status, 200);
  return order.id as string;
}

test("an existing refund blocks submission while processing and settles when processed", async () => {
  refundExists = true;
  refundStatus = "processing";
  const id = await rejectPaidOrder();
  assert.equal((await payment(id)).status, "REFUND_PENDING");
  assert.equal((await retryAsAdmin(id)).status, 200);
  assert.equal(totalCalls.refund, 0);
  refundExists = false;
  assert.equal((await retryAsAdmin(id)).status, 200);
  assert.equal(totalCalls.refund, 0);
  refundExists = true;
  refundStatus = "processed";
  assert.equal((await (await retryAsAdmin(id)).json()).order.paymentStatus, "REFUNDED");
  assert.equal(totalCalls.refund, 0);
});

test("Parts Admin can retry a confirmed rejection once across concurrent requests", async () => {
  rejectRefund = true;
  const id = await rejectPaidOrder();
  assert.equal((await payment(id)).refundSubmission, "REJECTED");
  assert.equal((await payment(id)).refundLastError, "Currency rejected for [redacted]");
  assert.equal((await request(retryPath(id), customer, "POST")).status, 403);
  assert.equal((await request(retryPath(id), owner, "POST")).status, 403);
  assert.equal((await (await request(orderDetail(id), customer)).json()).order.refund, undefined);
  await passRetryDelay(id);
  rejectRefund = false;
  const responses = await Promise.all([retryAsAdmin(id), retryAsAdmin(id)]);
  assert.ok(responses.every(r => r.status === 200));
  assert.equal(totalCalls.refund, 2);
  assert.equal((await payment(id)).status, "REFUNDED");
  const adminId = jwt.decode(admin, { json: true })!.sub;
  assert.equal(await prisma.auditLog.count({ where: { targetId: id, actorId: adminId, action: "PARTS_PAYMENT_REFUND_ATTEMPTED" } }), 1);
  const { orders } = await (await request("/parts/admin/orders?paymentStatus=REFUND_PENDING", admin)).json();
  assert.ok(!orders.some((o: { id: string }) => o.id === id));
});

test("automatic retries wait and stop after three confirmed rejections while the admin can act", async () => {
  rejectRefund = true;
  const id = await rejectPaidOrder();
  await reconcileRefund(id);
  assert.equal(totalCalls.refund, 1);
  for (let retry = 1; retry <= 3; retry++) {
    await passRetryDelay(id);
    await Promise.all([reconcileRefund(id), reconcileRefund(id)]);
    assert.equal(totalCalls.refund, retry + 1);
  }
  assert.equal((await payment(id)).nextCheckAt, null);
  const { orders } = await (await request("/parts/admin/orders?paymentStatus=REFUND_PENDING", admin)).json();
  const order = orders.find((o: { id: string }) => o.id === id);
  assert.equal(order.refund.needsAction, true);
  await passRetryDelay(id);
  await reconcileRefund(id);
  assert.equal(totalCalls.refund, 4);
  rejectRefund = false;
  assert.equal((await (await retryAsAdmin(id)).json()).order.paymentStatus, "REFUNDED");
  assert.equal(totalCalls.refund, 5);
});

test("an unavailable lookup blocks submission and an unknown network result cannot be retried blindly", async () => {
  refundLookupError = true;
  const id = await rejectPaidOrder();
  assert.equal(totalCalls.refund, 0);
  assert.equal((await retryAsAdmin(id)).status, 502);
  refundLookupError = false;
  refundNetworkError = true;
  await retryAsAdmin(id);
  assert.equal((await payment(id)).refundSubmission, "UNKNOWN");
  refundNetworkError = false;
  await passRetryDelay(id);
  await retryAsAdmin(id);
  await reconcileRefund(id);
  assert.equal(totalCalls.refund, 1);
  refundExists = true;
  assert.equal((await (await retryAsAdmin(id)).json()).order.paymentStatus, "REFUNDED");
  assert.equal(totalCalls.refund, 1);
});
