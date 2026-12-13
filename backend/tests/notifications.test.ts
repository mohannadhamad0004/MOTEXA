// notify() metadata + the shared inbox (GET /api/notifications, POST /:id/read) used by tow, parts and, after the merge, mechanics.
import { TEST_API_URL } from "./test-api.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import jwt from "jsonwebtoken";
import { prisma } from "../src/prisma.js";
import { notify } from "../src/services/provider-onboarding.js";

const tag = randomUUID();
const users: string[] = [];
async function customer(name: string) {
  const row = await prisma.user.create({ data: {
    email: `${tag}-${name}@example.invalid`, fullName: name, role: "CUSTOMER", status: "ACTIVE", passwordHash: "unused", emailVerifiedAt: new Date(),
  } });
  users.push(row.id);
  return { ...row, token: jwt.sign({ sub: row.id, sessionVersion: row.sessionVersion }, process.env.JWT_SECRET!, { expiresIn: "10m" }) };
}
const call = async (token: string, method: string, path: string) => {
  const res = await fetch(TEST_API_URL + path, { method, headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.json() as any };
};

after(async () => {
  await prisma.$transaction(async tx => {
    const notifications = await tx.notification.findMany({ where: { userId: { in: users } }, select: { id: true } });
    await tx.user.deleteMany({ where: { id: { in: users } } });
    await tx.auditLog.createMany({ data: [...users, ...notifications.map(n => n.id)].map(targetId => ({
      actorId: null, targetId, action: "TEST_DATA_REMOVED", details: { by: "Claude Code" },
    })) });
  });
  await prisma.$disconnect();
});

test("notify stores optional metadata; the inbox returns it and marks one row read for its owner only", async () => {
  const [a, b] = await Promise.all([customer("a"), customer("b")]);
  const requestId = randomUUID();
  await notify([a.id], ["With meta", "مع بيانات"], ["Body", "نص"], prisma, { kind: "MOBILE_SERVICE_ACCEPTED", serviceRequestId: requestId, relatedUserId: b.id });
  await notify([a.id, b.id], ["Plain", "عادي"], ["Body", "نص"]);
  const stored = await prisma.notification.findFirstOrThrow({ where: { userId: a.id, kind: "MOBILE_SERVICE_ACCEPTED" } });
  assert.equal(stored.serviceRequestId, requestId);
  assert.equal(stored.relatedUserId, b.id);
  assert.equal(await prisma.notification.count({ where: { userId: { in: [a.id, b.id] }, kind: null } }), 2);

  const inbox = await call(a.token, "GET", "/notifications");
  assert.equal(inbox.status, 200);
  assert.equal(inbox.body.unread, 2);
  const withMeta = inbox.body.notifications.find((n: any) => n.id === stored.id);
  assert.equal(withMeta.kind, "MOBILE_SERVICE_ACCEPTED");
  assert.equal(withMeta.serviceRequestId, requestId);
  assert.equal(withMeta.relatedUserId, undefined);

  const bRow = await prisma.notification.findFirstOrThrow({ where: { userId: b.id } });
  assert.equal((await call(a.token, "POST", `/notifications/${bRow.id}/read`)).status, 200);
  assert.equal((await prisma.notification.findUniqueOrThrow({ where: { id: bRow.id } })).readAt, null);
  assert.equal((await call(a.token, "POST", `/notifications/${stored.id}/read`)).status, 200);
  assert.ok((await prisma.notification.findUniqueOrThrow({ where: { id: stored.id } })).readAt);
  assert.equal((await call(a.token, "GET", "/notifications")).body.unread, 1);
});
