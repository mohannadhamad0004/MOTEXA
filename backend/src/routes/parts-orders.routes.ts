import { limits } from "../middleware/rate-limit.js";
import { errorBody } from "../services/error-codes.js";
import { Router } from "express";
import express from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../prisma.js";
import { requireAuth, requireCustomer, requirePartsAdmin, requirePartsProvider } from "../middleware/auth.middleware.js";
import { requireApprovedProvider } from "../services/provider-onboarding.js";
import { notify } from "../services/provider-onboarding.js";
import { FINAL, ORDER_STATUSES, OrderError, OrderStatus, adminCancelOrder, courierPing, customerCanCancel, customerCancel, livePoint, parsePlace, placeOrder, shopMove, shopNext } from "../services/parts-orders.js";
import { isShopVisible, shopVisibleOrders } from "../services/parts-order-shared.js";
import { MAX_AUTOMATIC_REFUND_RETRIES, PAYMENT_NOT_COMPLETED, confirmCustomerPayment, confirmReference, expirePayments, reconcileRefund, startPayment, switchToCash } from "../services/parts-order-payments.js";
import { CALLBACK_PATH, lahzaConfig, verifyWebhookSignature } from "../services/payments/lahza.js";
import { CreateReceiptError, readCreateKey } from "../services/create-receipt.js";

// Parts orders for pickup or delivery by the owner.
//  - /api/catalog/orders/*        CUSTOMER, only their own orders.
//  - /api/parts/me/orders/*       PARTS_PROVIDER of an approved shop, only that shop's orders.
//  - /api/parts/admin/orders/*    Parts admins, including refund reconciliation.
// Privacy: the shop sees the customer's FIRST name, the area and (delivery) the pin + note; never the email or phone.
// Mounted before the global JSON parser, so each write route parses its own (small) body.
const router = Router();
const json = express.json({ limit: "16kb" });
const customer = [requireAuth, requireCustomer, json];
const shopSide = [requireAuth, requirePartsProvider, json];
const admin = [requireAuth, requirePartsAdmin];

const send = (res: any, e: unknown, label: string) => {
  if (e instanceof CreateReceiptError) return res.status(e.status).json(errorBody(e.message));
  if (e instanceof OrderError) return res.status(e.code).json(errorBody(e.message));
  console.error(`${label}:`, e);
  return res.status(500).json(errorBody("Internal server error."));
};
const id = (v: unknown) => String(v);
const firstName = (full: string) => full.trim().split(/\s+/)[0] || full;
const num = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));
const BUCKET: Record<string, OrderStatus[]> = {
  new: ["PLACED"],
  active: ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"],
  done: [...FINAL],
};

const include = {
  items: true,
  onlinePayment: { select: { status: true, reference: true, refundSubmission: true, refundRequestedAt: true, refundAutoRetries: true, refundLastError: true } },
  shop: { select: { id: true, userId: true, shopName: true, shopNameAr: true, city: true, address: true, locationAddress: true, workingHours: true, baseLat: true, baseLng: true, suspendedAt: true, verificationStatus: true } },
  customer: { select: { id: true, fullName: true } },
} satisfies Prisma.PartsOrderInclude;
type Row = Prisma.PartsOrderGetPayload<{ include: typeof include }>;

/** Unread = chat lines from the other side (not status lines) after the viewer last opened the chat. */
async function unreadOf(orderIds: string[], side: "customer" | "shop") {
  if (!orderIds.length) return new Map<string, number>();
  const orders = await prisma.partsOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, customerId: true, customerReadAt: true, shopReadAt: true } });
  const out = new Map<string, number>();
  for (const o of orders) {
    const since = side === "customer" ? o.customerReadAt : o.shopReadAt;
    const n = await prisma.partsOrderMessage.count({
      where: { orderId: o.id, senderId: side === "customer" ? { not: null, notIn: [o.customerId] } : o.customerId, ...(since ? { createdAt: { gt: since } } : {}) },
    });
    out.set(o.id, n);
  }
  return out;
}

const common = (o: Row, unread: number) => ({
  id: o.id,
  status: o.status,
  fulfilment: o.fulfilment,
  payment: o.payment,
  paymentStatus: o.paymentStatus,
  subtotal: Number(o.subtotal),
  deliveryFee: num(o.deliveryFee), // null = agreed with the shop
  total: Number(o.total),
  items: o.items.map((i) => ({ id: i.id, productId: i.productId, name: i.name, partNumber: i.partNumber, unitPrice: Number(i.unitPrice), quantity: i.quantity })),
  delivery: o.fulfilment === "DELIVERY" ? { lat: o.deliveryLat, lng: o.deliveryLng, area: o.deliveryArea, note: o.deliveryNote } : null,
  rejectReason: o.rejectReason,
  cancelReason: o.cancelReason,
  cancelledBy: o.cancelledBy,
  live: livePoint(o),
  timeline: { placedAt: o.onlinePaidAt ?? o.createdAt, acceptedAt: o.acceptedAt, preparingAt: o.preparingAt, readyAt: o.readyAt, outAt: o.outAt, completedAt: o.completedAt, cancelledAt: o.cancelledAt, rejectedAt: o.rejectedAt },
  unread,
  updatedAt: o.updatedAt,
});
const shopInfo = (o: Row) => ({
  id: o.shop.id,
  name: o.shop.shopName,
  nameAr: o.shop.shopNameAr,
  city: o.shop.city,
  address: o.shop.locationAddress ?? o.shop.address,
  hours: o.shop.workingHours,
  // the shop's own point (rounded ~110 m like everywhere else for customers)
  lat: o.shop.baseLat === null ? null : Math.round(o.shop.baseLat * 1000) / 1000,
  lng: o.shop.baseLng === null ? null : Math.round(o.shop.baseLng * 1000) / 1000,
});
const onlineRefundStatus = (o: Row) => o.onlinePayment?.status === "REFUND_PENDING" || o.onlinePayment?.status === "REFUNDED" ? o.onlinePayment.status : null;
const forCustomer = (o: Row, unread = 0) => ({ ...common(o, unread), shop: shopInfo(o), canCancel: customerCanCancel(o.status),
  shopCanSee: isShopVisible(o), onlineRefundStatus: onlineRefundStatus(o) });
const rounded = (point: number | null) => point === null ? null : Math.round(point * 100) / 100;
function staffDelivery(o: Row) {
  if (o.fulfilment !== "DELIVERY") return {};
  if (FINAL.includes(o.status)) return { delivery: { lat: null, lng: null, area: o.deliveryArea, note: null } };
  if (o.status === "PLACED") return { delivery: {
    lat: rounded(o.deliveryLat), lng: rounded(o.deliveryLng), area: o.deliveryArea, note: null, approximate: true,
  } };
  return {};
}
const forShop = (o: Row, unread = 0) => ({
  ...common(o, unread),
  ...staffDelivery(o),
  customer: { firstName: firstName(o.customer.fullName) },
  // the shop's exact point, for the owner's own route
  shopPoint: o.shop.baseLat !== null && o.shop.baseLng !== null ? { lat: o.shop.baseLat, lng: o.shop.baseLng } : null,
  next: o.shop.suspendedAt || o.shop.verificationStatus !== "APPROVED"
    ? shopNext(o.status, o.fulfilment).filter(step => !["ACCEPTED", "REJECTED", "CANCELLED"].includes(step))
    : shopNext(o.status, o.fulfilment),
});
const forAdmin = (o: Row) => ({ ...common(o, 0), ...staffDelivery(o), shop: shopInfo(o), customer: { firstName: firstName(o.customer.fullName) },
  onlineRefundStatus: onlineRefundStatus(o), shopCanSee: isShopVisible(o), paymentReference: o.onlinePayment?.reference ?? null,
  refund: o.onlinePayment?.status === "REFUND_PENDING" ? {
    lastError: o.onlinePayment.refundLastError,
    needsAction: o.onlinePayment.refundSubmission === "REJECTED" && o.onlinePayment.refundAutoRetries >= MAX_AUTOMATIC_REFUND_RETRIES,
    unconfirmed: !!o.onlinePayment.refundRequestedAt && (o.onlinePayment.refundSubmission === null || o.onlinePayment.refundSubmission === "UNKNOWN"),
  } : null,
});

/** Chat lines in the shape of the app's chat screen: shop owner = PROVIDER, customer = ADMIN, status lines = SYSTEM. */
async function chatOf(orderId: string, customerId: string) {
  const rows = await prisma.partsOrderMessage.findMany({ where: { orderId }, orderBy: { createdAt: "asc" }, include: { sender: { select: { fullName: true } } }, take: 500 });
  return rows.map((m) => ({
    id: m.id,
    from: m.senderId === null ? "SYSTEM" : m.senderId === customerId ? "ADMIN" : "PROVIDER",
    author: m.senderId === null ? "MOTEXA" : m.senderId === customerId ? firstName(m.sender?.fullName ?? "") : m.sender?.fullName ?? "",
    body: m.body,
    at: m.createdAt.toISOString(),
    attachments: [] as never[],
  }));
}
const chatBody = (body: any) => {
  if (body?.attachment) throw new OrderError(400, "Attachments are not supported in order chats.");
  const t = typeof body?.body === "string" ? body.body.trim() : "";
  if (!t) throw new OrderError(400, "Write a message.");
  if (t.length > 1000) throw new OrderError(400, "A message can be at most 1000 characters.");
  return t;
};

const chatState = (order: { status: OrderStatus; payment: string; onlinePaidAt: Date | null }) => ({
  canPost: !FINAL.includes(order.status) && isShopVisible(order),
  finished: FINAL.includes(order.status),
});

async function postOrderMessage(o: Row, side: "customer" | "shop", body: string) {
  const customer = side === "customer";
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "PartsOrder" WHERE "id" = ${o.id} FOR UPDATE`;
    const current = await tx.partsOrder.findUniqueOrThrow({ where: { id: o.id } });
    const state = chatState(current);
    if (state.finished) throw new OrderError(409, "This order is finished.");
    if (!state.canPost) throw new OrderError(409, "Order chat opens when the payment is complete.");
    await tx.partsOrderMessage.create({ data: { orderId: o.id, senderId: customer ? o.customerId : o.shop.userId, body } });
    await tx.partsOrder.update({ where: { id: o.id }, data: customer ? { customerReadAt: new Date() } : { shopReadAt: new Date() } });
    const message = body.slice(0, 80);
    if (customer) {
      const author = firstName(o.customer.fullName);
      await notify([o.shop.userId], ["New order message", "رسالة جديدة في طلب"], [`${author}: ${message}`, `${author}: ${message}`], tx);
    } else {
      await notify([o.customerId], ["New message from the shop", "رسالة جديدة من المتجر"],
        [`${o.shop.shopName}: ${message}`, `${o.shop.shopNameAr || o.shop.shopName}: ${message}`], tx);
    }
  });
}

// =====================================================================
// Customer
// =====================================================================
router.post("/catalog/orders", ...customer, limits.create, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const o = await placeOrder(me.id, parsePlace(req.body), readCreateKey(req.get("Idempotency-Key")));
    const row = await prisma.partsOrder.findUniqueOrThrow({ where: { id: o.id }, include });
    return res.status(201).json({ success: true, order: forCustomer(row) });
  } catch (e) {
    return send(res, e, "Place order error");
  }
});

router.get("/catalog/orders", ...customer, async (_req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    await expirePayments({ customerId: me.id });
    const rows = await prisma.partsOrder.findMany({ where: { customerId: me.id }, include, orderBy: { updatedAt: "desc" }, take: 100 });
    const unread = await unreadOf(rows.map((r) => r.id), "customer");
    return res.json({ success: true, orders: rows.map((r) => forCustomer(r, unread.get(r.id) ?? 0)) });
  } catch (e) {
    return send(res, e, "My orders error");
  }
});

const myOrder = async (res: any, orderId: string) => {
  const me = res.locals.authUser as { id: string };
  await expirePayments({ id: orderId, customerId: me.id });
  const o = await prisma.partsOrder.findFirst({ where: { id: orderId, customerId: me.id }, include });
  if (!o) throw new OrderError(404, "Order not found.");
  return o;
};

router.get("/parts-orders/payment-options", ...customer, (_req, res) => {
  res.json({ onlineCard: lahzaConfig() !== null });
});

function requireEmptyPaymentBody(body: unknown) {
  if (body !== undefined && (body === null || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length > 0)) {
    throw new OrderError(400, "Online payment amounts are set by the server.");
  }
}

router.post("/parts-orders/:id/pay", ...customer, ...limits.payment, async (req, res) => {
  try {
    requireEmptyPaymentBody(req.body);
    return res.json(await startPayment(res.locals.authUser.id, id(req.params.id)));
  } catch (e) {
    return send(res, e, "Start order payment error");
  }
});

router.post("/parts-orders/:id/pay/confirm", ...customer, ...limits.payment, async (req, res) => {
  try {
    requireEmptyPaymentBody(req.body);
    const orderId = id(req.params.id);
    await confirmCustomerPayment(res.locals.authUser.id, orderId);
    const order = forCustomer(await myOrder(res, orderId));
    return res.json({ order, message: order.paymentStatus === "PAID" ? "Paid" : PAYMENT_NOT_COMPLETED });
  } catch (e) {
    return send(res, e, "Confirm order payment error");
  }
});

router.post("/parts-orders/:id/pay/cash", ...customer, ...limits.payment, async (req, res) => {
  try {
    requireEmptyPaymentBody(req.body);
    const orderId = id(req.params.id);
    await switchToCash(res.locals.authUser.id, orderId);
    return res.json({ order: forCustomer(await myOrder(res, orderId)) });
  } catch (e) {
    return send(res, e, "Switch order payment error");
  }
});

router.get(CALLBACK_PATH, (_req, res) => {
  res.type("text/plain").send("Return to MOTEXA to check your payment. ارجع إلى تطبيق موتكسا للتحقق من الدفع.");
});

router.post("/payments/lahza/webhook", limits.paymentWebhook, express.raw({ type: "application/json", limit: "128kb", inflate: false }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !verifyWebhookSignature(req.body, req.get("x-lahza-signature"))) return res.sendStatus(401);
  let event: { event?: unknown; data?: { reference?: unknown } };
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.sendStatus(400);
  }
  try {
    const reference = event?.data?.reference;
    if (event?.event === "charge.success" && typeof reference === "string" && /^motexa-[a-f0-9-]{36}$/.test(reference)) {
      await confirmReference(reference);
    }
    return res.sendStatus(200);
  } catch {
    // An unprocessed charge should be redelivered. Keep the raw payload out of logs.
    return res.sendStatus(503);
  }
});

router.get("/catalog/orders/:id", ...customer, async (req, res) => {
  try {
    const o = await myOrder(res, id(req.params.id));
    const unread = await unreadOf([o.id], "customer");
    return res.json({ success: true, order: forCustomer(o, unread.get(o.id) ?? 0) });
  } catch (e) {
    return send(res, e, "Order error");
  }
});
router.post("/catalog/orders/:id/cancel", ...customer, limits.cancel, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    await customerCancel(me.id, id(req.params.id), req.body?.reason);
    return res.json({ success: true, order: forCustomer(await myOrder(res, id(req.params.id))) });
  } catch (e) {
    return send(res, e, "Cancel order error");
  }
});
router.get("/catalog/orders/:id/messages", ...customer, async (req, res) => {
  try {
    const o = await myOrder(res, id(req.params.id));
    const unread = await unreadOf([o.id], "customer");
    return res.json({ success: true, ...chatState(o), messages: await chatOf(o.id, o.customerId), unread: unread.get(o.id) ?? 0 });
  } catch (e) {
    return send(res, e, "Order chat error");
  }
});
router.post("/catalog/orders/:id/messages", ...customer, limits.chat, async (req, res) => {
  try {
    const o = await myOrder(res, id(req.params.id));
    await postOrderMessage(o, "customer", chatBody(req.body));
    return res.json({ success: true, messages: await chatOf(o.id, o.customerId) });
  } catch (e) {
    return send(res, e, "Order chat error");
  }
});
router.post("/catalog/orders/:id/read", ...customer, async (req, res) => {
  try {
    const o = await myOrder(res, id(req.params.id));
    await prisma.partsOrder.update({ where: { id: o.id }, data: { customerReadAt: new Date() } });
    return res.json({ success: true });
  } catch (e) {
    return send(res, e, "Order read error");
  }
});

// =====================================================================
// Shop owner
// =====================================================================
const ownOrder = async (res: any, orderId: string) => {
  const me = res.locals.authUser as { id: string };
  const o = await prisma.partsOrder.findFirst({ where: { id: orderId, shop: { userId: me.id }, ...shopVisibleOrders }, include });
  if (!o) throw new OrderError(404, "Order not found.");
  return o;
};

router.get("/parts/me/orders", ...shopSide, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const bucket = typeof req.query.bucket === "string" && BUCKET[req.query.bucket] ? req.query.bucket : "new";
    const where = { shop: { userId: me.id }, ...shopVisibleOrders };
    const [rows, ...counts] = await Promise.all([
      prisma.partsOrder.findMany({ where: { ...where, status: { in: BUCKET[bucket] } }, include, orderBy: { updatedAt: "desc" }, take: 100 }),
      ...Object.values(BUCKET).map((s) => prisma.partsOrder.count({ where: { ...where, status: { in: s } } })),
    ]);
    const unread = await unreadOf(rows.map((r) => r.id), "shop");
    return res.json({
      success: true,
      counts: Object.fromEntries(Object.keys(BUCKET).map((k, i) => [k, counts[i]])),
      orders: rows.map((r) => forShop(r, unread.get(r.id) ?? 0)),
    });
  } catch (e) {
    return send(res, e, "Shop orders error");
  }
});
router.get("/parts/me/orders/:id", ...shopSide, async (req, res) => {
  try {
    const o = await ownOrder(res, id(req.params.id));
    const unread = await unreadOf([o.id], "shop");
    return res.json({ success: true, order: forShop(o, unread.get(o.id) ?? 0) });
  } catch (e) {
    return send(res, e, "Shop order error");
  }
});
router.post("/parts/me/orders/:id/status", ...shopSide, limits.cancel, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const to = req.body?.to;
    if (!ORDER_STATUSES.includes(to)) return res.status(400).json({ success: false, message: "Unknown status." });
    await shopMove(me.id, id(req.params.id), to, req.body?.reason);
    return res.json({ success: true, order: forShop(await ownOrder(res, id(req.params.id))) });
  } catch (e) {
    return send(res, e, "Order status error");
  }
});
router.post("/parts/me/orders/:id/location", ...shopSide, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    await courierPing(me.id, id(req.params.id), req.body?.lat, req.body?.lng);
    return res.json({ success: true });
  } catch (e) {
    return send(res, e, "Courier location error");
  }
});
router.get("/parts/me/orders/:id/messages", ...shopSide, async (req, res) => {
  try {
    const o = await ownOrder(res, id(req.params.id));
    const unread = await unreadOf([o.id], "shop");
    return res.json({ success: true, ...chatState(o), messages: await chatOf(o.id, o.customerId), unread: unread.get(o.id) ?? 0 });
  } catch (e) {
    return send(res, e, "Order chat error");
  }
});
router.post("/parts/me/orders/:id/messages", ...shopSide, limits.chat, async (req, res) => {
  try {
    const o = await ownOrder(res, id(req.params.id));
    await postOrderMessage(o, "shop", chatBody(req.body));
    return res.json({ success: true, messages: await chatOf(o.id, o.customerId) });
  } catch (e) {
    return send(res, e, "Order chat error");
  }
});
router.post("/parts/me/orders/:id/read", ...shopSide, async (req, res) => {
  try {
    const o = await ownOrder(res, id(req.params.id));
    await prisma.partsOrder.update({ where: { id: o.id }, data: { shopReadAt: new Date() } });
    return res.json({ success: true });
  } catch (e) {
    return send(res, e, "Order read error");
  }
});

// delivery settings: on/off, fee (null = agreed with the customer), area note
router.get("/parts/me/delivery", ...shopSide, async (_req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const s = await prisma.partsShopProfile.findUnique({ where: { userId: me.id }, select: { deliveryEnabled: true, deliveryFee: true, deliveryAreaNote: true } });
    if (!s) throw new OrderError(404, "No parts shop is linked to this account.");
    return res.json({ success: true, delivery: { enabled: s.deliveryEnabled, fee: num(s.deliveryFee), areaNote: s.deliveryAreaNote } });
  } catch (e) {
    return send(res, e, "Delivery settings error");
  }
});
router.put("/parts/me/delivery", ...shopSide, requireApprovedProvider, async (req, res) => {
  try {
    const me = res.locals.authUser as { id: string };
    const b = req.body ?? {};
    if (typeof b.enabled !== "boolean") throw new OrderError(400, "enabled must be true or false.");
    const fee = b.fee === null || b.fee === undefined || b.fee === "" ? null : Number(b.fee);
    if (fee !== null && (!Number.isFinite(fee) || fee < 0 || fee > 10_000)) throw new OrderError(400, "The delivery fee must be a number from 0 to 10000, or empty (agreed with the customer).");
    const areaNote = typeof b.areaNote === "string" && b.areaNote.trim() ? b.areaNote.trim().slice(0, 300) : null;
    const s = await prisma.partsShopProfile.update({
      where: { userId: me.id },
      data: { deliveryEnabled: b.enabled, deliveryFee: fee === null ? null : Math.round(fee * 100) / 100, deliveryAreaNote: areaNote },
      select: { deliveryEnabled: true, deliveryFee: true, deliveryAreaNote: true },
    });
    return res.json({ success: true, delivery: { enabled: s.deliveryEnabled, fee: num(s.deliveryFee), areaNote: s.deliveryAreaNote } });
  } catch (e) {
    return send(res, e, "Delivery settings error");
  }
});

// =====================================================================
// Parts admins
// =====================================================================
router.get("/parts/admin/orders", ...admin, async (req, res) => {
  try {
    await expirePayments();
    const status = typeof req.query.status === "string" && ORDER_STATUSES.includes(req.query.status as OrderStatus) ? (req.query.status as OrderStatus) : null;
    const paymentStatus = req.query.paymentStatus;
    const validPayment = paymentStatus === "NOT_REQUIRED" || paymentStatus === "PENDING" || paymentStatus === "PAID" || paymentStatus === "FAILED" || paymentStatus === "REFUND_PENDING" || paymentStatus === "REFUNDED";
    const where: Prisma.PartsOrderWhereInput = { ...(status ? { status } : {}), ...(validPayment ? { paymentStatus } : {}) };
    if (paymentStatus === "REFUND_PENDING" || paymentStatus === "REFUNDED") {
      delete where.paymentStatus;
      where.onlinePayment = { status: paymentStatus };
    }
    const rows = await prisma.partsOrder.findMany({ where, include, orderBy: { updatedAt: "desc" }, take: 200 });
    return res.json({ success: true, orders: rows.map(forAdmin) });
  } catch (e) {
    return send(res, e, "Admin orders error");
  }
});
router.get("/parts/admin/orders/active-deliveries", ...admin, async (_req, res) => {
  try {
    const rows = await prisma.partsOrder.findMany({ where: { status: "OUT_FOR_DELIVERY" }, include, orderBy: { outAt: "desc" }, take: 200 });
    return res.json({ success: true, orders: rows.map(forAdmin) });
  } catch (e) {
    return send(res, e, "Active deliveries error");
  }
});
router.get("/parts/admin/orders/:id", ...admin, async (req, res) => {
  try {
    const orderId = id(req.params.id);
    await expirePayments({ id: orderId });
    const o = await prisma.partsOrder.findUnique({ where: { id: orderId }, include });
    if (!o) throw new OrderError(404, "Order not found.");
    return res.json({ success: true, order: forAdmin(o), messages: await chatOf(o.id, o.customerId) });
  } catch (e) {
    return send(res, e, "Admin order error");
  }
});

router.post("/parts/admin/orders/:id/cancel", ...admin, limits.cancel, json, async (req, res) => {
  try {
    const orderId = id(req.params.id);
    await adminCancelOrder(res.locals.authUser.id, orderId, req.body?.reason);
    const order = await prisma.partsOrder.findUniqueOrThrow({ where: { id: orderId }, include });
    return res.json({ success: true, order: forAdmin(order) });
  } catch (e) {
    return send(res, e, "Admin order cancellation error");
  }
});

router.post("/parts/admin/orders/:id/refund/retry", ...admin, ...limits.payment, async (req, res) => {
  try {
    const orderId = id(req.params.id);
    await reconcileRefund(orderId, res.locals.authUser.id);
    const order = await prisma.partsOrder.findUnique({ where: { id: orderId }, include });
    if (!order) throw new OrderError(404, "Order not found.");
    return res.json({ success: true, order: forAdmin(order) });
  } catch (e) {
    return send(res, e, "Admin refund retry error");
  }
});

export default router;
