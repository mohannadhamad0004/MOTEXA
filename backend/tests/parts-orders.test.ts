import { TEST_API_URL } from "./test-api.mjs";
// Order flow on the isolated test database with a fresh customer and a visible product.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { prisma } from "../src/prisma.js";
import { hasPhoto } from "../src/uploads/providerFiles.js";
import { customerCancel, parsePlace, placeOrder, shopMove } from "../src/services/parts-orders.js";
import { createOrderCustomer, removeOrderCustomer } from "./order-customer-fixture.js";

const started = new Date();
const orders: string[] = [];
let customerId = "";
let ownerId = "";
let otherOwnerId = "";
let product: { id: string; shopId: string; partNumber: string; price: number; stock: number; reservedStock: number };

const stockNow = async () => prisma.partsProduct.findUniqueOrThrow({ where: { id: product.id }, select: { stock: true, reservedStock: true } });
const place = async (quantity: number, extra: object = {}) => {
  const o = await placeOrder(customerId, parsePlace({ shopId: product.shopId, items: [{ productId: product.id, quantity, ...extra }], fulfilment: "PICKUP" }));
  orders.push(o.id);
  return o;
};
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 0;
  } catch (e: any) {
    return e.code ?? -1;
  }
};

before(async () => {
  const p = await prisma.partsProduct.findFirstOrThrow({
    where: { isHidden: false, shop: { verificationStatus: "APPROVED" }, ...hasPhoto, stock: { gte: 3 } },
    include: { shop: { select: { userId: true } } },
  });
  product = { id: p.id, shopId: p.shopId, partNumber: p.partNumber, price: Number(p.price), stock: p.stock, reservedStock: p.reservedStock };
  ownerId = p.shop.userId;
  otherOwnerId = (await prisma.partsShopProfile.findFirstOrThrow({ where: { id: { not: p.shopId } } })).userId;
  customerId = (await createOrderCustomer()).id;
});

after(async () => {
  await prisma.partsOrder.deleteMany({ where: { id: { in: orders } } });
  await prisma.partsProduct.update({ where: { id: product.id }, data: { stock: product.stock, reservedStock: product.reservedStock } });
  const notices = await prisma.notification.findMany({ where: { userId: { in: [customerId, ownerId] }, createdAt: { gte: started } }, select: { id: true } });
  const noticeIds = notices.map(n => n.id);
  await prisma.notification.deleteMany({ where: { id: { in: noticeIds } } });
  const removed = [...orders, ...noticeIds];
  if (removed.length) await prisma.auditLog.createMany({ data: removed.map((targetId) => ({
    actorId: null, action: "TEST_DATA_REMOVED", targetId, details: { by: "Codex" },
  })) });
  if (customerId) await removeOrderCustomer(customerId);
  await prisma.$disconnect();
});

test("place -> accept -> ready -> picked up: server price, stock reserved then taken out", async () => {
  const o = await place(2, { unitPrice: 0.01 }); // a price sent by the client is ignored
  assert.equal(o.status, "PLACED");
  assert.equal(o.paymentStatus, "NOT_REQUIRED");
  assert.equal(await prisma.partsOrderPayment.count({ where: { orderId: o.id } }), 0);
  assert.equal(Number(o.total), Math.round(product.price * 2 * 100) / 100);
  const s0 = await stockNow();
  await shopMove(ownerId, o.id, "ACCEPTED");
  assert.deepEqual(await stockNow(), { stock: s0.stock, reservedStock: s0.reservedStock + 2 });
  await shopMove(ownerId, o.id, "READY_FOR_PICKUP");
  assert.equal(await code(shopMove(ownerId, o.id, "DELIVERED")), 409); // a pickup order is never "delivered"
  await shopMove(ownerId, o.id, "PICKED_UP");
  assert.deepEqual(await stockNow(), { stock: s0.stock - 2, reservedStock: s0.reservedStock });
});

test("permissions: another shop can't touch the order, the customer can't cancel after accept", async () => {
  const o = await place(1);
  assert.equal(await code(shopMove(otherOwnerId, o.id, "ACCEPTED")), 404);
  await shopMove(ownerId, o.id, "ACCEPTED");
  assert.equal(await code(customerCancel(customerId, o.id)), 409);
  assert.equal(await code(shopMove(ownerId, o.id, "CANCELLED")), 400); // a reason is required
  const before = await stockNow();
  await shopMove(ownerId, o.id, "CANCELLED", "Customer did not come");
  assert.equal((await stockNow()).reservedStock, before.reservedStock - 1); // released
});

test("customer cancels while placed; a cancelled order can't be accepted", async () => {
  const o = await place(1);
  await customerCancel(customerId, o.id, "Changed my mind");
  assert.equal(await code(shopMove(ownerId, o.id, "ACCEPTED")), 409);
});

test("stock never goes below 0: the second accept of the same free units fails and changes nothing", async () => {
  const s = await stockNow();
  const free = s.stock - s.reservedStock;
  assert.equal(await code(place(free + 1)), free + 1 > 99 ? 400 : 409); // more than is free can't even be ordered
  const a = await place(Math.min(free, 99));
  const b = await place(Math.min(free, 99));
  await shopMove(ownerId, a.id, "ACCEPTED");
  assert.equal(await code(shopMove(ownerId, b.id, "ACCEPTED")), 409);
  assert.equal((await prisma.partsOrder.findUniqueOrThrow({ where: { id: b.id } })).status, "PLACED"); // rolled back
  await shopMove(ownerId, b.id, "REJECTED", "Out of stock");
  await shopMove(ownerId, a.id, "CANCELLED", "Test");
  assert.deepEqual(await stockNow(), s);
});

test("the customer in-stock filter excludes a product while its last unit is reserved", async () => {
  const customer = await prisma.user.findUniqueOrThrow({ where: { id: customerId } });
  const token = jwt.sign({ sub: customerId, sessionVersion: customer.sessionVersion }, process.env.JWT_SECRET!, { expiresIn: "5m" });
  const previous = await stockNow();
  await prisma.partsProduct.update({ where: { id: product.id }, data: { stock: previous.reservedStock + 1 } });
  const order = await place(1);
  const catalogProduct = async (inStock: boolean) => {
    const query = new URLSearchParams({ shopId: product.shopId, q: product.partNumber });
    if (inStock) query.set("inStock", "1");
    const response = await fetch(`${TEST_API_URL}/catalog/parts?${query}`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(response.status, 200);
    const { products } = await response.json();
    return products.find((part: { id: string }) => part.id === product.id);
  };
  try {
    assert.equal((await catalogProduct(true))?.available, 1);
    await shopMove(ownerId, order.id, "ACCEPTED");
    assert.equal((await catalogProduct(false))?.available, 0);
    assert.equal(await catalogProduct(true), undefined);
    await shopMove(ownerId, order.id, "CANCELLED", "Release test reservation");
    assert.equal((await catalogProduct(true))?.available, 1);
  } finally {
    await prisma.partsProduct.update({ where: { id: product.id }, data: previous });
  }
});

test("Parts Admin receives approximate, exact and masked delivery data in order", async () => {
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "SUPER_ADMIN", status: "ACTIVE" } });
  const token = jwt.sign({ sub: admin.id, sessionVersion: admin.sessionVersion }, process.env.JWT_SECRET!, { expiresIn: "5m" });
  const point = { lat: 32.22152, lng: 35.24518 };
  const o = await prisma.partsOrder.create({ data: {
    shopId: product.shopId, customerId, fulfilment: "DELIVERY", payment: "CASH_ON_DELIVERY", subtotal: 35, total: 35,
    deliveryLat: point.lat, deliveryLng: point.lng, deliveryArea: "Nablus", deliveryNote: "Exact delivery directions",
  } });
  orders.push(o.id);
  const get = async (path: string) => {
    const response = await fetch(`${TEST_API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.deepEqual((await get(`/parts/admin/orders/${o.id}`)).order.delivery, { lat: 32.22, lng: 35.25, area: "Nablus", note: null, approximate: true });
  await shopMove(ownerId, o.id, "ACCEPTED");
  assert.deepEqual((await get(`/parts/admin/orders/${o.id}`)).order.delivery, { ...point, area: "Nablus", note: "Exact delivery directions" });
  await shopMove(ownerId, o.id, "CANCELLED", "Test delivery redaction");
  const masked = { lat: null, lng: null, area: "Nablus", note: null };
  assert.deepEqual((await get(`/parts/admin/orders/${o.id}`)).order.delivery, masked);
  const list = await get("/parts/admin/orders?status=CANCELLED");
  assert.deepEqual(list.orders.find((x: { id: string }) => x.id === o.id)?.delivery, masked);
});
