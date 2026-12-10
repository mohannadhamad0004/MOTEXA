import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { TEST_API_URL } from "./test-api.mjs";
import { createOrderCustomer } from "./order-customer-fixture.js";
import { prisma } from "../src/prisma.js";
import { signAccessToken } from "../src/services/auth-session.service.js";
import { admitLogin } from "../src/services/login-admission.js";
import { startupSecurity } from "../src/services/startup-security.js";
import { freeDriversNear } from "../src/services/tow-cards.js";
import { publicMechanic } from "../src/routes/catalog-mechanics.routes.js";
import { hasPhoto } from "../src/uploads/providerFiles.js";

after(() => prisma.$disconnect());

async function call(path: string, method: string, input: unknown, token?: string, key?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (key) headers.set("Idempotency-Key", key);
  const response = await fetch(TEST_API_URL + path, { method, headers, body: JSON.stringify(input) });
  return { status: response.status, headers: response.headers, body: await response.json() };
}

test("security headers, exact CORS origins and small auth bodies", async () => {
  const origin = "https://app.motexa.test";
  const good = await fetch(TEST_API_URL + "/catalog/orders", {
    method: "OPTIONS",
    headers: { Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "Authorization, Content-Type, Idempotency-Key" },
  });
  assert.equal(good.status, 204);
  assert.equal(good.headers.get("access-control-allow-origin"), origin);
  assert.match(good.headers.get("access-control-allow-headers") ?? "", /Idempotency-Key/i);
  for (const candidate of [undefined, "null", origin + ".example.invalid"]) {
    const response = await fetch(TEST_API_URL + "/health", { headers: candidate ? { Origin: candidate } : undefined });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
    assert.match(response.headers.get("vary") ?? "", /Origin/i);
    assert.equal(response.headers.get("x-powered-by"), null);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.match(response.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  }
  for (const path of ["/auth/login", "/auth/verify-email", "/auth/password-reset/request-otp", "/auth/admin/request-otp"]) {
    assert.equal((await call(path, "POST", { padding: "x".repeat(4097) })).status, 413, path);
  }
});

test("startup rejects missing or malformed auth secrets and wildcard CORS", () => {
  const original = { ...process.env };
  try {
    process.env.JWT_SECRET = "short";
    assert.throws(startupSecurity, /JWT_SECRET/);
    process.env.JWT_SECRET = randomUUID();
    process.env.OTP_HASH_SECRET = "invalid";
    assert.throws(startupSecurity, /OTP_HASH_SECRET/);
    process.env.OTP_HASH_SECRET = randomUUID().replaceAll("-", "").repeat(2);
    process.env.CORS_ALLOWED_ORIGINS = "*";
    assert.throws(startupSecurity, /CORS_ALLOWED_ORIGINS/);
    process.env.CORS_ALLOWED_ORIGINS = "https://app.motexa.test,http://localhost:8081";
    assert.deepEqual([...startupSecurity().corsOrigins], ["https://app.motexa.test", "http://localhost:8081"]);
  } finally {
    for (const name of ["JWT_SECRET", "OTP_HASH_SECRET", "CORS_ALLOWED_ORIGINS"]) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  }
});

test("parallel password checks reserve at most five slots for one email", async () => {
  const email = `admission-${randomUUID()}@example.invalid`;
  const client = `admission-${randomUUID()}`;
  const keys = [`login-email:${email}`, `login-ip:${client}`];
  try {
    const attempts = await Promise.all(Array.from({ length: 10 }, () => admitLogin(email, client)));
    const admitted = attempts.filter(finish => finish !== null);
    assert.equal(admitted.length, 5);
    for (const key of keys) {
      const row = await prisma.rateLimit.findUniqueOrThrow({ where: { key } });
      assert.equal(row.count, 0);
      assert.equal(row.inFlight, 5);
    }
    await Promise.all(admitted.map(finish => finish("failed")));
    assert.equal(await admitLogin(email, client), null);
    for (const key of keys) {
      const row = await prisma.rateLimit.findUniqueOrThrow({ where: { key } });
      assert.equal(row.count, 5);
      assert.equal(row.inFlight, 0);
    }
    const otherEmails = Array.from({ length: 20 }, (_, index) => `${index}-${email}`);
    keys.push(...otherEmails.map(other => `login-email:${other}`));
    const ipAttempts = await Promise.all(otherEmails.map(other => admitLogin(other, client)));
    const ipAdmitted = ipAttempts.filter(finish => finish !== null);
    assert.equal(ipAdmitted.length, 15, "five prior failures leave fifteen in-flight slots across emails");
    await Promise.all(ipAdmitted.map(finish => finish("verified")));
    const ip = await prisma.rateLimit.findUniqueOrThrow({ where: { key: keys[1] } });
    assert.equal(ip.count, 5);
    assert.equal(ip.inFlight, 0);
  } finally {
    await prisma.$transaction(async tx => {
      const rows = await tx.rateLimit.findMany({ where: { key: { in: keys } } });
      if (!rows.length) return;
      await tx.rateLimit.deleteMany({ where: { key: { in: rows.map(row => row.key) } } });
      await tx.auditLog.createMany({ data: rows.map(row => ({
        action: "TEST_DATA_REMOVED", targetId: row.key, details: { by: "Codex", model: "RateLimit" },
      })) });
    });
  }
});

test("new and compatibility suspension and admin cancel routes enforce actor limits", async () => {
  const admin = await prisma.user.create({ data: {
    email: `limit-admin-${randomUUID()}@example.invalid`, fullName: "Rate Limit Test Admin",
    role: "SUPER_ADMIN", status: "ACTIVE", passwordHash: "unused",
  } });
  const moderation = `http-moderation:${admin.id}`;
  const cancel = `http-cancel:${admin.id}`;
  try {
    await prisma.rateLimit.createMany({ data: [
      { key: moderation, windowStart: new Date(), count: 20 },
      { key: cancel, windowStart: new Date(), count: 30 },
    ] });
    const token = signAccessToken(admin);
    for (const path of ["/admin/tow/companies/fixture/suspension", "/admin/tow/companies/fixture/decision",
      "/admin/parts/shops/fixture/suspension", "/admin/parts/shops/fixture/decision"]) {
      const result = await call(path, "PATCH", {}, token);
      assert.equal(result.status, 429, path);
      assert.equal(result.headers.get("retry-after"), "60");
    }
    for (const path of ["/parts/admin/orders/fixture/cancel", "/admin/tow/jobs/fixture/cancel"]) {
      assert.equal((await call(path, "POST", {}, token)).status, 429, path);
    }
  } finally {
    await prisma.$transaction(async tx => {
      const rows = await tx.rateLimit.findMany({ where: { key: { in: [moderation, cancel] } } });
      await tx.rateLimit.deleteMany({ where: { key: { in: rows.map(row => row.key) } } });
      await tx.user.delete({ where: { id: admin.id } });
      await tx.auditLog.createMany({ data: [admin.id, ...rows.map(row => row.key)].map(targetId => ({
        action: "TEST_DATA_REMOVED", targetId, details: { by: "Codex" },
      })) });
    });
  }
});

test("five create routes replay one resource, reject changed payloads, and preserve ownership", async () => {
  const first = await createOrderCustomer();
  const second = await createOrderCustomer();
  const started = new Date();
  const targetUsers = new Set<string>();
  const key = randomUUID();
  const actors = [first.id, second.id];
  try {
    const product = await prisma.partsProduct.findFirstOrThrow({
      where: { isHidden: false, ownerPausedAt: null, shop: { verificationStatus: "APPROVED", suspendedAt: null }, ...hasPhoto, stock: { gt: 0 } },
      include: { shop: { select: { userId: true } } },
    });
    targetUsers.add(product.shop.userId);
    const driver = (await freeDriversNear(null))[0];
    assert.ok(driver, "seed snapshot has a free tow driver");
    const company = await prisma.towCompanyProfile.findUniqueOrThrow({ where: { id: driver._companyId }, select: { userId: true } });
    const driverUser = await prisma.towDriver.findUniqueOrThrow({ where: { id: driver.id }, select: { userId: true } });
    targetUsers.add(company.userId);
    targetUsers.add(driverUser.userId);
    const mechanic = await prisma.user.findFirstOrThrow({ where: publicMechanic, select: { id: true } });
    targetUsers.add(mechanic.id);
    const gen = await prisma.vehicleGeneration.findFirstOrThrow({
      where: { isActive: true, vehicle: { isActive: true, brand: { isActive: true } } },
      include: { vehicle: { select: { make: true, model: true } } },
    });
    const order = { shopId: product.shopId, items: [{ productId: product.id, quantity: 1 }], fulfilment: "PICKUP" };
    const cases = [
      { path: "/catalog/orders", field: "order", input: order, change: { items: [{ productId: product.id, quantity: 2 }] } },
      { path: "/requests/tow", field: "request", input: { mode: "DRIVER", driverId: driver.id, pickupAddress: "Test street", dropoffAddress: "Test workshop",
        contactPhone: "0599000000", vehicleMake: "Toyota", vehicleModel: "Corolla", problemType: "WONT_START" }, change: { notes: "Changed" } },
      { path: "/requests/mechanic", field: "request", input: { mechanicId: mechanic.id, serviceMode: "WORKSHOP", carMake: "Toyota", carModel: "Corolla",
        problemDescription: "Test noise when starting the car", locationText: "Test workshop" }, change: { preferredTime: "Tomorrow" } },
      { path: "/requests/part-inquiries", field: "inquiry", input: { productId: product.id, quantity: 1, question: "Is this part available?" }, change: { quantity: 2 } },
      { path: "/catalog/garage", field: "car", input: { ...gen.vehicle, year: gen.yearFrom, generationId: gen.id }, change: { nickname: "Changed" } },
    ];
    const token = signAccessToken({ ...first, role: "CUSTOMER" });
    for (const { path, field, input, change } of cases) {
      const send = () => call(path, "POST", input, token, key);
      const [a, b] = await Promise.all([send(), send()]);
      assert.equal(a.status, 201, `${path} ${JSON.stringify(a.body)}`);
      assert.equal(b.status, 201, path);
      const id = a.body[field].id;
      assert.equal(b.body[field].id, id, path);
      const changed = await call(path, "POST", { ...input, ...change }, token, key);
      assert.equal(changed.status, 409, path);
      assert.equal(changed.body.errorCode, "IDEMPOTENCY_CONFLICT", path);
      assert.equal(await prisma.auditLog.count({ where: { actorId: first.id, targetId: id } }), 1, path);
    }
    assert.equal(await prisma.createReceipt.count({ where: { actorId: first.id } }), 5);
    assert.equal(await prisma.partsOrder.count({ where: { customerId: first.id } }), 1);
    assert.equal(await prisma.towRequest.count({ where: { customerId: first.id } }), 1);
    assert.equal(await prisma.mechanicRequest.count({ where: { customerId: first.id } }), 1);
    assert.equal(await prisma.partInquiry.count({ where: { customerId: first.id } }), 1);
    assert.equal(await prisma.customerGarageCar.count({ where: { userId: first.id } }), 1);

    const otherToken = signAccessToken({ ...second, role: "CUSTOMER" });
    assert.equal((await call("/catalog/orders", "POST", { ...order, shopId: randomUUID() }, otherToken, key)).status, 404);
    assert.equal(await prisma.createReceipt.count({ where: { actorId: second.id } }), 0, "failed writes leave no receipt");
    assert.equal((await call("/catalog/orders", "POST", order, otherToken, key)).status, 201);
    const invalid = await call("/catalog/orders", "POST", order, otherToken, "bad key");
    assert.equal(invalid.status, 400);
    assert.equal(await prisma.partsOrder.count({ where: { customerId: second.id } }), 1);
  } finally {
    await prisma.$transaction(async tx => {
      const customerId = { in: actors };
      const orders = await tx.partsOrder.findMany({ where: { customerId }, include: { items: true, messages: true } });
      const inquiries = await tx.partInquiry.findMany({ where: { customerId }, include: { messages: true } });
      const tows = await tx.towRequest.findMany({ where: { customerId } });
      const mechanics = await tx.mechanicRequest.findMany({ where: { customerId } });
      const cars = await tx.customerGarageCar.findMany({ where: { userId: customerId } });
      const receipts = await tx.createReceipt.findMany({ where: { actorId: customerId } });
      const counters = await tx.rateLimit.findMany({ where: { key: { in: actors.map(id => `http-create:${id}`) } } });
      const notices = await tx.notification.findMany({ where: {
        userId: { in: [...targetUsers] }, createdAt: { gte: started },
        OR: ["New tow request", "New tow job", "New mechanic request", "New order"].map(title => ({ title: { startsWith: title + "||" } })),
      } });
      await tx.notification.deleteMany({ where: { id: { in: notices.map(row => row.id) } } });
      await tx.rateLimit.deleteMany({ where: { key: { in: counters.map(row => row.key) } } });
      await tx.user.deleteMany({ where: { id: customerId } });
      const removed = [
        ...actors, ...orders.flatMap(row => [row.id, ...row.items.map(item => item.id), ...row.messages.map(msg => msg.id)]),
        ...inquiries.flatMap(row => [row.id, ...row.messages.map(msg => msg.id)]),
        ...[...tows, ...mechanics, ...cars, ...notices].map(row => row.id),
        ...receipts.map(row => `${row.actorId}:${row.operation}:${row.key}`), ...counters.map(row => row.key),
      ];
      await tx.auditLog.createMany({ data: removed.map(targetId => ({ action: "TEST_DATA_REMOVED", targetId, details: { by: "Codex" } })) });
    });
  }
});
