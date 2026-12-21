import { askPartsModel } from "./parts-ai.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { demandDates } from "./market-demand.js";

type Stock = { id: string; name: string; stock: number; reservedStock: number; createdAt: Date };
type Sale = { orderId: string; quantity: number; order: { completedAt: Date | null } };

// A transparent trailing sales rate. Do not extrapolate from a launch or a single bulk sale.
export function estimateStock(product: Stock, lines: Sale[], since: Date) {
  const orders = new Set(lines.map(line => line.orderId));
  const days = new Set(lines.map(line => line.order.completedAt?.toISOString().slice(0, 10)));
  return forecast(product, since, lines.reduce((sum, line) => sum + line.quantity, 0), orders.size, days.size);
}

function forecast(product: Stock, since: Date, sold: number, orders: number, days: number) {
  const available = Math.max(0, product.stock - product.reservedStock);
  const reliable = product.createdAt <= since && orders >= 3 && days >= 2 && sold > 0;
  const daysLeft = reliable ? Math.ceil(available * 30 / sold) : null;
  const reorder = reliable ? Math.max(0, Math.ceil(sold * 14 / 30) - available) : null;
  return { id: product.id, name: product.name, available, sold, daysLeft, reorder };
}

export async function shopInventory(db: PrismaClient, shopId: string) {
  const now = new Date();
  const { since } = demandDates(now);
  // Aggregate before transferring data. A busy shop returns one row per visible
  // product, even if its orders contain thousands of separate lines. Completed
  // timestamps in this schema are UTC timestamp-without-time-zone values.
  const products = await db.$queryRaw<(Stock & { sold: number; orders: number; days: number })[]>`
    SELECT p.id, p.name, p.stock, p."reservedStock", p."createdAt",
           COALESCE(t.sold, 0) AS sold, COALESCE(t.orders, 0) AS orders, COALESCE(t.days, 0) AS days
    FROM "PartsProduct" p
    LEFT JOIN (
      SELECT i."productId", SUM(i.quantity)::float8 AS sold, COUNT(DISTINCT o.id)::int AS orders,
             COUNT(DISTINCT o."completedAt"::date)::int AS days
      FROM "PartsOrder" o
      JOIN "PartsOrderItem" i ON i."orderId" = o.id
      WHERE o."shopId" = ${shopId} AND o.status IN ('DELIVERED', 'PICKED_UP')
        AND o."completedAt" BETWEEN ${since} AND ${now}
      GROUP BY i."productId"
    ) t ON t."productId" = p.id
    WHERE p."shopId" = ${shopId} AND p."isHidden" = false AND p."ownerPausedAt" IS NULL
    ORDER BY p.id`;
  const rows = products.map(p => forecast(p, since, p.sold, p.orders, p.days));
  const priority = (row: typeof rows[number]) => row.available === 0 ? 0 : row.daysLeft ?? (row.available <= 5 ? 15 : Infinity);
  const items = rows.filter(r => r.available <= 5 || r.daysLeft !== null)
    .sort((a, b) => priority(a) - priority(b) || b.sold - a.sold || a.name.localeCompare(b.name)).slice(0, 10);
  return { items, total: rows.length, estimated: rows.filter(r => r.daysLeft != null).length };
}

type Item = ReturnType<typeof estimateStock>;
// Optional local prioritization. Only a validated index is accepted, never a generated quantity or text.
export async function inventoryPriority(items: Item[], request = fetch) {
  // Qwen may favor the first index. Never let it skip a stockout or suggest a
  // product with both more coverage and fewer sales than another candidate.
  const eligible = items.filter(item => item.reorder !== null && item.reorder > 0 && item.daysLeft !== null);
  const soldOut = eligible.filter(item => item.available === 0);
  const pool = soldOut.length ? soldOut : eligible;
  const options = pool.filter(a => !pool.some(b =>
    b.daysLeft! <= a.daysLeft! && b.sold >= a.sold && (b.daysLeft! < a.daysLeft! || b.sold > a.sold)
  )).sort((a, b) => a.daysLeft! - b.daysLeft! || b.sold - a.sold || a.id.localeCompare(b.id));
  const fallback = { source: "sales" as const, id: options[0]?.id ?? null };
  if (options.length < 2) return fallback;
  const candidates = options.map(({ available, sold, daysLeft, reorder }, index) => ({ index, available, sold, daysLeft, reorder }));
  const { value } = await askPartsModel(request, "inventory", JSON.stringify(candidates),
    "Choose the first restock to review. Prioritize low daysLeft and high units sold in 30 days. Reorder is the shortage for 14 days. Return one index.",
    {
      type: "object", properties: { index: { type: "integer", enum: candidates.map(x => x.index) } },
      required: ["index"], additionalProperties: false,
    }, 24, ({ index }) => typeof index === "number" && Number.isInteger(index) && options[index] ? index : null);
  return value === null ? fallback : { source: "local-ai" as const, id: options[value].id };
}
