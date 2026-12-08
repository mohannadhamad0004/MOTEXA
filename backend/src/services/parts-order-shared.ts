import type { Prisma } from "../generated/prisma/client.js";
import { notify } from "./provider-onboarding.js";

export class OrderError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

export const shopVisibleOrders = {
  OR: [{ payment: { not: "ONLINE_CARD" } }, { onlinePaidAt: { not: null } }],
} satisfies Prisma.PartsOrderWhereInput;

export function isShopVisible(order: { payment: string; onlinePaidAt: Date | null }) {
  return order.payment !== "ONLINE_CARD" || order.onlinePaidAt !== null;
}

export const ORDER_PLACED_LINE = "Order placed||تم إرسال الطلب";

export function notifyNewOrder(shopUserId: string, lineCount: number, tx?: Prisma.TransactionClient) {
  return notify([shopUserId], ["New order", "طلب جديد"],
    [`A customer ordered ${lineCount} ${lineCount === 1 ? "part" : "parts"}.`, `طلب زبون ${lineCount} قطعة.`], tx);
}
