import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { prisma } from "../src/prisma.js";
import { errorCodeOf } from "../src/services/error-codes.js";
import { DispatchError, setOffline, updateDriver } from "../src/services/tow-dispatch.js";

test("a suspended tow driver cannot go online through either availability control", async () => {
  const tag = randomUUID();
  const { owner, driver, company, entry } = await prisma.$transaction(async (tx) => {
    const owner = await tx.user.create({ data: {
      fullName: "Tow suspension test owner", email: `tow-owner-${tag}@example.invalid`, passwordHash: "unused", role: "TOW_PROVIDER", status: "ACTIVE",
    } });
    const driver = await tx.user.create({ data: {
      fullName: "Tow suspension test driver", email: `tow-driver-${tag}@example.invalid`, passwordHash: "unused", role: "TOW_DRIVER", status: "ACTIVE",
    } });
    const company = await tx.towCompanyProfile.create({ data: {
      userId: owner.id, companyName: "Tow suspension test", phone: "0590000000", city: "Nablus", verificationStatus: "APPROVED",
    } });
    const entry = await tx.towDriver.create({ data: {
      userId: driver.id, companyId: company.id, phone: "0590000001", approval: "SUSPENDED", offline: true,
    } });
    return { owner, driver, company, entry };
  });

  try {
    const refused = (error: unknown) => error instanceof DispatchError
      && error.code === 409 && errorCodeOf(error.message) === "TOW_DRIVER_SUSPENDED";
    await assert.rejects(setOffline(driver.id, false), refused);
    await assert.rejects(updateDriver(owner.id, entry.id, { offline: false }), refused);
    assert.equal((await prisma.towDriver.findUniqueOrThrow({ where: { id: entry.id } })).offline, true);

    await updateDriver(owner.id, entry.id, { phone: "0590000002" });
    await prisma.towDriver.update({ where: { id: entry.id }, data: { approval: "APPROVED" } });
    await setOffline(driver.id, false);
    await setOffline(driver.id, true);
    await updateDriver(owner.id, entry.id, { offline: false });
    assert.equal((await prisma.towDriver.findUniqueOrThrow({ where: { id: entry.id } })).offline, false);
  } finally {
    await prisma.$transaction(async (tx) => {
      await tx.towDriver.delete({ where: { id: entry.id } });
      await tx.towCompanyProfile.delete({ where: { id: company.id } });
      await tx.user.deleteMany({ where: { id: { in: [owner.id, driver.id] } } });
      await tx.auditLog.createMany({ data: [entry.id, company.id, owner.id, driver.id].map((targetId) => ({
        actorId: null, action: "TEST_DATA_REMOVED", targetId, details: { by: "Codex" },
      })) });
    });
    await prisma.$disconnect();
  }
});
