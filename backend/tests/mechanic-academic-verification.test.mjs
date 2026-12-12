import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import jwt from "jsonwebtoken";

// Dispatch through the actual Express routers and auth middleware without opening a listener.
function dispatch(router, method, target, body, token) {
  const url = new URL(target, "http://academic.invalid");
  return new Promise((resolve, reject) => {
    const req = {
      method, url: url.pathname + url.search, query: Object.fromEntries(url.searchParams),
      body, ip: "127.0.0.1", headers: token ? { authorization: "Bearer " + token } : {},
    };
    const res = {
      locals: {}, statusCode: 200,
      setHeader() {},
      status(code) { this.statusCode = code; return this; },
      json(payload) { resolve({ status: this.statusCode, body: payload }); return this; },
    };
    router.handle(req, res, (error) => reject(error ?? new Error(`No route for ${target}`)));
  });
}

test("academic mechanic registration, review, and service access with real OCR and persisted records", { timeout: 90_000 }, async (t) => {
  if (process.env.MOTEXA_ACADEMIC_INTEGRATION !== "1") {
    t.skip("Opt in with a disposable, schema-ready loopback motexa_academic database.");
    return;
  }
  const db = new URL(process.env.DATABASE_URL);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(db.hostname));
  assert.equal(db.pathname, "/motexa_academic");
  assert.equal(process.env.MOTEXA_ACADEMIC_VERIFICATION, "1");
  assert.notEqual(process.env.NODE_ENV, "production");
  assert.ok(process.env.MOTEXA_ACADEMIC_OCR_DEPS && process.env.MECHANIC_DOCUMENT_DIR);
  process.env.JWT_SECRET = randomBytes(48).toString("hex");

  const { prisma } = await import("../src/prisma.ts");
  const { default: registration } = await import("../src/routes/mechanic-registration.routes.ts");
  const { default: mechanic } = await import("../src/routes/mechanics.routes.ts");
  const { default: workflow } = await import("../src/routes/mechanic-workflow.routes.ts");
  const { default: customer } = await import("../src/routes/customer.routes.ts");

  const dataset = new URL("../../docs/mechanic-verification/dataset/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("manifest.json", dataset), "utf8"));
  const samples = new Map(manifest.map((sample) => [sample.sample, sample]));
  const users = [], profiles = [], questions = [];
  const tokenFor = (id) => jwt.sign({ sessionVersion: 0 }, process.env.JWT_SECRET, {
    subject: id, algorithm: "HS256", expiresIn: "10m",
  });

  async function api(router, method, target, status, body, token) {
    const result = await dispatch(router, method, target, body, token);
    assert.equal(result.status, status, `${method} ${target} returned ${JSON.stringify(result.body)}`);
    return result.body;
  }

  async function user(role, permission) {
    const account = await prisma.user.create({ data: {
      fullName: `Academic test ${role}`, email: `${randomUUID()}@academic-test.invalid`,
      passwordHash: "fixture", role, status: "ACTIVE",
      ...(permission && { adminPermissions: { create: { permission } } }),
    } });
    users.push(account.id);
    return tokenFor(account.id);
  }

  async function upload(token, kind, sample) {
    const fileName = samples.get(sample).file;
    const bytes = await readFile(new URL(fileName, dataset));
    return (await api(mechanic, "POST", "/me/documents", 201, {
      kind, fileName, mimeType: fileName.endsWith(".jpg") ? "image/jpeg" : "image/png",
      base64: bytes.toString("base64"),
    }, token)).profile;
  }

  async function apply(sample, certificate, specialty, nameField = "name") {
    const expected = samples.get(sample).registration;
    const { userId } = await api(registration, "POST", "/register", 201, {
      fullName: expected[nameField], email: `${sample}@motexa-academic.invalid`,
      city: "Nablus", phoneNumber: "0590000000", password: "Academic-Only-4!", acceptTerms: true,
    });
    users.push(userId);
    const token = tokenFor(userId);
    const { profile } = await api(mechanic, "PUT", "/me", 200, {
      city: "Nablus", phoneNumber: "0590000000", specializations: [specialty],
      experienceSummary: "Fictional academic registration.", yearsOfExperience: 5,
      offersOnline: true, offersWorkshop: false, offersOnSite: false,
    }, token);
    profiles.push(profile.id);
    await upload(token, "IDENTITY", "sample-17");
    await upload(token, "CERTIFICATE", certificate);
    return { userId, token };
  }

  const getDossier = async (id, admin) =>
    (await api(mechanic, "GET", `/admin/${id}`, 200, undefined, admin)).profile;
  const submit = async (token) =>
    (await api(mechanic, "POST", "/me/submit", 200, { acceptPrivacy: true }, token)).profile;

  try {
    const admin = await user("ADMIN", "MANAGE_MECHANICS");
    const otherAdmin = await user("ADMIN", "MANAGE_PARTS");
    const owner = await user("CUSTOMER");
    const adminId = jwt.decode(admin).sub;

    if (process.env.MOTEXA_ACADEMIC_BULK_APPROVAL === "1") {
      await t.test("bulk license decisions persist and grant service access only to the match", async () => {
        const specimens = [
          ["sample-17", "sample-17", "PETROL_ENGINES", "APPROVED", "MATCH", "VERIFIED"],
          ["sample-18", "sample-17", "PETROL_ENGINES", "REJECTED", "MISMATCH", "REJECTED"],
          ["sample-20", "sample-20", "DIESEL_ENGINES", "REUPLOAD_REQUIRED", "UNREADABLE", "NEEDS_COMPLETION"],
        ];
        const applicants = [];
        for (const [sample, certificate, specialty] of specimens) {
          const applicant = await apply(sample, certificate, specialty);
          const profile = await submit(applicant.token);
          assert.equal(profile.verificationStatus, "PENDING");
          applicants.push({ ...applicant, submissionVersion: profile.submissionVersion });
        }
        const targets = applicants.map(({ userId, submissionVersion }) => ({ userId, submissionVersion }));
        const bulk = "/admin/academic-verification/bulk";
        await api(mechanic, "POST", bulk, 403, { targets }, otherAdmin);
        const { results } = await api(mechanic, "POST", bulk, 200, { targets }, admin);
        for (const [index, applicant] of applicants.entries()) {
          const [, , , decision, reason, status] = specimens[index];
          const profile = await getDossier(applicant.userId, admin);
          assert.equal(profile.verificationStatus, status);
          assert.equal(results[index].decision, decision);
          assert.equal(results[index].verification.reason, reason);
          assert.equal(profile.academicVerification.score, results[index].verification.score);
          assert.equal(profile.academicVerification.reason, reason);
          await api(mechanic, "GET", "/me/service-access", index === 0 ? 200 : 403, undefined, applicant.token);
          await api(customer, "GET", `/mechanics/${applicant.userId}?mode=ONLINE`, index === 0 ? 200 : 404, undefined, owner);
        }
      });
      return;
    }

    await t.test("matching certificate stays pending until reviewed requirements, then is discoverable", async () => {
      const { userId, token } = await apply("sample-17", "sample-17", "PETROL_ENGINES", "name_ar");
      const application = await submit(token);
      assert.equal(application.verificationStatus, "PENDING");
      assert.equal(application.academicVerification, undefined);
      await api(mechanic, "GET", `/admin/${userId}`, 403, undefined, otherAdmin);
      await api(mechanic, "GET", "/me/service-access", 403, undefined, token);
      await api(customer, "GET", `/mechanics/${userId}?mode=ONLINE`, 404, undefined, owner);
      const awaiting = await getDossier(userId, admin);
      assert.equal(awaiting.academicVerification.decision, "AWAITING_REQUIREMENTS");
      assert.equal(awaiting.academicVerification.score, 100);

      for (const i of [1, 2]) {
        const question = await prisma.mechanicQuestion.create({ data: {
          prompt: `Fictional training question ${i}?`, options: ["One", "Two", "Three", "Four"],
          correctIndex: 0, active: true, reviewStatus: "APPROVED", specialization: "PETROL_ENGINES",
          createdById: adminId, reviewerName: "Academic fixture", reviewedAt: new Date(),
        } });
        questions.push(question.id);
      }
      const submissionVersion = awaiting.submissionVersion;
      const { test: exam } = await api(workflow, "POST", `/applications/${userId}/tests`, 201, {
        questionIds: questions, submissionVersion,
      }, admin);
      const { profile: scheduled } = await api(mechanic, "POST", `/admin/${userId}/interview/schedule`, 200, {
        method: "IN_PERSON", location: "Academic test", timeZone: "Asia/Jerusalem",
        simulation: true, scheduledAt: new Date(Date.now() + 3600000).toISOString(), submissionVersion,
      }, admin);
      const appointment = { submissionVersion, scheduleId: scheduled.interviewScheduleId };
      await api(mechanic, "POST", "/me/interview/confirm", 200, appointment, token);
      await api(mechanic, "POST", `/admin/${userId}/interview`, 200, {
        ...appointment, notes: "Passed academic interview.", result: "PASSED",
      }, admin);
      await api(workflow, "POST", `/tests/${exam.id}/submit`, 200, {
        answers: exam.items.map((item) => ({ itemId: item.id, answerIndex: 0 })),
      }, token);
      await api(workflow, "POST", `/tests/${exam.id}/review`, 200, {
        assessment: "NOT_READY", notes: "Academic assessment requires revision.",
      }, admin);
      const [first, last] = awaiting.documents;
      const review = (documentId) => api(workflow, "POST", `/applications/${userId}/reviews`, 200,
        { documentId, reviewed: true, submissionVersion }, admin);
      await review(first.id);
      assert.equal((await getDossier(userId, admin)).verificationStatus, "PENDING");
      await api(workflow, "POST", `/tests/${exam.id}/review`, 200, {
        assessment: "PASSED", notes: "Current academic test passed.",
      }, admin);
      assert.equal((await getDossier(userId, admin)).verificationStatus, "PENDING");
      await Promise.all([review(last.id), review(last.id)]);
      const approved = await getDossier(userId, admin);
      assert.equal(approved.verificationStatus, "VERIFIED");
      assert.equal(approved.canReceiveServices, true);
      assert.equal(approved.academicVerification.decision, "APPROVED");
      assert.equal(approved.academicVerification.reason, "MATCH");
      assert.equal(await prisma.auditLog.count({ where: {
        targetId: approved.id, action: "ACADEMIC_MECHANIC_VERIFICATION",
      } }), 1);
      assert.equal(await prisma.notification.count({ where: {
        userId, title: "Mechanic account approved",
      } }), 1);
      await api(mechanic, "GET", "/me/service-access", 200, undefined, token);
      await api(customer, "GET", `/mechanics/${userId}?mode=ONLINE`, 200, undefined, owner);
      const { mechanics } = await api(customer, "GET", "/mechanics?mode=ONLINE", 200, undefined, owner);
      assert.ok(mechanics.some((item) => item.userId === userId));
    });

    await t.test("confirmed mismatch is rejected and stays unavailable", async () => {
      const { userId, token } = await apply("sample-18", "sample-17", "PETROL_ENGINES");
      assert.equal((await submit(token)).verificationStatus, "REJECTED");
      const { academicVerification } = await getDossier(userId, admin);
      assert.equal(academicVerification.decision, "REJECTED");
      assert.equal(academicVerification.reason, "MISMATCH");
      assert.equal(academicVerification.evidence.id, "mismatch");
      await api(mechanic, "GET", "/me/service-access", 403, undefined, token);
      await api(customer, "GET", `/mechanics/${userId}?mode=ONLINE`, 404, undefined, owner);
    });

    await t.test("unreadable certificate requests a replacement and reruns verification on resubmission", async () => {
      const { userId, token } = await apply("sample-20", "sample-20", "DIESEL_ENGINES");
      const first = await submit(token);
      assert.equal(first.verificationStatus, "NEEDS_COMPLETION");
      assert.match(first.reviewNotes, /re-upload/i);
      assert.equal((await getDossier(userId, admin)).academicVerification.reason, "UNREADABLE");
      await api(mechanic, "POST", "/me/submit", 400, { acceptPrivacy: true }, token);
      await upload(token, "CERTIFICATE", "sample-19");
      const second = await submit(token);
      assert.equal(second.submissionVersion, first.submissionVersion + 1);
      assert.equal(second.verificationStatus, "REJECTED");
      assert.equal((await getDossier(userId, admin)).academicVerification.reason, "EXPIRED");
    });

    await t.test("disabled feature keeps the existing workflow even for a fixture email", async () => {
      const enabled = process.env.MOTEXA_ACADEMIC_VERIFICATION;
      delete process.env.MOTEXA_ACADEMIC_VERIFICATION;
      try {
        const { userId, token } = await apply("sample-19", "sample-20", "DIESEL_ENGINES");
        assert.equal((await submit(token)).verificationStatus, "PENDING");
        assert.equal((await getDossier(userId, admin)).academicVerification, undefined);
      } finally {
        process.env.MOTEXA_ACADEMIC_VERIFICATION = enabled;
      }
    });
  } finally {
    await prisma.notification.deleteMany({ where: { OR: [{ userId: { in: users } }, { relatedUserId: { in: users } }] } });
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: users } }, { targetId: { in: profiles } }] } });
    await prisma.mechanicTest.deleteMany({ where: { profileId: { in: profiles } } });
    await prisma.mechanicQuestion.deleteMany({ where: { id: { in: questions } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  }
});
