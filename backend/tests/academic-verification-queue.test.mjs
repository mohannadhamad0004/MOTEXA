import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';

if (process.env.MOTEXA_ACADEMIC_QUEUE_INTEGRATION !== '1') {
  test.skip('isolated academic queue HTTP integration', () => {});
} else {
  const db = new URL(process.env.DATABASE_URL);
  assert.equal(db.origin, 'null');
  assert.equal(db.hostname, '127.0.0.1');
  assert.equal(db.port, '55491');
  assert.equal(db.pathname, '/motexa_academic');
  assert.equal(process.env.MOTEXA_ACADEMIC_QUEUE, '1');
  assert.ok(process.env.MECHANIC_DOCUMENT_DIR);
  const { prisma } = await import('../dist/prisma.js');
  const { createMechanicRegistrationRouter } = await import('../dist/routes/mechanic-registration.routes.js');
  const { default: mechanics } = await import('../dist/routes/mechanics.routes.js');
  const { default: auth } = await import('../dist/routes/auth.routes.js');
  const { processAcademicQueueItem } = await import('../dist/services/academic-verification-queue.js');
  const dataset = new URL('../../docs/mechanic-verification/dataset/', import.meta.url);
  const fixtures = JSON.parse(await readFile(new URL('manifest.json', dataset), 'utf8'));
  const password = 'Queue-test!0473';
  const batchPath = '/api/mechanics/admin/academic-verification/batches';
  const localPath = '/api/mechanics/me';
  const tag = randomUUID().slice(0, 8);
  const specs = { 'Petrol Engines': 'PETROL_ENGINES', 'Diesel Engines': 'DIESEL_ENGINES' };

  const app = express();
  app.use(express.json({ limit: '8mb' }));
  app.use('/api/auth', auth);
  app.use('/api/auth/mechanic', createMechanicRegistrationRouter());
  app.use('/api/mechanics', mechanics);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  test.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await prisma.$disconnect();
  });

  async function api(route, { method = 'GET', body, token, status = 200 } = {}) {
    const response = await fetch(base + route, {
      method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(30_000),
    });
    const data = await response.json();
    assert.equal(response.status, status, method + ' ' + route + ' ' + JSON.stringify(data).slice(0, 300));
    return data;
  }

  const issueToken = user => jwt.sign({ role: user.role, sessionVersion: 0 }, process.env.JWT_SECRET, {
    subject: user.id, expiresIn: '30m', algorithm: 'HS256',
  });
  const reviewer = (suffix, permission) => prisma.user.create({ data: {
    fullName: 'Isolated test reviewer', email: tag + suffix + '@example.invalid', passwordHash: 'unused',
    role: 'ADMIN', status: 'ACTIVE', adminPermissions: { create: { permission } },
  } });

  async function apply(sample, key, { name, id, specialty, image, email } = {}) {
    const row = fixtures.find(item => item.sample === sample);
    const applicant = { fullName: name ?? row.registration.name, academicTestId: id ?? row.registration.id,
      email: email ?? tag + '-' + key + '@motexa-academic.invalid', phoneNumber: '0590000017', city: 'Nablus',
      password, acceptTerms: true };
    const { userId } = await api('/api/auth/mechanic/register', { method: 'POST', body: applicant, status: 201 });
    const { accessToken: token } = await api('/api/auth/login', { method: 'POST', body: { email: applicant.email, password } });
    await api(localPath, { method: 'PUT', token, body: {
      city: applicant.city, phoneNumber: applicant.phoneNumber, specializations: [specialty ?? specs[row.registration.specialty]],
      yearsOfExperience: 5, experienceSummary: 'Professional academic test application.',
      offersOnline: true, offersWorkshop: false, offersOnSite: false,
    } });
    const put = async (kind, file) => {
      const mimeType = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
      await api(localPath + '/documents', { method: 'POST', token, status: 201,
        body: { kind, mimeType, fileName: file, base64: (await readFile(new URL(file, dataset))).toString('base64') } });
    };
    await put('IDENTITY', 'sample-17.jpg');
    await put('CERTIFICATE', image ?? row.file);
    const { profile } = await api(localPath + '/submit', { method: 'POST', token, body: { acceptPrivacy: true } });
    assert.equal(profile.verificationStatus, 'PENDING');
    return { token, target: { userId, submissionVersion: profile.submissionVersion }, profileId: profile.id };
  }

  const start = (token, targets, status = 202) => api(batchPath, { method: 'POST', body: { targets }, token, status });
  const read = async (token, id) => (await api(batchPath, { token })).batches.find(batch => batch.id === id);

  test('academic HTTP path, live OCR, authorization, lease recovery and exactly-once decisions', async () => {
    const [admin, other, wrong] = await Promise.all([
      reviewer('-admin', 'MANAGE_MECHANICS'), reviewer('-other', 'MANAGE_MECHANICS'),
      reviewer('-parts', 'MANAGE_SPARE_PARTS'),
    ]);
    const adminToken = issueToken(admin);
    assert.deepEqual(await api('/api/auth/mechanic/academic-mode'), {success:true,enabled:true});
    const matching = await apply('sample-17', 'matching');
    const mismatch = await apply('sample-17', 'mismatch', { id: 'AX-0001', name: 'Nadia Telvan' });
    const expired = await apply('sample-07', 'expired');
    const unclear = await apply('sample-16', 'unclear');
    const ocrFailure = await apply('sample-17', 'failure');
    const manual = await apply('sample-17', 'manual');
    const arabic = await apply('sample-17', 'arabic', { name: fixtures.find(item => item.sample === 'sample-17').registration.name_ar });
    const separate = await apply('sample-17', 'regular', { email: tag + '@example.invalid' });
    const targets = [matching, mismatch, expired, unclear, manual, arabic].map(item => item.target);
    await start(issueToken(wrong), targets, 403);
    await start(matching.token, targets, 403);
    await start(adminToken, [separate.target], 409);
    await start(adminToken, [matching.target, matching.target], 400);
    assert.equal(await prisma.mechanicTest.count({ where: { profileId: matching.profileId } }), 0);
    await start(adminToken, targets, 400);
    const { id } = await start(adminToken, targets.slice(0,4));
    const second = await start(adminToken, targets.slice(4));
    const batch = await read(adminToken, id);
    assert.ok(batch.items.every(item => item.state === 'QUEUED'));
    assert.equal(await read(issueToken(other), id), undefined);
    await start(issueToken(other), [matching.target], 409);
    const [first] = batch.items;
    await prisma.$executeRawUnsafe(
      'UPDATE "AcademicVerificationTask" SET "state"=\'RUNNING\', "attempts"=1,"leaseToken"=\'crashed\',"leaseUntil"=now()-interval \'1 second\' WHERE "id"=$1', first.id);
    const reviewUrl = '/api/mechanics/admin/' + manual.target.userId + '/decision';
    await api(reviewUrl, { token: adminToken, method: 'POST', body: { action: 'APPROVE', submissionVersion: manual.target.submissionVersion }, status: 400 });
    await api(reviewUrl, { token: adminToken, method: 'POST',
      body: { action: 'NEEDS_COMPLETION', notes: 'Manual decision before the worker.', submissionVersion: manual.target.submissionVersion } });
    const started = performance.now();
    const claims = await Promise.all(Array.from({ length: 4 }, () => processAcademicQueueItem()));
    assert.equal(claims.filter(Boolean).length, 1);
    for (let index = 1; index < targets.length; index++) assert.equal(await processAcademicQueueItem(), true);
    const finished = await read(adminToken, id);
    finished.items.push(...(await read(adminToken, second.id)).items);
    const elapsedMs = Math.round(performance.now() - started);
    const results = finished.items.map(item => [item.result.verification?.recommendation??item.result.decision, item.result.verification?.reason]);
    console.log(JSON.stringify({ scenarios: results, elapsedMs, peakNodeRssKiB: process.resourceUsage().maxRSS }));
    assert.deepEqual(results.slice(0, 5), [['APPROVED','MATCH'],['REJECTED','MISMATCH'],['REJECTED','EXPIRED'],
      ['REUPLOAD_REQUIRED',results[3][1]],['SKIPPED',undefined]]);
    // OCR builds can recover some fields from this specimen. Either evidence gap mandates a re-upload.
    assert.ok(['UNREADABLE','INCOMPLETE'].includes(results[3][1]));
    assert.deepEqual(results[5], ['APPROVED','MATCH']);
    assert.ok(finished.items[0].result.verification.documentFields.qualificationNumber);
    assert.ok(finished.items[0].result.verification.documentFields.issueDate);
    const [lease] = await prisma.$queryRawUnsafe('SELECT "attempts","leaseToken" FROM "AcademicVerificationTask" WHERE "id"=$1', first.id);
    assert.deepEqual(lease, { attempts: 2, leaseToken: null });
    assert.equal((await api(localPath, {token:matching.token})).profile.verificationStatus,'PENDING');
    const verification=finished.items[0].result.verification;
    const decide=(token,status)=>api(batchPath+'/items/'+first.id+'/decision',{method:'POST',
      body:{decision:'accept',reviewed:true},token,status});
    await decide(issueToken(other),404);
    await decide(adminToken,409);
    await api('/api/mechanics/documents/'+verification.documentId,{token:adminToken});
    await decide(adminToken,200);
    await decide(adminToken,409);
    const approved = (await api(localPath, { token: matching.token })).profile;
    assert.equal(approved.verificationStatus, 'VERIFIED');
    assert.equal(approved.interviewResult, null);
    assert.equal(approved.academicLicenseApproval, true);
    assert.equal(await prisma.mechanicTest.count({ where: { profileId: matching.profileId } }), 0);
    const notices = (await api('/api/mechanics/notifications', { token: matching.token })).notifications;
    assert.equal(notices.filter(notice => notice.kind === 'DECISION').length, 1);
    const log = await prisma.auditLog.findMany({ where: { action: 'ACADEMIC_LICENSE_QUEUE_DECISION', targetId: matching.profileId } });
    assert.equal(log.length, 1);
    assert.equal(log[0].actorId, admin.id);
    assert.equal(log[0].details.mode, 'ACADEMIC_QUEUE');
    const failedBatch = await start(adminToken, [ocrFailure.target]);
    const python = process.env.MOTEXA_ACADEMIC_PYTHON;
    try {
      process.env.MOTEXA_ACADEMIC_PYTHON = 'missing-academic-python-test-executable';
      await processAcademicQueueItem();
    } finally {
      if (python === undefined) delete process.env.MOTEXA_ACADEMIC_PYTHON;
      else process.env.MOTEXA_ACADEMIC_PYTHON = python;
    }
    const [failed] = (await read(adminToken, failedBatch.id)).items;
    assert.equal(failed.result.verification.reason, 'UNAVAILABLE');
    assert.equal((await api(localPath, { token: ocrFailure.token })).profile.verificationStatus, 'PENDING');
  });
}
