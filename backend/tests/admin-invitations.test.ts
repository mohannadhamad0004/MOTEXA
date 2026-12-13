import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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
    assert.equal((await invite(permission)).status, 201);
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
