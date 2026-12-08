import { createHmac, timingSafeEqual } from "node:crypto";
import { OrderError } from "../parts-order-shared.js";

const API = "https://api.lahza.io";
export const CLOSE_URL = `${API}/close`;
export const CALLBACK_PATH = "/payments/lahza/callback";
export const CALLBACK_URL = `https://motexa.test/api${CALLBACK_PATH}`;

export function callbackAddress() {
  const url = URL.parse(process.env.LAHZA_CALLBACK_URL?.trim() || CALLBACK_URL);
  if (url?.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new OrderError(503, "Online card payment is unavailable.");
  }
  return url.href;
}

export function lahzaConfig() {
  const key = process.env.LAHZA_SECRET_KEY?.trim() ?? "";
  const mode = key.match(/^sk_(test|live)_.+/)?.[1];
  // Parts-order prices are denominated in ILS.
  const currency = process.env.LAHZA_CURRENCY?.trim() || "ILS";
  return mode && currency === "ILS" ? { key, mode, currency } : null;
}

export function requireLahza() {
  const config = lahzaConfig();
  if (!config) throw new OrderError(503, "Online card payment is unavailable.");
  return config;
}

type Config = ReturnType<typeof requireLahza>;
type ResponseData = Record<string, unknown>;
const record = (value: unknown): ResponseData | null =>
  value && typeof value === "object" && !Array.isArray(value) ? value as ResponseData : null;

async function responseFor(config: Config, path: string, body?: object) {
  return fetch(`${API}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${config.key}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
}

async function request(config: Config, path: string, body?: object, allowMissing = false) {
  try {
    const response = await responseFor(config, path, body);
    if (allowMissing && response.status === 404) return null;
    const json = record(await response.json());
    if (response.ok && json?.status === true) return json.data;
  } catch {
    // Provider responses and transport errors are kept out of application logs.
  }
  throw new OrderError(502, "Lahza could not complete the payment request. Try again.");
}

export async function initialize(config: Config, input: {
  email: string; amountMinor: number; currency: string; reference: string; callbackUrl: string;
}) {
  const data = record(await request(config, "/transaction/initialize", {
    email: input.email,
    amount: String(input.amountMinor),
    currency: input.currency,
    reference: input.reference,
    callback_url: input.callbackUrl,
    channels: ["card"],
  }));
  const url = typeof data?.authorization_url === "string" ? URL.parse(data.authorization_url) : null;
  if (data?.reference !== input.reference || url?.origin !== "https://checkout.lahza.io" || url.username || url.password) {
    throw new OrderError(502, "Lahza could not open the card checkout. Try again.");
  }
  return url.href;
}

const asString = (v: unknown) => typeof v === "string" && v.length <= 200 ? v : null;
const asId = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? String(v) :
  typeof v === "string" && /^[A-Za-z0-9.=-]{1,200}$/.test(v) ? v : null;
function asAmount(value: unknown) {
  const amount = typeof value === "string" && /^[1-9][0-9]{0,9}$/.test(value) ? Number(value) : value;
  return typeof amount === "number" && Number.isInteger(amount) && amount > 0 && amount <= 2147483647 ? amount : null;
}

export async function verify(config: Config, reference: string) {
  const data = record(await request(config, `/transaction/verify/${encodeURIComponent(reference)}`, undefined, true));
  if (!data) return null;
  // Keep the verification fields used for reconciliation. Lahza also returns card authorization and customer data.
  return {
    id: asId(data.id), domain: asString(data.domain), status: asString(data.status), reference: asString(data.reference),
    verifiedWithTestKeyOnly: data.domain === undefined && config.mode === "test",
    amount: asAmount(data.amount), currency: asString(data.currency), paid_at: asString(data.paid_at ?? data.paidAt),
  };
}

type RefundInput = { transaction: string; reference: string; amountMinor: number | null; currency: string | null };
function refundResult(data: ResponseData | null, config: Config, input: RefundInput, filteredByReference = false) {
  if (!data) return null;
  const transaction = record(data.transaction);
  const id = asId(transaction ? transaction.id : data.transaction);
  const reference = transaction && asString(transaction.reference);
  // List Refunds filters by transaction reference but can return only its numeric ID.
  // Use that filter only when Verify supplied no ID and the row supplies no reference.
  const scopedNumericId = filteredByReference && input.transaction === input.reference &&
    !transaction && id !== null && /^[1-9][0-9]*$/.test(id);
  if (data.domain !== config.mode || (input.amountMinor !== null && asAmount(data.amount) !== input.amountMinor) ||
      (input.currency !== null && data.currency !== input.currency) ||
      (id !== input.transaction && reference !== input.transaction && !scopedNumericId)) return null;
  if (input.amountMinor === null && data.fully_deducted !== true && data.fully_deducted !== 1) return null;
  return { transactionId: id, processed: data.status === "processed", failed: data.status === "failed" };
}

export async function refund(config: Config, input: RefundInput, transaction: string) {
  try {
    // Omitting amount requests the full original charge.
    const response = await responseFor(config, "/refund", { transaction, currency: input.currency ?? config.currency });
    const json = record(await response.json());
    const message = publicRefundMessage(config, json?.message);
    if (response.ok && json?.status === true) {
      const result = refundResult(record(json.data), config, input);
      return { outcome: "EXISTS" as const, result, message, httpStatus: response.status };
    }
    // Timeouts and conflicts can represent an already accepted submission.
    if (response.status >= 400 && response.status < 500 && ![408, 409, 425].includes(response.status) && json?.status === false) {
      return { outcome: "REJECTED" as const, result: null, message, httpStatus: response.status };
    }
    return { outcome: "UNKNOWN" as const, result: null, message, httpStatus: response.status };
  } catch {
    return { outcome: "UNKNOWN" as const, result: null, message: null, httpStatus: null };
  }
}

function publicRefundMessage(config: Config, value: unknown) {
  if (typeof value !== "string") return null;
  return value.replaceAll(config.key, "[redacted]")
    .replace(/\b(?:Bearer\s+\S+|(?:sk|pk)_(?:test|live)_\S+)\b/gi, "[redacted]")
    .replace(/[\s\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 240) || null;
}

export async function findRefund(config: Config, input: RefundInput) {
  const response = await responseFor(config, `/refund?reference=${encodeURIComponent(input.reference)}`);
  const json = record(await response.json());
  if (!response.ok || json?.status !== true || !Array.isArray(json.data)) throw new Error("Refund lookup unavailable.");
  const meta = record(json.meta);
  // Any returned row blocks a new submission, even if we cannot verify a full refund from it.
  if (json.data.length) return {
    exists: true,
    result: json.data.map((row) => refundResult(record(row), config, input, true)).find((result) => result?.processed)
      ?? refundResult(record(json.data[0]), config, input, true),
  };
  if (meta && (Number(meta.total ?? 0) !== 0 || Number(meta.pageCount ?? 0) > 1)) throw new Error("Incomplete refund lookup.");
  return { exists: false, result: null };
}

export function verifyWebhookSignature(body: Buffer, signature: string | undefined) {
  const config = lahzaConfig();
  if (!config || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", config.key).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
