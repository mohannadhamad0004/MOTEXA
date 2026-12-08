import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { prisma } from "../src/prisma.js";

// A copied dev customer may already have waiting orders at the shop.
export function createOrderCustomer() {
  assert.equal(process.env.NODE_ENV, "test");
  return prisma.user.create({
    data: {
      email: `order-${randomUUID()}@example.invalid`, fullName: "Order Test Customer",
      passwordHash: "unused", role: "CUSTOMER", status: "ACTIVE", emailVerifiedAt: new Date(),
    },
    select: { id: true, sessionVersion: true },
  });
}

export function removeOrderCustomer(id: string) {
  return prisma.$transaction([
    prisma.user.delete({ where: { id } }),
    prisma.auditLog.create({ data: { actorId: null, targetId: id, action: "TEST_DATA_REMOVED", details: { by: "Codex" } } }),
  ]);
}
