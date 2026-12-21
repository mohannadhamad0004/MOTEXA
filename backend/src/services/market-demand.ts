import { createHmac, randomUUID } from "node:crypto";
import { categoryFamily, isProductCategory, PRODUCT_CATEGORY_KEYS } from "../catalogCategories.js";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { fitWhere } from "./fitment.js";
import { isPartCode, knownPartName, positiveRequest, suggestDemandPart, unsupportedPart } from "./parts-search-intent.js";

type Topic = { category: string; make: string; model: string; year: number };
type Opportunity = Topic & { searches: number; missed: number };
const DAY = 86_400_000;
export const MIN_CUSTOMERS = 3;
export function demandDates(now: Date) {
  const day = new Date(Math.floor(now.getTime() / DAY) * DAY);
  return { day, since: new Date(day.getTime() - 29 * DAY) };
}

// The same customer can count once per topic per UTC day. No identifier is shared between topics.
export function topicKey(customer: string, topic: Topic, key: string) {
  return createHmac("sha256", key).update(JSON.stringify([
    "parts-demand-v1", customer, topic.category, topic.make, topic.model, topic.year,
  ])).digest("hex");
}

export async function demandCategory(q: unknown, classify = suggestDemandPart) {
  if (typeof q !== "string" || q.length > 100 || /[@:<>]|\p{N}{5}/u.test(q)) return null;
  const text = positiveRequest(q.replace(/\s+/g, " ").trim());
  if (text.length < 2 || !/\p{L}/u.test(text) || isPartCode(text) || unsupportedPart(text)) return null;
  const known = knownPartName(text);
  if (known) return isProductCategory(known.category) ? known.category : null;
  const match = await classify(text);
  return match && isProductCategory(match.category) ? match.category : null;
}

// Only canonical catalog labels are persisted. The client can't submit counts, customer IDs or stock.
export async function demandVehicle(db: PrismaClient, value: unknown) {
  if (value == null) return { make: "", model: "", year: 0 };
  if (typeof value !== "object") return null;
  const { make, model, year } = value as Record<string, unknown>;
  if (typeof make !== "string" || !make || make.length > 60 ||
      typeof model !== "string" || !model || model.length > 60 ||
      typeof year !== "number" || !Number.isInteger(year)) return null;
  const v = await db.vehicle.findFirst({ where: { make, model, isActive: true },
    select: { make: true, model: true, yearFrom: true, yearTo: true } });
  if (!v || (year !== 0 && (year < v.yearFrom || year > Math.min(v.yearTo, new Date().getFullYear() + 1)))) return null;
  return { make: v.make, model: v.model, year };
}

function available(db: PrismaClient, visible: Prisma.PartsProductWhereInput, topic: Topic) {
  return db.partsProduct.findFirst({
    where: { ...visible, category: topic.category, stock: { gt: db.partsProduct.fields.reservedStock },
      ...(topic.make ? fitWhere({ ...topic, year: topic.year || null }) : {}) },
    select: { id: true },
  });
}

// One cleanup transaction per UTC day and database, shared by concurrent submissions.
// Overlapping workers may race, but only the transaction deleting rows writes an audit.
const cleanups = new WeakMap<PrismaClient, { since: number; work: Promise<void> }>();
function expireOldDemand(db: PrismaClient, since: Date) {
  const prior = cleanups.get(db);
  if (prior && prior.since >= since.getTime()) return prior.work;
  const work = db.$transaction(async tx => {
    const expired = await tx.partsDemand.deleteMany({ where: { day: { lt: since } } });
    if (expired.count) await tx.auditLog.create({ data: { action: "PARTS_DEMAND_EXPIRED", details: { count: expired.count } } });
  }).catch(error => {
    if (cleanups.get(db)?.work === work) cleanups.delete(db);
    throw error;
  });
  cleanups.set(db, { since: since.getTime(), work });
  return work;
}

export async function recordDemand(db: PrismaClient, visible: Prisma.PartsProductWhereInput, customer: string, topic: Topic) {
  const { day, since } = demandDates(new Date());
  const topicCustomer = topicKey(customer, topic, process.env.JWT_SECRET!);
  await expireOldDemand(db, since);
  const missing = !await available(db, visible, topic);
  return db.$transaction(async tx => {
    const id = randomUUID();
    const added = await tx.partsDemand.createMany({
      data: [{ id, day, topicCustomer, ...topic, missing }], skipDuplicates: true,
    });
    if (added.count) await tx.auditLog.create({ data: { action: "PARTS_DEMAND_RECORDED", targetId: id } });
    return added.count === 1;
  });
}

// Count daily searches, but require distinct unsuccessful shoppers before releasing a group.
export async function marketOpportunities(db: PrismaClient, visible: Prisma.PartsProductWhereInput, specialties: string[]) {
  const categories = specialties.length ? specialties.flatMap(categoryFamily) : [...PRODUCT_CATEGORY_KEYS];
  const { since, day } = demandDates(new Date());
  const rows = await db.$queryRaw<Opportunity[]>`
    SELECT category, make, model, year, COUNT(*)::int AS searches,
      (COUNT(*) FILTER (WHERE missing))::int AS missed
    FROM "PartsDemand"
    WHERE day BETWEEN ${since} AND ${day} AND category = ANY(${categories}::text[])
    GROUP BY category, make, model, year
    HAVING COUNT(DISTINCT "topicCustomer") FILTER (WHERE missing) >= ${MIN_CUSTOMERS}
    ORDER BY missed DESC, searches DESC, category, make, model, year LIMIT 10`;
  return Promise.all(rows.map(async row => ({
    ...row, inStockNow: !!await available(db, visible, row),
  })));
}
