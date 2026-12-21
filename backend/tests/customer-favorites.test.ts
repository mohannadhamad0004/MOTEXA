import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { once } from "node:events";
import { prisma } from "../src/prisma.js";
import { signAccessToken } from "../src/services/auth-session.service.js";
import catalog from "../src/routes/catalog.routes.js";

after(() => prisma.$disconnect());

test("customer favorites are private, idempotent, audited and scoped to public providers", async t => {
  assert.equal(process.env.MOTEXA_TEST_RUN, "1");
  const tag = randomUUID();
  const users = Array.from({ length: 5 }, (_, i) => ({
    id: randomUUID(), email: tag + i + "@motexa.test", passwordHash: "invalid", fullName: "Test Driver",
    role: (["CUSTOMER", "CUSTOMER", "PARTS_PROVIDER", "TOW_PROVIDER", "TOW_DRIVER"] as const)[i],
    status: "ACTIVE" as const, sessionVersion: 0,
  }));
  const app = express();
  app.use("/catalog", catalog);
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    const ids = users.map(u => u.id);
    await prisma.rateLimit.deleteMany({ where: { key: { in: ids.map(id => "customer-favorites:" + id) } } });
    await prisma.$transaction(async tx => {
      const removed = await tx.user.deleteMany({ where: { id: { in: ids } } });
      if (removed.count) await tx.auditLog.create({ data: {
        actorId: null, action: "TEST_DATA_REMOVED", details: { by: "Codex", fixture: "customer-favorites", count: removed.count },
      } });
    });
  });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = "http://127.0.0.1:" + address.port + "/catalog/favorites";
  const call = (i: number, method = "GET", path = "") => fetch(base + path, {
    method, headers: i < 0 ? {} : { Authorization: "Bearer " + signAccessToken(users[i]) },
  });
  await prisma.user.createMany({ data: users });
  const common = { verificationStatus: "APPROVED" as const, city: "Nablus", phone: "0000000000" };
  const shop = await prisma.partsShopProfile.create({ data: { ...common, userId: users[2].id, shopName: "Parts" } });
  const company = await prisma.towCompanyProfile.create({ data: { ...common, userId: users[3].id, companyName: "Towing" } });
  const truck = await prisma.truck.create({ data: {
    companyId: company.id, plateNumber: tag, make: "Test", model: "Tow", truckType: "FLATBED",
    verificationStatus: "APPROVED", operationalStatus: "AVAILABLE",
  } });
  const driver = await prisma.towDriver.create({ data: {
    companyId: company.id, userId: users[4].id, truckId: truck.id, phone: common.phone, approval: "APPROVED",
  } });
  const paths = ["/shop/" + shop.id, "/company/" + company.id, "/driver/" + driver.id, "/truck/" + truck.id];
  const read = async (i: number) => {
    const result = await call(i);
    assert.equal(result.status, 200);
    assert.match(result.headers.get("cache-control") ?? "", /no-store/);
    return (await result.json()).favorites as { kind: string; id: string; name: string }[];
  };
  assert.equal((await call(-1)).status, 401);
  for (const i of [2, 3, 4]) {
    assert.equal((await call(i)).status, 403);
    assert.equal((await call(i, "PUT", paths[0])).status, 403);
  }
  assert.equal((await call(0, "PUT", "/other/" + shop.id)).status, 400);
  assert.equal((await call(0, "PUT", "/company/" + shop.id)).status, 404);
  for (const path of paths) {
    const responses = await Promise.all([call(0, "PUT", path), call(0, "PUT", path)]);
    assert.ok(responses.every(r => r.status === 200));
  }
  const rows = await read(0);
  assert.deepEqual(rows.map(r => r.kind).sort(), ["company", "driver", "shop", "truck"]);
  assert.doesNotMatch(JSON.stringify(rows), /phone|plate|licence|email|lastLat|lastLng|Test Driver|0000000000/);
  assert.equal(await prisma.auditLog.count({ where: { actorId: users[0].id, action: "CUSTOMER_FAVORITE_ADDED" } }), 4);
  assert.deepEqual(await read(1), []);
  await call(1, "DELETE", paths[0]);
  assert.equal((await read(0)).length, 4);
  await prisma.towDriver.update({ where: { id: driver.id }, data: { offline: true } });
  assert.equal((await call(1, "PUT", paths[2])).status, 404);
  await prisma.truck.update({ where: { id: truck.id }, data: { archivedAt: new Date() } });
  assert.equal((await call(1, "PUT", paths[3])).status, 404);
  assert.ok(!(await read(0)).some(r => r.kind === "truck"));
  await prisma.towCompanyProfile.update({ where: { id: company.id }, data: { suspendedAt: new Date() } });
  assert.deepEqual((await read(0)).map(x => x.kind), ["shop"]);
  assert.equal((await call(1, "PUT", paths[1])).status, 404);
  await assert.rejects(prisma.customerFavorite.create({ data: { customerId: users[1].id, shopId: shop.id, companyId: company.id } }));
  for (const path of paths) {
    assert.equal((await call(0, "DELETE", path)).status, 200);
    assert.equal((await call(0, "DELETE", path)).status, 200);
  }
  assert.deepEqual(await read(0), []);
  assert.equal(await prisma.auditLog.count({ where: { actorId: users[0].id, action: "CUSTOMER_FAVORITE_REMOVED" } }), 4);
});
