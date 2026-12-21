import { test } from "node:test";
import assert from "node:assert/strict";
import { hashOtp } from "../src/services/otp.service.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../src/prisma.js";
import { TEST_API_URL } from "./test-api.mjs";

test("Super Admin must supply a department and can create both retained invitations", async () => {
  const login = await fetch(TEST_API_URL + "/auth/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "superadmin@motexa.test", password: "Motexa-Dev-1234!" }),
  });
  assert.equal(login.status, 200);
  const { accessToken } = await login.json();
  const endpoint = TEST_API_URL + "/admin-invitations";
  const headers = { "content-type": "application/json", authorization: "Bearer " + accessToken };
  for (const permission of ["MANAGE_TOWING", "MANAGE_SPARE_PARTS"]) {
    const email = randomUUID() + "@motexa.test";
    const invite = async (dept?: string) => fetch(endpoint, { headers, method: "POST",
      body: JSON.stringify({ fullName: "Invitation Test", email, permission: dept }) });
    assert.equal((await invite()).status, 400);
    assert.equal(await prisma.adminInvitation.count({ where: { email } }), 0);
    const simultaneous = await Promise.all([invite(permission), invite(permission)]);
    assert.deepEqual(simultaneous.map(r => r.status).sort(), [201, 409]);
    const result = await fetch(endpoint, { headers });
    assert.equal(result.status, 200);
    const row = (await result.json()).invitations.find((i: { email: string }) => i.email === email);
    assert.equal(row.permission, permission);
    assert.equal(row.status, "PENDING");
    assert.equal(await prisma.auditLog.count({ where: { targetId: row.id, action: "ADMIN_INVITATION_CREATED" } }), 1);
    await prisma.$transaction([
      prisma.adminInvitation.delete({ where: { id: row.id } }),
      prisma.auditLog.create({ data: { action: "TEST_DATA_REMOVED", targetId: row.id, details: { by: "Codex", table: "AdminInvitation" } } }),
    ]);
  }
});

test("admin activation requires proof from the latest verified invitation code", async () => {
  const sender = await prisma.user.findFirstOrThrow({ where: { role: "SUPER_ADMIN" } });
  const token = randomBytes(32).toString("hex");
  const password = randomBytes(18).toString("hex") + "Aa9!";
  const invitation = await prisma.adminInvitation.create({ data: {
    fullName: "Activation Test", email: randomUUID() + "@motexa.test", invitedById: sender.id,
    permission: "MANAGE_TOWING", tokenHash: createHash("sha256").update(token).digest("hex"),
    expiresAt: new Date(Date.now() + 600_000),
  } });
  const issue = (otp: string) => prisma.adminInvitationOtp.create({ data: {
    invitationId: invitation.id, codeHash: hashOtp(invitation.id, otp), expiresAt: new Date(Date.now() + 300_000),
  } });
  const post = (action: string, data: object) => fetch(TEST_API_URL + "/auth/admin/" + action, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, ...data }),
  });
  const verify = async (otp: string) => {
    const response = await post("verify-otp", { otp });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const { activationProof } = await response.json();
    assert.match(activationProof, /^[a-f0-9]{64}$/);
    return activationProof;
  };
  try {
    const initial = await issue("123456");
    const first = await verify("123456");
    assert.equal((await post("verify-otp", { otp: "000000" })).status, 400);
    assert.equal((await post("activate", { password })).status, 403);
    await prisma.adminInvitationOtp.update({ where: { id: initial.id }, data: { expiresAt: new Date(0) } });
    assert.equal((await post("activate", { password, activationProof: first })).status, 403);
    await issue("654321");
    const activationProof = await verify("654321");
    assert.notEqual(first, activationProof);
    assert.equal((await post("activate", { password, activationProof: first })).status, 403);
    const result = await post("activate", { password, activationProof });
    assert.equal(result.status, 201);
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.equal((await post("activate", { password, activationProof })).status, 400);
  } finally {
    await prisma.$transaction(async tx => {
      const deleted = await tx.adminInvitation.delete({ where: { id: invitation.id } });
      if (deleted.acceptedById) await tx.user.delete({ where: { id: deleted.acceptedById } });
      await tx.auditLog.create({ data: { action: "TEST_DATA_REMOVED", targetId: invitation.id,
        details: { by: "Codex", userId: deleted.acceptedById } } });
    });
  }
});
