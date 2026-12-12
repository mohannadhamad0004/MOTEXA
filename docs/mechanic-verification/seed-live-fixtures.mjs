import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.equal(db.port, "55482");
assert.equal(db.pathname, "/motexa_academic");
assert.equal(process.env.MOTEXA_ACADEMIC_VERIFICATION, "1");
const backend = fileURLToPath(new URL("../../backend/", import.meta.url));
const { default: argon2 } = await import(pathToFileURL(path.join(backend, "node_modules/argon2/argon2.cjs")));
const { prisma } = await import(pathToFileURL(path.join(backend, "src/prisma.ts")));
const credentials = JSON.parse(readFileSync(0, "utf8"));
const admin = "mechanics-admin@motexa-academic.invalid";
const customer = "car-owner@motexa-academic.invalid";

try {
  if (process.argv[2] === "seed") {
    const [adminHash, customerHash] = await Promise.all(credentials.map(({ password }) => argon2.hash(password)));
    await prisma.$transaction(async (tx) => {
      const reviewer = await tx.user.create({ data: {
        email: admin, fullName: "Academic Mechanics Admin", role: "ADMIN", status: "ACTIVE",
        passwordHash: adminHash, emailVerifiedAt: new Date(),
        adminPermissions: { create: { permission: "MANAGE_MECHANICS" } },
      } });
      await tx.user.create({ data: {
        email: customer, fullName: "Academic Car Owner", role: "CUSTOMER", status: "ACTIVE",
        phoneNumber: "0590000000", passwordHash: customerHash, emailVerifiedAt: new Date(),
      } });
      const questions = [
        {
          code: "ACADEMIC-LIVE-01", specialization: "PETROL_ENGINES",
          prompt: "Which component ignites the fuel-air mixture in a petrol engine?",
          options: ["Spark plug", "Oil filter", "Radiator", "Clutch"],
          explanation: "A spark plug creates the spark that ignites the air-fuel mixture.",
        },
        {
          code: "ACADEMIC-LIVE-02", specialization: "SAFETY",
          prompt: "Before working under a vehicle, what must support it?",
          options: ["Properly rated stands or a locked lift", "A jack alone", "Loose bricks", "An empty toolbox"],
          explanation: "Properly rated stands or a locked lift provide stable support for the vehicle.",
        },
      ];
      await tx.mechanicQuestion.createMany({ data: questions.map((question) => ({
        ...question, correctIndex: 0, active: true, reviewStatus: "APPROVED", difficulty: "FOUNDATION",
        sourceReference: "Academic MOTEXA smoke-test fixture", reviewerName: "Academic fixture",
        reviewNotes: "Preapproved for the isolated academic workflow test.",
        createdById: reviewer.id, reviewedById: reviewer.id, reviewedAt: new Date(),
      })) });
    });
  }

  for (const [index, email] of [admin, customer].entries()) {
    assert.equal(credentials[index].email, email);
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, include: { adminPermissions: true } });
    assert.equal(user.status, "ACTIVE");
    assert.equal(user.role, index === 0 ? "ADMIN" : "CUSTOMER");
    assert.ok(await argon2.verify(user.passwordHash, credentials[index].password));
    if (index === 0) assert.ok(user.adminPermissions.some(({ permission }) => permission === "MANAGE_MECHANICS"));
  }
  assert.equal(await prisma.mechanicQuestion.count({ where: {
    code: { in: ["ACADEMIC-LIVE-01", "ACADEMIC-LIVE-02"] }, active: true, reviewStatus: "APPROVED",
  } }), 2);
  assert.equal(await prisma.user.count({ where: {
    email: { in: ["sample-17@motexa-academic.invalid", "sample-18@motexa-academic.invalid"] },
  } }), 0);
  console.log("Verified login hashes, Mechanics Admin permission, two approved exam questions, and two available signup identities.");
} catch (error) {
  console.error(error.code ?? error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
