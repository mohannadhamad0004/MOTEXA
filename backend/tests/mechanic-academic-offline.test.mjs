import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import jwt from 'jsonwebtoken';

test('repository OCR and classifier drive matching and professional approval without a database', { timeout: 60_000 }, async (t) => {
  const backend = fileURLToPath(new URL('../', import.meta.url));
  const docs = new URL('../../docs/mechanic-verification/', import.meta.url);
  const privateDir = path.join(backend, '.private');
  await mkdir(privateDir, { recursive: true });
  const folder = await mkdtemp(path.join(privateDir, 'academic-offline-'));
  process.env.DATABASE_URL = 'postgresql://unused@127.0.0.1:1/motexa_academic';
  process.env.NODE_ENV = 'test';
  process.env.MOTEXA_ACADEMIC_VERIFICATION = '1';
  delete process.env.MOTEXA_ACADEMIC_BULK_APPROVAL;
  process.env.MOTEXA_ACADEMIC_QUEUE = '0';
  process.env.MOTEXA_ACADEMIC_SHARED_DEMO = '0';
  process.env.MECHANIC_DOCUMENT_DIR = folder;
  delete process.env.MOTEXA_ACADEMIC_OCR_DEPS;
  delete process.env.MOTEXA_ACADEMIC_PYTHON;
  process.env.JWT_SECRET = 'academic-mechanic-offline-test';
  const { prisma } = await import('../src/prisma.ts');
  const { default: router } = await import('../src/routes/mechanics.routes.ts');
  const { default: customerRouter } = await import('../src/routes/customer.routes.ts');
  const { default: requestRouter } = await import('../src/routes/mechanic-service-requests.routes.ts');
  const verification = await import('../src/services/mechanic-academic-verification.ts');
  const manifests = JSON.parse(await readFile(new URL('dataset/manifest.json', docs), 'utf8'));

  let application, currentTest, interview, reviews;
  const applications = new Map();
  const audits = new Map();
  const notifications = [];
  const key = (profile, version) => profile + '/' + version;

  const tx = {
    $queryRaw: async () => [],
    $queryRawUnsafe: async () => [],
    user: { findUnique: async ({ where }) => ({ id: where.id,
      role: where.id === 'admin' ? 'ADMIN' : where.id === 'customer' ? 'CUSTOMER' : 'MECHANIC', status: 'ACTIVE', sessionVersion: 0 }) },
    adminPermission: { findUnique: async () => ({ permission: 'MANAGE_MECHANICS' }) },
    $transaction: async (operation) => operation(tx),
    mechanicProfile: {
      findUnique: async ({ where }) => applications.get(where.id ?? where.userId) ?? null,
      findMany: async ({ where }) => [...applications.values()].filter(item =>
        item.verificationStatus === where.verificationStatus &&
        item.user.role === where.user.role && item.user.status === where.user.status &&
        (!where.offersOnline || item.offersOnline)),
      update: async ({ where, data }) => Object.assign(applications.get(where.id ?? where.userId), data),
    },
    auditLog: {
      findMany: async () => [],
      findFirst: async ({ where }) => where.action === 'MECHANIC_INTERVIEW_PASSED'
        ? (interview ? { id: 'interview' } : null)
        : audits.get(key(where.targetId, where.details.equals)),
      create: async ({ data }) => {
        if (data.action !== 'ACADEMIC_MECHANIC_VERIFICATION') return;
        const id = key(data.targetId, data.details.submissionVersion);
        assert.ok(!audits.has(id));
        audits.set(id, { id, details: data.details });
      },
      update: async ({ where, data }) => { audits.set(where.id, { id: where.id, details: data.details }); },
    },
    mechanicTest: {
      findFirst: async ({ where }) => currentTest?.submissionVersion === where.submissionVersion ? currentTest : null,
    },
    mechanicDocumentReview: { findMany: async () => reviews },
    serviceRequest: {
      findUnique: async () => null,
      create: async ({ data }) => ({ id: 'request', status: 'PENDING', ...data }),
    },
    notification: { create: async ({ data }) => notifications.push(data) },
  };
  for (const [key, value] of Object.entries(tx))
    Object.defineProperty(prisma, key, { configurable: true, value });

  async function fixture(sampleNumber, file, specialization, arabic = false, pendingOnly = false) {
    const row = manifests[sampleNumber - 1];
    const email = row.sample + '@motexa-academic.invalid';
    const storageKey = randomUUID();
    const mimeType = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
    await copyFile(new URL('dataset/' + file, docs), path.join(folder, storageKey));
    application = {
      id: row.sample, userId: row.sample, nationalId: await verification.academicRegistrationId(email),
      verificationStatus: 'DRAFT', submissionVersion: 0, city: 'Nablus', phoneNumber: '0000000000',
      offersOnline: true, offersWorkshop: false, offersOnSite: false, coverageAreas: [],
      specializations: [specialization], experienceSummary: 'Fictional application', yearsOfExperience: 3,
      user: { email, fullName: arabic ? row.registration.name_ar : row.registration.name, status: 'ACTIVE', role: 'MECHANIC' },
      documents: [{ id: 'identity', kind: 'IDENTITY', storageKey: 'identity' },
        { id: 'certificate', kind: 'CERTIFICATE', storageKey, mimeType }],
    };
    applications.set(application.id, application);
    currentTest = null; interview = false; reviews = [];
    if (pendingOnly) {
      Object.assign(application, { verificationStatus: 'PENDING', submissionVersion: 2, submittedAt: new Date() });
      return { userId: application.userId, submissionVersion: application.submissionVersion };
    }
    const prepared = await verification.prepareAcademicSubmission(application.userId);
    const submitted = { ...application };
    Object.assign(application, { verificationStatus: 'PENDING', submissionVersion: 1, submittedAt: new Date() });
    await verification.recordAcademicSubmission(tx, submitted, submitted.user, prepared);
    return verification.getAcademicVerification(application.id, 1);
  }

  const post = (userId, url, body) => dispatch(router, 'POST', userId, url, body);
  async function dispatch(targetRouter, method, userId, url, body, query = {}) {
    const token = jwt.sign({ sessionVersion: 0 }, process.env.JWT_SECRET, { subject: userId });
    return new Promise((resolve, reject) => {
      targetRouter.handle({ method, url, query, body, headers: { authorization: 'Bearer ' + token } }, {
        locals: {}, statusCode: 200, setHeader() {},
        status(code) { this.statusCode = code; return this; },
        json(data) { resolve({ status: this.statusCode, data }); return this; },
      }, error => reject(error ?? Error('Missing route ' + url)));
    });
  }

  await t.test('Arabic identity and bilingual OCR produce 100, then approve only with current professional evidence', async () => {
    const matched = await fixture(17, 'sample-17.jpg', 'PETROL_ENGINES', true);
    assert.equal(matched.score, 100);
    assert.equal(matched.decision, 'AWAITING_REQUIREMENTS');
    const advance = () => verification.advanceAcademicApproval(tx, application.id);
    await advance();
    assert.equal(application.verificationStatus, 'PENDING');
    Object.assign(application, { interviewResult: 'PASSED', interviewedAt: new Date(), interviewedById: 'reviewer' });
    interview = true;
    currentTest = { submissionVersion: 0, submittedAt: new Date(), reviewedAt: new Date(), assessment: 'PASSED' };
    await advance();
    assert.equal(application.verificationStatus, 'PENDING');
    currentTest.submissionVersion = 1;
    await advance();
    assert.equal(application.verificationStatus, 'PENDING');
    reviews = application.documents.map(({ id, storageKey }) => ({ documentId: id, storageKey }));
    await advance();
    await advance();
    assert.equal(application.verificationStatus, 'VERIFIED');
    assert.equal((await verification.getAcademicVerification(application.id, 1)).decision, 'APPROVED');
    assert.equal(notifications.filter(({ title }) => title === 'Mechanic account approved').length, 1);
  });

  await t.test('English identity mismatch produces 20 and rejection', async () => {
    const rejected = await fixture(18, 'sample-17.jpg', 'PETROL_ENGINES');
    assert.equal(rejected.score, 20);
    assert.equal(rejected.reason, 'MISMATCH');
    assert.equal(application.verificationStatus, 'REJECTED');
  });

  await t.test('unreadable specimen requests re-upload and cannot be resubmitted as-is', async () => {
    const unclear = await fixture(16, 'sample-16.png', 'DIESEL_ENGINES');
    assert.equal(unclear.score, 0);
    assert.equal(unclear.decision, 'REUPLOAD_REQUIRED');
    assert.equal(application.verificationStatus, 'NEEDS_COMPLETION');
    await assert.rejects(verification.prepareAcademicSubmission(application.userId), { status: 400 });
  });

  await t.test('license-only verification is opt-in and approves without a professional assessment', async () => {
    const target = await fixture(17, 'sample-17.jpg', 'PETROL_ENGINES', true, true);
    await assert.rejects(verification.reviewAcademicLicense(target, 'admin'), { status: 404 });
    process.env.MOTEXA_ACADEMIC_BULK_APPROVAL = '1';
    try {
      assert.equal((await verification.reviewAcademicLicense({ ...target, submissionVersion: 1 }, 'admin')).decision, 'SKIPPED');
      const url = '/admin/academic-verification/bulk';
      assert.equal((await post('owner', url, { targets: [target] })).status, 403);
      assert.equal((await post('admin', url, { targets: [target, target] })).status, 400);
      const response = await post('admin', url, { targets: [target, { userId: 'missing', submissionVersion: 1 }] });
      assert.equal(response.status, 200, JSON.stringify(response.data));
      assert.deepEqual(response.data.results.map(item => item.decision), ['APPROVED','SKIPPED']);
      assert.equal(application.verificationStatus, 'VERIFIED');
      assert.equal(application.user.status, 'ACTIVE');
      assert.equal(application.reviewedById, 'admin');
      assert.equal((await verification.reviewAcademicLicense(target, 'admin')).decision, 'SKIPPED');
      assert.equal((await verification.getAcademicVerification(application.id, 2)).score, 100);
    } finally { delete process.env.MOTEXA_ACADEMIC_BULK_APPROVAL; }
  });

  await t.test('license-only verification rejects a confirmed mismatch and requests clearer uploads', async () => {
    process.env.MOTEXA_ACADEMIC_BULK_APPROVAL = '1';
    try {
      for (const [sample, file, specialty, expected, reason] of [
        [18, 'sample-17.jpg', 'PETROL_ENGINES', 'REJECTED', 'MISMATCH'],
        [16, 'sample-16.png', 'DIESEL_ENGINES', 'REUPLOAD_REQUIRED', 'UNREADABLE'],
        [18, 'sample-18.png', 'PETROL_ENGINES', 'REUPLOAD_REQUIRED', 'UNCERTAIN'],
      ]) {
        const target = await fixture(sample, file, specialty, false, true);
        assert.equal((await verification.reviewAcademicLicense(target, 'admin')).decision, expected);
        assert.equal((await verification.getAcademicVerification(application.id, 2)).reason, reason);
        assert.equal(application.verificationStatus, expected === 'REJECTED' ? 'REJECTED' : 'NEEDS_COMPLETION');
        if (expected === 'REUPLOAD_REQUIRED')
          await assert.rejects(verification.prepareAcademicSubmission(application.userId), { status: 400 });
      }
    } finally { delete process.env.MOTEXA_ACADEMIC_BULK_APPROVAL; }
  });

  await t.test('one bulk request handles four pending applications and only the match can receive customer requests', async () => {
    applications.clear();
    process.env.MOTEXA_ACADEMIC_BULK_APPROVAL = '1';
    try {
      const targets = [
        await fixture(17, 'sample-17.jpg', 'PETROL_ENGINES', true, true),
        await fixture(14, 'sample-17.jpg', 'PETROL_ENGINES', false, true),
        await fixture(16, 'sample-16.png', 'DIESEL_ENGINES', false, true),
        await fixture(18, 'sample-18.png', 'PETROL_ENGINES', false, true),
      ];
      const list = () => dispatch(customerRouter, 'GET', 'customer', '/mechanics', undefined, { mode: 'ONLINE' });
      const request = mechanicId => dispatch(requestRouter, 'POST', 'customer', '/', {
        mechanicId, mode: 'ONLINE', title: 'Car inspection', description: 'Engine hesitation',
        vehicle: 'Test vehicle', contactNumber: '0590000000', clientRequestId: 'test-bulk-request',
      });
      assert.deepEqual((await list()).data.mechanics, []);
      assert.equal((await request(targets[0].userId)).status, 403);

      const result = await post('admin', '/admin/academic-verification/bulk', { targets });
      assert.equal(result.status, 200, JSON.stringify(result.data));
      assert.deepEqual(result.data.results.map(({ userId, decision, verification }) =>
        [userId, decision, verification?.reason]), [
        [targets[0].userId, 'APPROVED', 'MATCH'],
        [targets[1].userId, 'REJECTED', 'MISMATCH'],
        [targets[2].userId, 'REUPLOAD_REQUIRED', 'UNREADABLE'],
        [targets[3].userId, 'REUPLOAD_REQUIRED', 'UNCERTAIN'],
      ]);
      assert.equal(result.data.results[0].verification.score, 100);
      assert.ok(result.data.results.every(({ verification }) => typeof verification.score === 'number'));
      assert.deepEqual((await list()).data.mechanics.map(({ userId }) => userId), [targets[0].userId]);
      const booked = await request(targets[0].userId);
      assert.equal(booked.status, 201, JSON.stringify(booked.data));
      for (const { userId } of targets.slice(1)) assert.equal((await request(userId)).status, 403);
    } finally { delete process.env.MOTEXA_ACADEMIC_BULK_APPROVAL; }
  });

  for (const bulkEnabled of [false, true]) {
    if (bulkEnabled) process.env.MOTEXA_ACADEMIC_BULK_APPROVAL = '1';
    else delete process.env.MOTEXA_ACADEMIC_BULK_APPROVAL;
    await t.test('manual approval enforces interview, exam and document review with bulk ' + (bulkEnabled ? 'enabled' : 'disabled'), async () => {
      await fixture(15, 'sample-17.jpg', 'PETROL_ENGINES', false, true);
      const url = '/admin/' + encodeURIComponent(application.userId) + '/decision';
      const body = { action: 'APPROVE', notes: 'Professional manual approval', submissionVersion: 2 };
      currentTest = { submissionVersion: 2, submittedAt: new Date(), reviewedAt: null, assessment: 'PASSED' };
      assert.equal((await post('admin', url, body)).status, 400);
      Object.assign(application, { interviewResult: 'PASSED', interviewedAt: new Date(), interviewedById: 'admin' });
      interview = true;
      assert.equal((await post('admin', url, body)).status, 400);
      currentTest.reviewedAt = new Date();
      assert.equal((await post('admin', url, body)).status, 400);
      reviews = application.documents.map(({ id, storageKey }) => ({ documentId: id, storageKey }));
      const result = await post('admin', url, body);
      assert.equal(result.status, 200, JSON.stringify(result.data));
      assert.equal(result.data.profile.canReceiveServices, true);
    });
  }
  delete process.env.MOTEXA_ACADEMIC_BULK_APPROVAL;
});
