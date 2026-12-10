import { TEST_API_URL } from "./test-api.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import jwt from "jsonwebtoken";
import { prisma } from "../src/prisma.js";
import type { UserRole } from "../src/generated/prisma/client.js";
import { changeSuspension } from "../src/services/provider-suspension.js";
import { closeSuspendedOffers, sweepOffers } from "../src/services/tow-offers.js";
import { isPublic3DAsset } from "../src/services/vehicle3d-public-assets.js";

const api = TEST_API_URL;
const tag = randomUUID();
const users: string[] = [];
const records: string[] = [];
const remember = <T extends { id: string }>(row: T) => { records.push(row.id); return row; };
const jwtFor = (user: { id: string; sessionVersion: number }) =>
  jwt.sign({ sub: user.id, sessionVersion: user.sessionVersion }, process.env.JWT_SECRET!, { expiresIn: "10m" });
async function user(name: string, role: UserRole, permission?: string) {
  const row = await prisma.user.create({ data: {
    email: `${tag}-${name}@example.invalid`, fullName: name, role, status: "ACTIVE", passwordHash: "unused",
    emailVerifiedAt: new Date(), ...(permission ? { adminPermissions: { create: { permission } } } : {}),
  } });
  users.push(row.id);
  return { ...row, token: jwtFor(row) };
}
async function call(token: string, method: string, path: string, body?: object) {
  const response = await fetch(api + path, {
    method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
const sorted = (values: { status: number }[]) => values.map(value => value.status).sort();
const audit = (id: string, action: string) => prisma.auditLog.count({ where: { targetId: id, action } });

after(async () => {
  await prisma.$transaction(async tx => {
    const notifications = await tx.notification.findMany({ where: { userId: { in: users } }, select: { id: true } });
    await tx.user.deleteMany({ where: { id: { in: users } } });
    await tx.auditLog.createMany({ data: [...records, ...users, ...notifications.map(n => n.id)].map(targetId => ({
      actorId: null, targetId, action: "TEST_DATA_REMOVED", details: { by: "Codex" },
    })) });
  });
  await prisma.$disconnect();
});

test("Parts suspension ends placed work, preserves active orders, and restores neither visibility flag", async () => {
  const [owner, buyer, admin, second] = await Promise.all([
    user("parts-owner", "PARTS_PROVIDER"), user("parts-buyer", "CUSTOMER"),
    user("parts-admin", "ADMIN", "MANAGE_SPARE_PARTS"), user("parts-admin-two", "ADMIN", "MANAGE_SPARE_PARTS"),
  ]);
  const shop = remember(await prisma.partsShopProfile.create({ data: {
    userId: owner.id, shopName: "Role Gaps Parts", phone: "0598100001", city: "Nablus", verificationStatus: "APPROVED",
  } }));
  const createProduct = async (name: string, isHidden = false) => remember(await prisma.partsProduct.create({ data: {
    shopId: shop.id, name, brand: "Fixture", partNumber: name, partNumberNormalized: name, price: 10, stock: 6, isHidden, isUniversal: true,
    files: { create: {
      purpose: "PRODUCT_IMAGE", ownerUserId: owner.id, visibility: "PUBLIC", originalName: "part.jpg", mimeType: "image/jpeg",
      sizeBytes: 4096, storageKey: `${randomUUID()}.jpg`, sha256: "fixture",
    } },
  } }));
  const visible = await createProduct("visible");
  const paused = await createProduct("paused");
  const hidden = await createProduct("hidden", true);
  const order = (productId: string) => ({ shopId: shop.id, items: [{ productId, quantity: 1 }], fulfilment: "PICKUP" });
  const place = async () => {
    const result = await call(buyer.token, "POST", "/catalog/orders", order(visible.id));
    assert.equal(result.status, 201, JSON.stringify(result.body));
    return remember(result.body.order);
  };
  const adminPath = `/admin/parts/shops/${shop.id}`;
  const shopOrder = (id: string) => `/parts/me/orders/${id}`;
  const checkout = (productId: string) => call(buyer.token, "POST", "/catalog/orders", order(productId));
  assert.equal((await call(owner.token, "PATCH", `/parts/me/products/${paused.id}/pause`, { paused: true })).status, 200);
  assert.equal((await checkout(paused.id)).status, 404);
  assert.equal((await call(owner.token, "PATCH", `/parts/me/products/${hidden.id}/pause`, { paused: false })).status, 200);
  assert.equal((await checkout(hidden.id)).status, 404);
  const [working, cancelling, waiting] = [await place(), await place(), await place()];
  for (const record of [working, cancelling]) assert.equal((await call(owner.token, "POST", `${shopOrder(record.id)}/status`, { to: "ACCEPTED" })).status, 200);
  assert.deepEqual((await call(admin.token, "GET", `${adminPath}/suspension-impact`)).body, { success: true, placed: 1, active: 2 });
  const suspend = { suspended: true, reason: "Internal fixture suspension reason" };
  assert.equal((await call(buyer.token, "PATCH", `${adminPath}/suspension`, suspend)).status, 403);
  assert.equal((await call(admin.token, "PATCH", `${adminPath}/suspension`, { suspended: true, reason: " " })).status, 400);
  assert.deepEqual(sorted(await Promise.all([
    call(admin.token, "PATCH", `${adminPath}/decision`, { decision: "REJECTED", reason: suspend.reason }),
    call(second.token, "PATCH", `${adminPath}/suspension`, suspend),
  ])), [200, 409]);
  assert.equal(await audit(shop.id, "PARTS_SHOP_SUSPENDED"), 1);
  assert.equal((await prisma.partsOrder.findUniqueOrThrow({ where: { id: waiting.id } })).cancelReason, "Shop suspended");
  assert.equal(await prisma.notification.count({ where: { userId: buyer.id, body: "Provider suspended||مقدّم الخدمة موقوف" } }), 1);
  assert.equal(await prisma.notification.count({ where: { userId: buyer.id, body: { contains: suspend.reason } } }), 0);
  assert.equal((await call(buyer.token, "GET", `/catalog/shops/${shop.id}`)).status, 404);
  assert.equal((await checkout(visible.id)).status, 404);
  assert.equal((await call(buyer.token, "POST", "/requests/part-inquiries", { productId: visible.id, question: "Does it fit?" })).status, 404);
  assert.equal((await call(owner.token, "PATCH", `/parts/me/products/${paused.id}/pause`, { paused: false })).status, 409);
  assert.equal((await call(owner.token, "GET", shopOrder(working.id))).status, 200);
  assert.equal((await call(owner.token, "POST", `${shopOrder(working.id)}/messages`, { body: "Pickup at noon" })).status, 200);
  for (const to of ["READY_FOR_PICKUP", "PICKED_UP"]) assert.equal((await call(owner.token, "POST", `${shopOrder(working.id)}/status`, { to })).status, 200);
  for (const [token, path] of [[owner.token, shopOrder(working.id)], [buyer.token, `/catalog/orders/${working.id}`]]) {
    const chat = await call(token, "GET", `${path}/messages`);
    assert.equal(chat.body.finished, true);
    assert.equal(chat.body.canPost, false);
    assert.ok(chat.body.messages.some((message: { body: string }) => message.body === "Pickup at noon"));
    assert.equal((await call(token, "POST", `${path}/messages`, { body: "Too late" })).status, 409);
  }
  const cancel = (token: string, reason: string) => call(token, "POST", `/parts/admin/orders/${cancelling.id}/cancel`, { reason });
  assert.equal((await cancel(admin.token, "")).status, 400);
  assert.deepEqual(sorted(await Promise.all([cancel(admin.token, "Cancelled by admin"), cancel(second.token, "Cancelled by admin")])), [200, 409]);
  assert.equal(await audit(cancelling.id, "PARTS_ORDER_CANCELLED"), 1);
  assert.equal((await prisma.partsProduct.findUniqueOrThrow({ where: { id: visible.id } })).reservedStock, 0);
  assert.equal((await call(admin.token, "PATCH", `${adminPath}/decision`, { decision: "APPROVED" })).status, 400);
  const restore = { suspended: false, reason: "Fixture restored" };
  assert.deepEqual(sorted(await Promise.all([
    call(admin.token, "PATCH", `${adminPath}/suspension`, restore),
    call(second.token, "PATCH", `${adminPath}/suspension`, restore),
  ])), [200, 409]);
  assert.equal(await audit(shop.id, "PARTS_SHOP_RESTORED"), 1);
  assert.equal((await call(buyer.token, "GET", `/catalog/parts/${visible.id}`)).status, 200);
  assert.equal((await call(buyer.token, "GET", `/catalog/parts/${paused.id}`)).status, 404);
  assert.equal((await call(buyer.token, "GET", `/catalog/parts/${hidden.id}`)).status, 404);
});

test("Tow suspension withdraws duty and offers while keeping job completion and admin cancellation available", async () => {
  const [owner, driver, buyer, waitBuyer, cancelBuyer, admin, second] = await Promise.all([
    user("tow-owner", "TOW_PROVIDER"), user("tow-driver", "TOW_DRIVER"), user("tow-buyer", "CUSTOMER"),
    user("tow-wait", "CUSTOMER"), user("tow-cancel", "CUSTOMER"),
    user("tow-admin", "ADMIN", "MANAGE_TOWING"), user("tow-admin-two", "ADMIN", "MANAGE_TOWING"),
  ]);
  const company = remember(await prisma.towCompanyProfile.create({ data: {
    userId: owner.id, companyName: "Role Gaps Tow", phone: "0598100002", city: "Nablus", verificationStatus: "APPROVED",
  } }));
  const truck = remember(await prisma.truck.create({ data: {
    companyId: company.id, plateNumber: tag, make: "Isuzu", model: "NPR", truckType: "FLATBED", verificationStatus: "APPROVED", operationalStatus: "BUSY",
  } }));
  const entry = remember(await prisma.towDriver.create({ data: {
    userId: driver.id, companyId: company.id, phone: "0598100003", truckId: truck.id, approval: "APPROVED", offline: false,
    lastLat: 32.221, lastLng: 35.245, lastAt: new Date(),
  } }));
  const trip = { companyId: company.id, pickupAddress: "Fixture pickup", dropoffAddress: "Fixture dropoff",
    pickupLat: 32.22, pickupLng: 35.25, dropoffLat: 32.21, dropoffLng: 35.26, contactPhone: "0598100004", vehicleMake: "Toyota", vehicleModel: "Corolla" };
  const working = remember(await prisma.towRequest.create({ data: {
    ...trip, customerId: buyer.id, driverId: entry.id, status: "IN_PROGRESS", acceptedAt: new Date(),
    enRouteAt: new Date(), arrivedAt: new Date(), loadingAt: new Date(), inProgressAt: new Date(), assignedTruckId: truck.id,
  } }));
  const waiting = remember(await prisma.towRequest.create({ data: {
    ...trip, customerId: waitBuyer.id, choiceMode: "COMPANY", offerExpiresAt: new Date(Date.now() + 120_000),
  } }));
  const cancellable = remember(await prisma.towRequest.create({ data: {
    ...trip, customerId: cancelBuyer.id, status: "ACCEPTED", acceptedAt: new Date(),
  } }));
  const path = `/admin/tow/companies/${company.id}`;
  const dutyContains = async (token: string, endpoint: string) =>
    (await call(token, "GET", endpoint)).body.drivers.some((d: { id: string }) => d.id === entry.id);
  assert.equal(await dutyContains(admin.token, "/admin/tow/online"), true);
  assert.equal(await dutyContains(owner.token, "/tow/me/live"), true);
  assert.deepEqual((await call(admin.token, "GET", `${path}/suspension-impact`)).body, { success: true, pending: 1, active: 2 });
  const suspend = { suspended: true, reason: "Internal Tow fixture reason" };
  assert.deepEqual(sorted(await Promise.all([
    call(admin.token, "PATCH", `${path}/suspension`, suspend),
    call(second.token, "PATCH", `${path}/suspension`, suspend),
  ])), [200, 409]);
  assert.equal(await audit(company.id, "TOW_COMPANY_SUSPENDED"), 1);
  assert.equal(await dutyContains(admin.token, "/admin/tow/online"), false);
  assert.equal(await dutyContains(owner.token, "/tow/me/live"), false);
  const ownerRoster = await call(owner.token, "GET", "/tow/me/drivers");
  assert.equal(ownerRoster.body.drivers.find((d: { id: string }) => d.id === entry.id).live, null);
  assert.equal((await call(driver.token, "PUT", "/driver/me/availability", { offline: false })).status, 409);
  assert.equal((await call(owner.token, "PATCH", `/tow/me/drivers/${entry.id}`, { offline: false })).status, 409);
  assert.equal((await call(buyer.token, "GET", `/catalog/tow/companies/${company.id}`)).status, 404);
  assert.equal((await call(waitBuyer.token, "POST", "/requests/tow", { ...trip, mode: "COMPANY", problemType: "OTHER" })).status, 404);
  assert.equal((await prisma.towRequest.findUniqueOrThrow({ where: { id: waiting.id } })).cancelReason, "Provider suspended");
  assert.equal(await prisma.notification.count({ where: { userId: waitBuyer.id, body: "Provider suspended||مقدّم الخدمة موقوف" } }), 1);
  assert.equal((await call(owner.token, "GET", `/tow/me/requests/${working.id}`)).status, 200);
  const driverJob = `/driver/jobs/${working.id}`;
  assert.equal((await call(driver.token, "POST", `${driverJob}/messages`, { body: "On our way" })).status, 201);
  for (const to of ["DELIVERED", "COMPLETED"]) assert.equal((await call(driver.token, "POST", `${driverJob}/status`, { to })).status, 200);
  assert.equal((await call(driver.token, "GET", `${driverJob}/messages`)).body.finished, true);
  assert.equal((await call(buyer.token, "POST", `/requests/tow/${working.id}/messages`, { body: "Too late" })).status, 409);
  assert.equal((await call(admin.token, "POST", `/admin/tow/jobs/${cancellable.id}/cancel`, { reason: "Resolved by Tow Admin" })).status, 200);
  const restore = { suspended: false, reason: "Tow fixture restored" };
  assert.deepEqual(sorted(await Promise.all([
    call(admin.token, "PATCH", `${path}/suspension`, restore),
    call(second.token, "PATCH", `${path}/suspension`, restore),
  ])), [200, 409]);
  assert.equal(await audit(company.id, "TOW_COMPANY_RESTORED"), 1);
  assert.equal((await call(buyer.token, "GET", `/catalog/tow/companies/${company.id}`)).status, 200);
});

test("role-gaps services: a suspended nearest offer moves to another company or closes once", async () => {
  const [admin, firstOwner, nextOwner, firstDriver, nextDriver, buyer, otherBuyer] = await Promise.all([
    user("nearest-admin", "ADMIN", "MANAGE_TOWING"), user("nearest-first", "TOW_PROVIDER"), user("nearest-next", "TOW_PROVIDER"),
    user("nearest-first-driver", "TOW_DRIVER"), user("nearest-next-driver", "TOW_DRIVER"),
    user("nearest-buyer", "CUSTOMER"), user("nearest-other-buyer", "CUSTOMER"),
  ]);
  const company = async (ownerId: string, driverId: string, name: string) => {
    const profile = remember(await prisma.towCompanyProfile.create({ data: {
      userId: ownerId, companyName: name, phone: "0598100005", city: "Nablus", verificationStatus: "APPROVED",
    } }));
    const vehicle = remember(await prisma.truck.create({ data: {
      companyId: profile.id, plateNumber: `${tag}-${name}`, make: "Isuzu", model: "NPR", truckType: "FLATBED",
      verificationStatus: "APPROVED", operationalStatus: "AVAILABLE",
    } }));
    const driver = remember(await prisma.towDriver.create({ data: {
      userId: driverId, companyId: profile.id, truckId: vehicle.id, phone: "0598100006", approval: "APPROVED", offline: false,
    } }));
    return { id: profile.id, driverId: driver.id };
  };
  const first = await company(firstOwner.id, firstDriver.id, "Nearest First");
  const next = await company(nextOwner.id, nextDriver.id, "Nearest Next");
  const existingDrivers = (await prisma.towDriver.findMany({ select: { id: true } })).map(driver => driver.id);
  const request = async (customerId: string, triedDriverIds: string[]) => remember(await prisma.towRequest.create({ data: {
    customerId, companyId: first.id, driverId: first.driverId, triedDriverIds, choiceMode: "NEAREST", offerExpiresAt: new Date(Date.now() + 60_000),
    pickupAddress: "Fixture pickup", dropoffAddress: "Fixture dropoff", pickupLat: 32.22, pickupLng: 35.25,
    contactPhone: "0598100007", vehicleMake: "Toyota", vehicleModel: "Corolla",
  } }));
  const offered = await request(buyer.id, existingDrivers.filter(id => id !== next.driverId));
  const exhausted = await request(otherBuyer.id, existingDrivers);
  await changeSuspension("TOW_COMPANY", first.id, admin.id, true, "Internal fixture reason", tx => closeSuspendedOffers(tx, first.id, admin.id));
  await sweepOffers(new Date(Date.now() + 1000));
  await sweepOffers(new Date(Date.now() + 1000));
  const moved = await prisma.towRequest.findUniqueOrThrow({ where: { id: offered.id } });
  assert.equal(moved.companyId, next.id);
  assert.equal(moved.driverId, next.driverId);
  assert.equal(moved.status, "REQUESTED");
  assert.equal(moved.cancelReason, null);
  const closed = await prisma.towRequest.findUniqueOrThrow({ where: { id: exhausted.id } });
  assert.equal(closed.status, "CANCELLED");
  assert.equal(closed.cancelReason, "Provider suspended");
  assert.equal(await audit(offered.id, "TOW_OFFER_REOFFERED"), 1);
  assert.equal(await audit(exhausted.id, "TOW_REQUEST_CANCELLED"), 1);
  for (const customerId of [buyer.id, otherBuyer.id]) {
    assert.equal(await prisma.notification.count({ where: { userId: customerId, body: "Provider suspended||مقدّم الخدمة موقوف" } }), 1);
  }
});

test("role-gaps services: a direct accessory URL respects both visibility flags and shop suspension", async () => {
  const owner = await user("asset-owner", "PARTS_PROVIDER");
  const shop = remember(await prisma.partsShopProfile.create({ data: {
    userId: owner.id, shopName: "Role Gaps 3D", phone: "0598100008", city: "Nablus", verificationStatus: "APPROVED",
  } }));
  const product = remember(await prisma.partsProduct.create({ data: {
    shopId: shop.id, name: "Test rim", brand: "Fixture", partNumber: "rim", partNumberNormalized: "rim", price: 10, stock: 1,
  } }));
  const publishedFile = `acc-${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  remember(await prisma.productAccessory3D.create({ data: {
    shopId: shop.id, productId: product.id, accessoryType: "RIMS", status: "PUBLISHED", publishedFile,
    visualVerifiedAt: new Date(), generationMode: "manual", provider: "MANUAL",
  } }));
  const publicAsset = () => isPublic3DAsset(`accessories/${publishedFile}.glb`);
  assert.equal(await publicAsset(), true);
  await prisma.partsProduct.update({ where: { id: product.id }, data: { ownerPausedAt: new Date() } });
  assert.equal(await publicAsset(), false);
  await prisma.partsProduct.update({ where: { id: product.id }, data: { ownerPausedAt: null, isHidden: true } });
  assert.equal(await publicAsset(), false);
  await prisma.partsProduct.update({ where: { id: product.id }, data: { isHidden: false } });
  await prisma.partsShopProfile.update({ where: { id: shop.id }, data: { suspendedAt: new Date() } });
  assert.equal(await publicAsset(), false);
  await prisma.partsShopProfile.update({ where: { id: shop.id }, data: { suspendedAt: null } });
  assert.equal(await publicAsset(), true);
});
