import { randomUUID } from "node:crypto";
import type { PartsOrder, PartsOrderPayment, Prisma } from "../generated/prisma/client.js";
import { prisma } from "../prisma.js";
import { ORDER_PLACED_LINE, OrderError, notifyNewOrder } from "./parts-order-shared.js";
import * as lahza from "./payments/lahza.js";

const PAYMENT_WINDOW = 30 * 60_000;
const RECHECK_WINDOW = 72 * 60 * 60_000;
const CHECK_INTERVAL = 60_000;
const REFUND_RETRY_DELAY = 5 * CHECK_INTERVAL;
export const MAX_AUTOMATIC_REFUND_RETRIES = 3;
export const PAYMENT_NOT_COMPLETED = "Payment not completed";
const WAITING = ["PENDING", "FAILED"] as const;

type Tx = Prisma.TransactionClient;
const paymentInclude = {
  onlinePayment: true,
  customer: { select: { email: true } },
  shop: { select: { userId: true } },
  _count: { select: { items: true } },
} satisfies Prisma.PartsOrderInclude;

function cutoff() { return new Date(Date.now() - PAYMENT_WINDOW); }
function addCheck(at = CHECK_INTERVAL) { return new Date(Date.now() + at); }
function canPay(o: PartsOrder) {
  return o.payment === "ONLINE_CARD" && o.status === "PLACED" && o.onlinePaidAt === null && o.createdAt > cutoff();
}

async function lockOrder(tx: Tx, orderId: string, customerId?: string) {
  await tx.$queryRaw`SELECT "id" FROM "PartsOrder" WHERE "id" = ${orderId} FOR UPDATE`;
  const order = await tx.partsOrder.findFirst({ where: { id: orderId, customerId }, include: paymentInclude });
  if (!order) throw new OrderError(404, "Order not found.");
  return order;
}

export function newPayment(total: number, config: ReturnType<typeof lahza.requireLahza>) {
  const amountMinor = Math.round(total * 100);
  if (!Number.isInteger(amountMinor) || amountMinor <= 0 || amountMinor > 2147483647) {
    throw new OrderError(400, "This order total is unavailable for online payment.");
  }
  return { reference: `motexa-${randomUUID()}`, amountMinor, currency: config.currency, mode: config.mode };
}

export async function startPayment(customerId: string, orderId: string) {
  const config = lahza.requireLahza();
  await expirePayments({ id: orderId, customerId });
  return prisma.$transaction(async (tx) => {
    const o = await lockOrder(tx, orderId, customerId);
    const p = o.onlinePayment;
    if (!p || !canPay(o) || o.paymentStatus !== "PENDING") throw new OrderError(409, PAYMENT_NOT_COMPLETED);
    if (p.mode !== config.mode) throw new OrderError(503, "Online card payment is unavailable.");
    const callbackUrl = p.callbackUrl ?? lahza.callbackAddress();
    let authorizationUrl = p.authorizationUrl;
    if (!authorizationUrl) {
      authorizationUrl = await lahza.initialize(config, { ...p, email: o.customer.email, callbackUrl });
      await tx.partsOrderPayment.update({ where: { id: p.id }, data: { authorizationUrl, callbackUrl, nextCheckAt: addCheck() } });
      await tx.auditLog.create({ data: { actorId: customerId, action: "PARTS_PAYMENT_INITIALIZED", targetId: o.id } });
    }
    return { authorizationUrl, reference: p.reference, callbackUrl, closeUrl: lahza.CLOSE_URL };
  }, { timeout: 10_000 });
}

export async function confirmCustomerPayment(customerId: string, orderId: string) {
  const o = await prisma.partsOrder.findFirst({ where: { id: orderId, customerId }, include: { onlinePayment: true } });
  if (!o) throw new OrderError(404, "Order not found.");
  if (o.onlinePayment?.authorizationUrl) await confirmReference(o.onlinePayment.reference);
  await expirePayments({ id: orderId, customerId });
}

export async function confirmReference(reference: string) {
  const p = await prisma.partsOrderPayment.findUnique({ where: { reference } });
  if (!p || !WAITING.some((status) => p.status === status) || !p.authorizationUrl) return;
  const config = lahza.requireLahza();
  if (p.mode !== config.mode) throw new OrderError(503, "Online card payment is unavailable.");
  const result = await lahza.verify(config, reference);
  if (!result) return;

  const needsRefund = await prisma.$transaction(async (tx) => {
    const o = await lockOrder(tx, p.orderId);
    const current = o.onlinePayment;
    if (!current || !WAITING.some((status) => current.status === status)) return false;
    const mismatch = [
      result.amount !== p.amountMinor || result.amount !== Math.round(Number(o.total) * 100) ? "amount" : null,
      result.currency !== p.currency ? "currency" : null,
      result.reference !== p.reference ? "reference" : null,
      result.domain !== config.mode && !result.verifiedWithTestKeyOnly ? "mode" : null,
    ].filter((field): field is string => field !== null);
    const verificationDetails = { reference: p.reference, mismatch, expectedAmount: p.amountMinor, expectedCurrency: p.currency,
      actualAmount: result.amount, actualCurrency: result.currency, actualReference: result.reference, actualMode: result.domain,
      chargeStatus: result.status };
    if (result.status !== "success") {
      // Repeated polling of the same provider response should leave one audit entry.
      const last = current.rawVerify;
      const repeated = last !== null && typeof last === "object" && !Array.isArray(last) &&
        Object.entries(result).every(([field, value]) => last[field] === value);
      if (mismatch.length && !repeated) {
        await tx.partsOrderPayment.update({ where: { id: p.id }, data: { rawVerify: result } });
        await tx.auditLog.create({ data: { actorId: null, targetId: o.id,
          action: "PARTS_PAYMENT_VERIFY_MISMATCH", details: verificationDetails } });
      }
      return false;
    }
    const apply = mismatch.length === 0 && canPay(o);
    const now = new Date();
    const paidAt = result.paid_at && Number.isFinite(Date.parse(result.paid_at)) ? new Date(result.paid_at) : now;
    const status = apply ? "PAID" : "REFUND_PENDING";
    await tx.partsOrderPayment.update({ where: { id: p.id }, data: {
      status, rawVerify: result, providerTxnId: result.id, paidAt, nextCheckAt: apply ? null : now,
      refundReference: result.reference ?? p.reference, refundAmountMinor: result.amount, refundCurrency: result.currency,
    } });
    if (o.payment === "ONLINE_CARD") {
      await tx.partsOrder.update({ where: { id: o.id }, data: { paymentStatus: status, ...(apply ? { onlinePaidAt: now } : {}) } });
    }
    if (apply) {
      await tx.partsOrderMessage.create({ data: { orderId: o.id, body: ORDER_PLACED_LINE } });
      await notifyNewOrder(o.shop.userId, o._count.items, tx);
    }
    await tx.auditLog.create({ data: {
      actorId: null, targetId: o.id,
      action: apply ? "PARTS_PAYMENT_PAID" : mismatch.length ? "PARTS_PAYMENT_VERIFY_MISMATCH" : "PARTS_PAYMENT_LATE_CHARGE",
      details: verificationDetails,
    } });
    return !apply;
  });
  if (needsRefund) await reconcileRefund(p.orderId);
}

/** Record the obligation in the same transaction as the order cancellation. */
export async function queueRefund(tx: Tx, orderId: string) {
  await tx.partsOrderPayment.update({ where: { orderId }, data: { status: "REFUND_PENDING", nextCheckAt: new Date() } });
  await tx.partsOrder.update({ where: { id: orderId }, data: { paymentStatus: "REFUND_PENDING" } });
  await tx.auditLog.create({ data: { actorId: null, targetId: orderId, action: "PARTS_PAYMENT_REFUND_PENDING" } });
}

async function refundSettled(p: PartsOrderPayment, actorId: string | null) {
  await prisma.$transaction(async (tx) => {
    const o = await lockOrder(tx, p.orderId);
    if (o.onlinePayment?.status !== "REFUND_PENDING") return;
    await tx.partsOrderPayment.update({ where: { id: p.id }, data: { status: "REFUNDED", refundedAt: new Date(), nextCheckAt: null, refundSubmission: "EXISTS", refundLastError: null } });
    if (o.payment === "ONLINE_CARD") await tx.partsOrder.update({ where: { id: o.id }, data: { paymentStatus: "REFUNDED" } });
    await tx.auditLog.create({ data: { actorId, targetId: o.id, action: "PARTS_PAYMENT_REFUNDED" } });
  });
}

export async function reconcileRefund(orderId: string, actorId: string | null = null) {
  const p = await prisma.partsOrderPayment.findUnique({ where: { orderId } });
  if (!p || p.status !== "REFUND_PENDING") return;
  const config = lahza.lahzaConfig();
  if (!config || p.mode !== config.mode) {
    if (actorId) throw new OrderError(503, "Online card payment is unavailable.");
    return;
  }
  const reference = p.refundReference ?? p.reference;
  const transaction = p.providerTxnId ?? (reference === p.reference ? p.reference : null);
  if (!transaction) {
    if (actorId) throw new OrderError(409, "The refund transaction could not be verified.");
    return;
  }
  const input = { transaction, reference, amountMinor: p.refundAmountMinor, currency: p.refundCurrency };
  const unchanged = { id: p.id, status: "REFUND_PENDING" as const, refundAttemptCount: p.refundAttemptCount,
    refundSubmission: p.refundSubmission, refundRequestedAt: p.refundRequestedAt };
  const auditCheck = async (result: string) => {
    if (actorId) await prisma.auditLog.create({ data: {
      actorId, targetId: orderId, action: "PARTS_PAYMENT_REFUND_CHECKED", details: { result },
    } });
  };

  const lookup = await lahza.findRefund(config, input).catch(() => null);
  if (!lookup) {
    await auditCheck("LOOKUP_UNAVAILABLE");
    if (actorId) throw new OrderError(502, "Lahza could not complete the payment request. Try again.");
    return;
  }
  if (lookup.exists) {
    if (lookup.result?.processed) {
      await refundSettled(p, actorId);
    } else {
      await prisma.partsOrderPayment.updateMany({ where: unchanged, data: {
        refundSubmission: "EXISTS",
        refundLastError: lookup.result?.failed ? "Lahza reports that the refund failed."
          : lookup.result ? null : "Lahza lists a refund, but its details could not be verified.",
        nextCheckAt: addCheck(REFUND_RETRY_DELAY),
      } });
    }
    await auditCheck(lookup.result?.processed ? "PROCESSED" : "REFUND_EXISTS");
    return;
  }

  const isRetry = p.refundRequestedAt !== null;
  const automaticRetry = isRetry && actorId === null;
  const canSubmit = p.refundSubmission === "REJECTED" || (!isRetry && p.refundSubmission === null);
  if (!canSubmit) {
    await auditCheck("SUBMISSION_UNCONFIRMED");
    return;
  }
  if (automaticRetry && p.refundAutoRetries >= MAX_AUTOMATIC_REFUND_RETRIES) return;
  if (p.refundRequestedAt && Date.now() - p.refundRequestedAt.getTime() < REFUND_RETRY_DELAY) {
    await auditCheck("RETRY_WAIT");
    return;
  }

  // Claim durably before the network call. A crash or an ambiguous response leaves the claim in UNKNOWN.
  const attempt = p.refundAttemptCount + 1;
  const autoRetries = p.refundAutoRetries + (automaticRetry ? 1 : 0);
  const claimed = await prisma.$transaction(async (tx) => {
    const claim = await tx.partsOrderPayment.updateMany({ where: unchanged, data: {
      refundRequestedAt: new Date(), refundSubmission: "UNKNOWN", refundAttemptCount: attempt,
      refundAutoRetries: autoRetries, nextCheckAt: addCheck(REFUND_RETRY_DELAY),
    } });
    if (claim.count) await tx.auditLog.create({ data: { actorId, targetId: orderId,
      action: "PARTS_PAYMENT_REFUND_ATTEMPTED", details: { attempt, result: "SUBMITTING" },
    } });
    return claim.count > 0;
  });
  if (!claimed) {
    await auditCheck("CONCURRENT_ATTEMPT");
    return;
  }

  const verified = p.rawVerify;
  const refundTarget = verified && typeof verified === "object" && !Array.isArray(verified) && verified.reference === p.reference
    ? p.reference : transaction;
  const { outcome, result, message, httpStatus } = await lahza.refund(config, input, refundTarget);
  const lastError = outcome === "REJECTED" ? message ?? `Lahza rejected the refund (HTTP ${httpStatus}).`
    : outcome === "UNKNOWN" ? message ?? "Lahza did not confirm the refund submission."
    : result?.failed ? message ?? "Lahza reports that the refund failed."
    : !result ? "Lahza accepted the request, but its refund details could not be verified." : null;
  await prisma.$transaction(async (tx) => {
    await tx.partsOrderPayment.updateMany({ where: { id: p.id, status: "REFUND_PENDING", refundAttemptCount: attempt, refundSubmission: "UNKNOWN" },
      data: {
        refundSubmission: outcome, refundLastError: lastError,
        ...(p.providerTxnId === null && result?.transactionId ? { providerTxnId: result.transactionId } : {}),
        nextCheckAt: outcome === "REJECTED" && autoRetries >= MAX_AUTOMATIC_REFUND_RETRIES ? null : addCheck(REFUND_RETRY_DELAY),
      },
    });
    await tx.auditLog.create({ data: { actorId, targetId: orderId,
      action: lastError ? "PARTS_PAYMENT_REFUND_FAILED" : "PARTS_PAYMENT_REFUND_SUBMITTED",
      details: { attempt, result: result?.processed ? "PROCESSED" : outcome, httpStatus, message },
    } });
  });
  if (result?.processed) await refundSettled(p, actorId);
}

export async function switchToCash(customerId: string, orderId: string) {
  await confirmCustomerPayment(customerId, orderId);
  return prisma.$transaction(async (tx) => {
    const o = await lockOrder(tx, orderId, customerId);
    if (o.payment !== "ONLINE_CARD" && o.onlinePayment) return o;
    if (!canPay(o)) throw new OrderError(409, "This order can no longer switch to cash.");
    const payment = o.fulfilment === "DELIVERY" ? "CASH_ON_DELIVERY" : "PAY_AT_SHOP";
    const updated = await tx.partsOrder.update({ where: { id: o.id }, data: { payment, paymentStatus: "NOT_REQUIRED" } });
    await tx.partsOrderMessage.create({ data: { orderId: o.id, body: ORDER_PLACED_LINE } });
    await notifyNewOrder(o.shop.userId, o._count.items, tx);
    await tx.auditLog.create({ data: { actorId: customerId, targetId: o.id, action: "PARTS_PAYMENT_SWITCHED_TO_CASH" } });
    return updated;
  });
}

export async function expirePayments(scope: { id?: string; customerId?: string } = {}) {
  const where = { ...scope, payment: "ONLINE_CARD", status: "PLACED", onlinePaidAt: null, createdAt: { lte: cutoff() } } as const;
  const rows = await prisma.partsOrder.findMany({ where, select: { id: true }, take: 100 });
  for (const { id } of rows) await prisma.$transaction(async (tx) => {
    const expired = await tx.partsOrder.updateMany({ where: { ...where, id }, data: {
      status: "CANCELLED", cancelledAt: new Date(), cancelledBy: "SYSTEM", cancelReason: PAYMENT_NOT_COMPLETED,
    } });
    if (!expired.count) return;
    await tx.partsOrder.updateMany({ where: { id, paymentStatus: "PENDING" }, data: { paymentStatus: "FAILED" } });
    await tx.partsOrderPayment.updateMany({ where: { orderId: id, status: "PENDING" }, data: { status: "FAILED" } });
    await tx.partsOrderMessage.create({ data: { orderId: id, body: `${PAYMENT_NOT_COMPLETED}||لم يكتمل الدفع` } });
    await tx.auditLog.create({ data: { actorId: null, targetId: id, action: "PARTS_PAYMENT_EXPIRED" } });
  });
}

export function startPaymentSweeper() {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await expirePayments();
      const config = lahza.lahzaConfig();
      if (!config) return;
      const rows = await prisma.partsOrderPayment.findMany({ where: { mode: config.mode, nextCheckAt: { lte: new Date() } },
        orderBy: { nextCheckAt: "asc" }, take: 10 });
      for (const p of rows) {
        const wasRefund = p.status === "REFUND_PENDING";
        const withinWindow = Date.now() - (p.refundRequestedAt ?? p.createdAt).getTime() < RECHECK_WINDOW;
        const claimed = await prisma.partsOrderPayment.updateMany({ where: { id: p.id, nextCheckAt: p.nextCheckAt, status: p.status },
          data: { nextCheckAt: wasRefund ? addCheck(withinWindow || p.refundSubmission === "REJECTED" ? REFUND_RETRY_DELAY : 6 * 60 * CHECK_INTERVAL)
            : withinWindow ? addCheck() : null } });
        if (!claimed.count) continue;
        if (wasRefund) await reconcileRefund(p.orderId).catch(() => {});
        else await confirmReference(p.reference).catch(() => {});
      }
    } catch {
      console.error("Parts payment sweep failed.");
    } finally {
      running = false;
    }
  }, CHECK_INTERVAL);
  timer.unref();
}
