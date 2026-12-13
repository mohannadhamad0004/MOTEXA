// The two guards the mechanics merge mounts: requireMechanicsAdmin (SUPER_ADMIN, or ADMIN with MANAGE_MECHANICS) and requireMechanic.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../src/prisma.js";
import { requireMechanic, requireMechanicsAdmin } from "../src/middleware/auth.middleware.js";

const users: string[] = [];
after(async () => {
  await prisma.$transaction(async tx => {
    await tx.user.deleteMany({ where: { id: { in: users } } });
    await tx.auditLog.createMany({ data: users.map(targetId => ({ actorId: null, targetId, action: "TEST_DATA_REMOVED", details: { by: "Claude Code" } })) });
  });
  await prisma.$disconnect();
});

async function run(guard: (req: Request, res: Response, next: NextFunction) => unknown, authUser: object) {
  let status = 200, passed = false;
  const res = { locals: { authUser }, status(code: number) { status = code; return this; }, json() { return this; } } as unknown as Response;
  await guard({} as Request, res, () => { passed = true; });
  return passed ? "next" : status;
}
async function admin(permission?: string) {
  const row = await prisma.user.create({ data: {
    email: `${randomUUID()}@guards.invalid`, fullName: "Guard fixture", role: "ADMIN", status: "ACTIVE", passwordHash: "unused",
    ...(permission ? { adminPermissions: { create: { permission } } } : {}),
  } });
  users.push(row.id);
  return { id: row.id, role: "ADMIN", status: "ACTIVE" };
}

test("requireMechanicsAdmin admits the super admin and MANAGE_MECHANICS admins only", async () => {
  assert.equal(await run(requireMechanicsAdmin, { id: randomUUID(), role: "SUPER_ADMIN", status: "ACTIVE" }), "next");
  assert.equal(await run(requireMechanicsAdmin, await admin("MANAGE_MECHANICS")), "next");
  assert.equal(await run(requireMechanicsAdmin, await admin("MANAGE_TOWING")), 403);
  assert.equal(await run(requireMechanicsAdmin, await admin()), 403);
  for (const role of ["CUSTOMER", "MECHANIC", "TOW_PROVIDER"]) assert.equal(await run(requireMechanicsAdmin, { id: randomUUID(), role, status: "ACTIVE" }), 403);
});

test("requireMechanic admits an active MECHANIC only", async () => {
  assert.equal(await run(requireMechanic, { id: randomUUID(), role: "MECHANIC", status: "ACTIVE" }), "next");
  assert.equal(await run(requireMechanic, { id: randomUUID(), role: "MECHANIC", status: "SUSPENDED" }), 403);
  for (const role of ["CUSTOMER", "SUPER_ADMIN", "ADMIN"]) assert.equal(await run(requireMechanic, { id: randomUUID(), role, status: "ACTIVE" }), 403);
});
