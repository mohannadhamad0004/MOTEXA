import { after, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import express from "express";
import { prisma } from "../src/prisma.js";
import requests from "../src/routes/tow-requests.routes.js";
import { signAccessToken } from "../src/services/auth-session.service.js";
import { forecast, recommendDriver } from "../src/services/tow-insights.js";
import { suggestProblem, reviewTopics } from "../src/services/tow-language.js";

after(() => prisma.$disconnect());

test("dispatch respects the requested driver, no location, sparse evidence and distance bound", () => {
  const drivers = [{ id: "a", distanceKm: 1 }, { id: "b", distanceKm: 1.5 }, { id: "c", distanceKm: 3 }];
  const trips = drivers.flatMap((d, i) => Array.from({ length: 5 }, () =>
    ({ driverId: d.id, acceptedAt: new Date(0), enRouteAt: new Date((5 - i) * 60000) })));
  assert.equal(recommendDriver(drivers, "x", trips), null);
  assert.equal(recommendDriver(drivers, "c", trips)?.id, "c");
  assert.equal(recommendDriver([{ id: "a", distanceKm: null }], null, trips), null);
  assert.equal(recommendDriver(drivers, null, trips.slice(1))?.id, "a");
  assert.deepEqual(recommendDriver(drivers, null, trips), { id: "b", reason: "departure", minutes: 4, samples: 5 });
});

test("forecast weights recent weeks, uses Palestine time and suppresses sparse, unknown and distant areas", () => {
  const now = Date.parse("2026-12-01T23:00:00Z");
  const at = (week: number) => ({ pickupLat: 32.22, pickupLng: 35.25, createdAt: new Date(now - week * 7 * 86400000) });
  const rows = [0, 0, 0, 1, 2].map(at);
  assert.deepEqual(forecast(rows.slice(0, 4).concat(at(1)), now), []);
  assert.deepEqual(forecast([...rows, at(4), at(-1), { ...at(0), pickupLng: null }, { ...at(0), pickupLat: 0 }], now),
    [{ city: "Nablus", startHour: 0, estimate: 1.7, total: 5 }]);
});

const reply = (data: unknown): typeof fetch => async () => Response.json({ message: { content: JSON.stringify(data) } });
const down: typeof fetch = async () => { throw new Error("offline"); };
test("bilingual intake declines ambiguous input, redacts phone numbers and accepts only categories", async () => {
  assert.equal((await suggestProblem("خلص البنزين", down)).problem, "OUT_OF_FUEL");
  assert.equal((await suggestProblem("Flat tire", down)).source, "keywords");
  assert.equal((await suggestProblem("Flat tire after accident", down)).problem, null);
  assert.equal((await suggestProblem("السيارة ما بتدور", reply({ problem: "WONT_START" }))).source, "model");
  assert.equal((await suggestProblem("I need help", reply({ problem: "MAGIC" }))).problem, null);
  assert.equal((await suggestProblem("crashed", reply({ problem: "FLAT_TIRE" }))).problem, null);
  let called = false;
  await suggestProblem("engine trouble 0591234512", async (url, init) => {
    called = String(url).startsWith("http://127.0.0.1:11434/") && !String(init?.body).includes("0591234512");
    return reply({ problem: "OTHER" })(url, init);
  });
  assert.ok(called);
});

test("negative statements cannot trigger suggestions even if the AI would guess", async () => {
  let calls = 0;
  const guess: typeof fetch = async () => { calls++; throw Error("unexpected call"); };
  for (const text of ["The engine is not overheating", "No flat tire", "I didn't crash", "ما صار حادث", "مش حادث", "لا يوجد بنشر"]) {
    assert.equal((await suggestProblem(text, guess)).problem, null);
  }
  assert.equal(calls, 0);
  assert.equal((await suggestProblem("It will not start", down)).problem, "WONT_START");
  assert.equal((await suggestProblem("ما في بنزين", down)).problem, "OUT_OF_FUEL");
});

test("review topics use stored ratings, discard invalid model output and cap samples", async () => {
  const rows = [{ comment: "سريع", stars: 4 }, { comment: "expensive", stars: 2 }];
  const result = await reviewTopics(rows, reply({ labels: ["PRICE", "SPEED"], count: 5000 }));
  assert.deepEqual(result.topics, [{ topic: "SPEED", count: 1, low: 0 }, { topic: "PRICE", count: 1, low: 1 }]);
  assert.equal(result.source, "model");
  for (const labels of [["SPEED"], ["SPEED", "malformed"], ["SPEED", "PRICE"]]) {
    const fallback = await reviewTopics(rows, reply({ labels }));
    assert.equal(fallback.source, "keywords");
    assert.deepEqual(fallback.topics, result.topics);
  }
  assert.equal((await reviewTopics(Array(20).fill(rows[0]), down)).sample, 8);
  assert.equal((await reviewTopics([], down)).source, "none");
});

test("concurrent duplicate requests use one inference and return independent category results", async () => {
  let calls = 0;
  const local: typeof fetch = async () => { calls++; return Response.json({ message: { content: '{"problem":"ACCIDENT"}' } }); };
  const output = await Promise.all(Array.from({ length: 1000 }, () => suggestProblem("حادث", local)));
  assert.equal(calls, 1);
  assert.ok(output.every(r => r.problem === "ACCIDENT"));
});

test("tow-only routes enforce role and company scope, workload, cancellation rules and no assignment", async t => {
  assert.equal(process.env.MOTEXA_TEST_RUN, "1");
  const tag = randomUUID();
  const roles = ["CUSTOMER", "TOW_PROVIDER", "TOW_PROVIDER", "TOW_DRIVER", "TOW_DRIVER", "ADMIN", "ADMIN", "PARTS_PROVIDER"] as const;
  const users = roles.map((role, i) => ({ id: randomUUID(), email: tag+i+"@motexa.test", fullName: "Test "+i,
    role, passwordHash: "invalid", status: "ACTIVE" as const, sessionVersion: 0 }));
  const app = express();
  app.use("/api", requests);
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    const ids = users.map(u => u.id);
    await prisma.$transaction(async tx => {
      await tx.rateLimit.deleteMany({ where: { key: { in: ids.flatMap(id => ["tow-insights-read:"+id, "tow-insights-model:"+id]) } } });
      const removed = await tx.user.deleteMany({ where: { id: { in: ids } } });
      if (removed.count) await tx.auditLog.create({ data: { action: "TEST_DATA_REMOVED", actorId: null,
        details: { by: "Codex", fixture: "tow-insights", count: removed.count } } });
    });
  });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const call = async (i: number, path: string, status = 200, notes?: unknown) => {
    const response = await fetch("http://127.0.0.1:"+address.port+"/api/tow/insights/"+path, {
      method: notes === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", ...(i < 0 ? {} : { Authorization: "Bearer "+signAccessToken(users[i]) }) },
      body: notes === undefined ? undefined : JSON.stringify({ notes }),
    });
    assert.equal(response.status, status, path+" as "+i+" returned "+response.status);
    if (status === 200) assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    return response.json();
  };
  await prisma.user.createMany({ data: users });
  await prisma.adminPermission.create({ data: { adminId: users[5].id, permission: "MANAGE_TOWING" } });
  const phone = "0000000000";
  const companies = await Promise.all([1,2].map(i => prisma.towCompanyProfile.create({ data: {
    verificationStatus: "APPROVED", companyName: "Company "+i, userId: users[i].id, phone, city: "Nablus",
  } })));
  const companyId = companies[0].id;
  const drivers = await Promise.all([3,4].map(async i => {
    const truck = await prisma.truck.create({ data: { companyId, make: "Test", model: "Tow", plateNumber: tag+i,
      truckType: "FLATBED", verificationStatus: "APPROVED", operationalStatus: "AVAILABLE" } });
    return prisma.towDriver.create({ data: { companyId, userId: users[i].id, phone, approval: "APPROVED", truckId: truck.id } });
  }));
  const customerId = users[0].id;
  const common = { customerId, companyId, vehicleMake: "Test", vehicleModel: "Car", pickupAddress: "Pickup", dropoffAddress: "Garage",
    pickupLat: 32.22, pickupLng: 35.25, contactPhone: phone };
  const job = await prisma.towRequest.create({ data: { ...common, requestedDriverId: drivers[1].id } });
  const path = "dispatch/"+job.id;
  await call(-1, path, 401);
  for (const i of [0,3,5,7]) await call(i, path, 403);
  await call(2, path, 404);
  assert.equal((await call(1, path)).pick.id, drivers[1].id);
  assert.equal((await prisma.towRequest.findUniqueOrThrow({ where: { id: job.id } })).driverId, null);
  await call(1, "problem", 403, "accident");
  await call(0, "problem", 400, "x".repeat(501));
  await call(0, "problem", 400, ["bad"]);
  assert.equal((await call(0, "problem", 200, "accident flat tire")).problem, null);
  for (let i = 0; i < 3; i++) await call(0, "problem", 400, "");
  await call(0, "problem", 429, "accident");
  assert.deepEqual((await call(1, "forecast")).areas, []);
  assert.equal((await call(1, "workload")).balanced, true);
  const now = Date.now();
  const done = await prisma.towRequest.create({ data: { ...common, driverId: drivers[0].id, status: "COMPLETED",
    createdAt: new Date(now - 4100000), acceptedAt: new Date(now - 3660000), completedAt: new Date(now - 60000) } });
  await prisma.towReview.create({ data: { requestId: done.id, customerId, driverId: drivers[0].id, companyId, stars: 2 } });
  const load = await call(1, "workload");
  assert.equal(load.drivers[0].lightest, true);
  assert.equal(load.drivers[0].id, drivers[1].id);
  assert.equal(load.drivers[1].minutes, 60);
  assert.deepEqual((await call(2, "workload")).drivers, []);
  assert.equal((await call(2, "reviews?companyId="+companyId)).total, 0);
  assert.equal((await call(1, "reviews")).low, 1);
  assert.equal((await call(5, "reviews/"+companyId)).total, 1);
  await call(2, "reviews/"+companyId, 403);
  await call(6, "reviews/"+companyId, 403);
  for (const i of [0,1,3,6,7]) await call(i, "patterns", 403);
  const cancellations = Array.from({ length: 5 }, (_, i) => ({ ...common, id: randomUUID(),
    status: "CANCELLED" as const, cancelledBy: i === 3 ? "COMPANY" as const : "CUSTOMER" as const,
    createdAt: new Date(now - (i === 4 ? 1200000 : 60000)), cancelledAt: new Date(now - i * 1000) }));
  await prisma.towRequest.createMany({ data: cancellations });
  const patterns = await call(5, "patterns");
  assert.equal(patterns.patterns.find((p: { id: string }) => p.id === cancellations[0].id)?.count, 3);
  assert.doesNotMatch(JSON.stringify(patterns), /customerId|contactPhone|address|email|lat|lng/i);
  await prisma.towDriver.update({ where: { id: drivers[1].id }, data: { offline: true } });
  assert.equal((await call(1, path)).pick, null);
  assert.equal((await call(1, "workload")).drivers.length, 1);
  await prisma.towCompanyProfile.update({ where: { id: companyId }, data: { suspendedAt: new Date() } });
  await call(1, path, 409);
});

test("Palestinian Arabic negation, service inquiries and fuel/battery conflicts are safe offline and online", async () => {
  for (const model of [down, reply({ problem: "FLAT_TIRE" })]) {
    for (const text of ["ما عندي بنشر", "لم يحدث تصادم", "ما نفد الوقود", "محل بنشر قريب من هون"]) {
      assert.equal((await suggestProblem(text, model)).problem, null);
    }
    assert.equal((await suggestProblem("البطارية فاضية", model)).problem, "WONT_START");
    assert.equal((await suggestProblem("ما في بنزين", model)).problem, "OUT_OF_FUEL");
  }
  assert.equal((await suggestProblem("فش هوا بالدولاب", down)).problem, "FLAT_TIRE");
  assert.equal((await suggestProblem("السيارة سخنت كثير", down)).problem, "OVERHEATING");
});

test("reordered review text shares one inference but each company's own stars determine low ratings", async () => {
  let calls = 0;
  const model: typeof fetch = async (url, init) => {
    calls++;
    return reply({ labels: ["COMMUNICATION", "PRICE"] })(url, init);
  };
  const a = await reviewTopics([{ comment: "Friendly driver", stars: 2 }, { comment: "غالي", stars: 4 }], model);
  const b = await reviewTopics([{ comment: "غالي", stars: 1 }, { comment: "Friendly driver", stars: 5 }], model);
  assert.equal(calls, 1);
  assert.equal(a.topics.find(t => t.low)?.topic, "COMMUNICATION");
  assert.equal(b.topics.find(t => t.low)?.topic, "PRICE");
});
