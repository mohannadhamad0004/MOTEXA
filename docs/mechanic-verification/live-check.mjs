import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const repo = fileURLToPath(new URL('../../', import.meta.url));
const dataset = path.join(root, 'dataset');
const artifacts = path.join(repo, 'backend', '.private', 'academic-live-results');
const replacements = path.join(root, 'evaluation', 'live', 'fixtures');
const preview = 'http://localhost:58143';
const apiBase = 'http://127.0.0.1:55185';
const stateFile = path.join(artifacts, 'live-results.json');
assert.equal(process.env.MOTEXA_ACADEMIC_LIVE_TEST, '1', 'Opt in only against a dedicated academic app instance.');
const fixturePassword = process.env.MOTEXA_ACADEMIC_TEST_PASSWORD;
assert.ok(fixturePassword, 'Set a test-only password for the fictional mechanic accounts.');
const credentials = JSON.parse(fs.readFileSync(0, 'utf8').trim());
const [reviewer, owner] = credentials;
assert.ok([reviewer, owner].every((account) => account?.email.endsWith('@motexa-academic.invalid')));
fs.mkdirSync(artifacts, { recursive: true });
const stories = {
  approved: { email: 'sample-17@motexa-academic.invalid', fullName: 'Karim Eldor', certificate: 'sample-17.jpg', spec: 'PETROL_ENGINES' },
  rejected: { email: 'sample-18@motexa-academic.invalid', fullName: 'Nadia Telvan', certificate: 'sample-17.jpg', spec: 'PETROL_ENGINES' },
  reupload: { email: 'sample-16@motexa-academic.invalid', fullName: 'Lana Sorven', certificate: 'sample-16.png', spec: 'DIESEL_ENGINES' },
};
const results = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
const save = () => fs.writeFileSync(stateFile, JSON.stringify(results, null, 2));

async function api(url, { method = 'GET', token, body, status = 200 } = {}) {
  const res = await fetch(apiBase + url, {
    method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    ...(body !== undefined && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60000),
  });
  const data = await res.json();
  assert.equal(res.status, status, `${method} ${url}: ${res.status}, ${data.message ?? ''}`);
  return data;
}

const auth = async (credentials) => (await api('/api/auth/login', { method: 'POST', body: credentials })).accessToken;
const post = (url, token, body, status = 200) => api(url, { method: 'POST', token, body, status });
const put = (url, token, body) => api(url, { method: 'PUT', token, body });
const dossier = async (admin, userId) => (await api('/api/mechanics/admin/' + userId, { token: admin })).profile;

async function upload(token, kind, file, name, folder = dataset) {
  return post('/api/mechanics/me/documents', token, {
    kind, fileName: name ?? file, mimeType: file.endsWith('.png') ? 'image/png' : 'image/jpeg',
    base64: fs.readFileSync(path.join(folder, file)).toString('base64'),
  }, 201);
}

async function apply(admin, key, story) {
  const { userId } = await post('/api/auth/mechanic/register', null, {
    email: story.email, fullName: story.fullName, password: fixturePassword, phoneNumber: '0590000017',
    city: 'Nablus', acceptTerms: true,
  }, 201);
  const token = await auth({ email: story.email, password: fixturePassword });
  await put('/api/mechanics/me', token, {
    phoneNumber: '0590000017', city: 'Nablus', specializations: [story.spec],
    experienceSummary: 'Live academic verification fixture.', yearsOfExperience: 5,
    offersOnline: true, offersWorkshop: false, offersOnSite: false,
  });
  await upload(token, 'IDENTITY', 'sample-17.jpg', 'Academic identity.jpg');
  await upload(token, 'CERTIFICATE', story.certificate);
  await post('/api/mechanics/me/submit', token, { acceptPrivacy: true });
  const current = await dossier(admin, userId);
  results[key] = { userId, status: current.verificationStatus, ...current.academicVerification };
  save();
  return { token, current };
}

async function prepare() {
  const admin = await auth(reviewer);
  const ownerToken = await auth(owner);
  const { vehicles } = await api('/api/customer/vehicles', { token: ownerToken });
  if (!vehicles.length) await post('/api/customer/vehicles', ownerToken, {
    clientVehicleId: 'academic-live-car', make: 'Toyota', model: 'Corolla', year: 2021, fuel: 'PETROL',
  }, 201);

  const { token, current } = await apply(admin, 'approved', stories.approved);
  assert.equal(current.academicVerification.decision, 'AWAITING_REQUIREMENTS');
  assert.equal(current.academicVerification.score, 100);
  await api('/api/mechanics/me/service-access', { token, status: 403 });
  const rejected = await apply(admin, 'rejected', stories.rejected);
  assert.equal(rejected.current.verificationStatus, 'REJECTED');
  assert.equal(rejected.current.academicVerification.score, 20);
  assert.equal(rejected.current.academicVerification.reason, 'MISMATCH');
  const unreadable = await apply(admin, 'reupload', stories.reupload);
  assert.equal(unreadable.current.verificationStatus, 'NEEDS_COMPLETION');
  assert.equal(unreadable.current.academicVerification.reason, 'UNREADABLE');
  assert.match(unreadable.current.reviewNotes, /re-upload/i);
  await post('/api/mechanics/me/submit', unreadable.token, { acceptPrivacy: true }, 400);
  console.log('Live submission API verified 100/100 awaiting requirements, 20/100 rejected, and unreadable awaiting re-upload.');

  const userId = current.userId;
  const submissionVersion = current.submissionVersion;
  const { questions } = await api('/api/mechanic-workflow/questions', { token: admin });
  const questionIds = questions.filter((question) => question.active && question.reviewStatus === 'APPROVED'
    && ['PETROL_ENGINES','SAFETY'].includes(question.specialization)).map((question) => question.id).slice(0, 2);
  assert.equal(questionIds.length, 2);
  const { test } = await post(`/api/mechanic-workflow/applications/${userId}/tests`, admin, {
    questionIds, submissionVersion,
  }, 201);
  const { profile } = await post(`/api/mechanics/admin/${userId}/interview/schedule`, admin, {
    method: 'IN_PERSON', location: 'Academic simulation', timeZone: 'Asia/Jerusalem', simulation: true,
    scheduledAt: new Date(Date.now() + 3600000).toISOString(), submissionVersion,
  });
  const appointment = { submissionVersion, scheduleId: profile.interviewScheduleId };
  await post('/api/mechanics/me/interview/confirm', token, appointment);
  await post(`/api/mechanic-workflow/tests/${test.id}/submit`, token, {
    answers: test.items.map(({ id }) => ({ itemId: id, answerIndex: 0 })),
  });
  await post(`/api/mechanic-workflow/tests/${test.id}/review`, admin, {
    assessment: 'PASSED', notes: 'Academic professional test passed.',
  });
  await post(`/api/mechanics/admin/${userId}/interview`, admin, {
    ...appointment, notes: 'Academic interview passed.', result: 'PASSED',
  });
  await post(`/api/mechanic-workflow/applications/${userId}/reviews`, admin, {
    submissionVersion, reviewed: true, documentId: current.documents.find((doc) => doc.kind === 'IDENTITY').id,
  });
  const waiting = await dossier(admin, userId);
  assert.equal(waiting.academicVerification.decision, 'AWAITING_REQUIREMENTS');
  results.approved.certificateReadyToReview = true;
  save();
  console.log('Professional assessment and interview passed; certificate review remains as the final gate.');
}

const requireApp = createRequire(path.join(repo, 'mobile/package.json'));

async function browserCheck(mode) {
  const { chromium, expect } = requireApp('@playwright/test');
  const channel = process.env.MOTEXA_ACADEMIC_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined);
  const browser = await chromium.launch({ channel, headless: true });
  async function page() {
    const context = await browser.newContext({ viewport: { width: 1220, height: 900 }, reducedMotion: 'reduce' });
    await context.addInitScript(() => localStorage.setItem('motexa_language', 'en'));
    const tab = await context.newPage();
    tab.setDefaultTimeout(25000);
    return tab;
  }
  function button(page, name) { return page.getByRole('button', { name, exact: true }); }
  async function login(page, role, credential) {
    await page.goto(preview + '/auth/login?selectedRole=' + role, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.getByRole('textbox', { name: 'Email address', exact: true }).fill(credential.email, { timeout: 120000 });
    await page.getByRole('textbox', { name: 'Password', exact: true }).fill(credential.password);
    await button(page, 'Enter workspace').click();
    await page.waitForURL(role === 'mechanics-admin' ? '**/mechanics-admin**' : '**/customer**', { timeout: 45000 });
  }
  let lastPage;
  try {
    const adminPage = lastPage = await page();
    await login(adminPage, 'mechanics-admin', reviewer);
    async function open(story) {
      const back = button(adminPage, 'Back to applications');
      if (await back.isVisible()) await back.click();
      const card = button(adminPage, 'Open mechanic profile: ' + story.fullName);
      if (!(await card.isVisible())) await adminPage.getByRole('tab', { name: 'Applications', exact: true })
        .or(button(adminPage, 'Applications')).first().click();
      await card.click();
      await expect(adminPage.getByText('Academic document verification', { exact: true })).toBeVisible({ timeout: 20000 });
    }
    await open(stories.rejected);
    await expect(adminPage.getByText('Automatically rejected', { exact: true })).toBeVisible();
    await expect(adminPage.getByText(/Match score 20\/100/)).toBeVisible();
    await expect(adminPage.getByText(/ID — Mismatch.*Name — Mismatch/)).toBeVisible();
    results.rejected.browser = true; save();

    await open(stories.reupload);
    if (mode === 'browser-before') {
      await expect(adminPage.getByText('Re-upload requested', { exact: true })).toBeVisible();
      results.reupload.browserRequest = true; save();
      await open(stories.approved);
      await expect(adminPage.getByText('Matched · professional requirements pending', { exact: true })).toBeVisible();
      await adminPage.getByRole('checkbox', { name: 'sample-17.jpg · Reviewed and clear', exact: true }).click();
      await expect(adminPage.getByText('Automatically approved', { exact: true })).toBeVisible({ timeout: 25000 });
      await expect(adminPage.getByText(/Match score 100\/100/)).toBeVisible();
      results.approved.browser = true; save();
      console.log('Mechanics Admin UI verified rejection, re-upload request, and automatic approval after clicking the last document review.');
      return;
    }

    await expect(adminPage.getByText('Matched · professional requirements pending', { exact: true })).toBeVisible();
    await expect(adminPage.getByText(/Match score 100\/100/)).toBeVisible();
    results.reupload.browserReplacement = true; save();

    const customerPage = lastPage = await page();
    await login(customerPage, 'customer', owner);
    await customerPage.getByRole('tab', { name: 'My requests', exact: true })
      .or(button(customerPage, 'My requests')).first().click();
    await button(customerPage, 'Online consultations').click();
    await button(customerPage, 'Private consultations').click();
    await button(customerPage, 'Find a specialist').click();
    await button(customerPage, 'Unknown problem').click();
    await button(customerPage, 'Invite one mechanic').click();
    await expect(customerPage.getByText('Verified online specialists', { exact: true })).toBeVisible();
    await expect(customerPage.getByText('Karim Eldor', { exact: true })).toBeVisible({ timeout: 20000 });
    await expect(customerPage.getByText('Nadia Telvan', { exact: true })).toHaveCount(0);
    await expect(customerPage.getByText('Lana Sorven', { exact: true })).toHaveCount(0);
    results.customerBrowser = true; save();
    console.log('Customer browser directory displayed only the approved mechanic.');
  } catch (error) {
    if (lastPage && !lastPage.isClosed()) {
      console.error('Last page: ' + lastPage.url());
      console.error((await lastPage.getByRole('button').allTextContents()).slice(0, 26).map((item) => item.trim()).join(' | '));
    }
    throw error;
  } finally {
    await browser.close();
  }
}

async function finish() {
  const admin = await auth(reviewer);
  const approval = await dossier(admin, results.approved.userId);
  assert.equal(approval.verificationStatus, 'VERIFIED');
  assert.equal(approval.academicVerification.decision, 'APPROVED');
  results.approved.status = approval.verificationStatus;
  results.approved.decision = approval.academicVerification.decision;
  const approvedToken = await auth({ email: stories.approved.email, password: fixturePassword });
  await api('/api/mechanics/me/service-access', { token: approvedToken });
  await put('/api/consultations/availability', approvedToken, { available: true });
  const customerToken = await auth(owner);
  const { mechanics } = await api('/api/customer/mechanics?mode=ONLINE', { token: customerToken });
  assert.ok(mechanics.some((item) => item.userId === approval.userId));
  assert.ok(!mechanics.some((item) => [results.rejected.userId, results.reupload.userId].includes(item.userId)));
  const specialists = await api('/api/consultations/mechanics', { token: customerToken });
  assert.ok(specialists.mechanics.some((item) => item.id === approval.userId && item.available));
  assert.ok(!specialists.mechanics.some((item) => [results.rejected.userId, results.reupload.userId].includes(item.id)));

  const userToken = await auth({ email: stories.reupload.email, password: fixturePassword });
  await upload(userToken, 'CERTIFICATE', 'sample-16-clear.png', undefined, replacements);
  await post('/api/mechanics/me/submit', userToken, { acceptPrivacy: true });
  const replacement = await dossier(admin, results.reupload.userId);
  assert.equal(replacement.verificationStatus, 'PENDING');
  assert.equal(replacement.academicVerification.decision, 'AWAITING_REQUIREMENTS');
  assert.equal(replacement.academicVerification.score, 100);
  assert.equal(replacement.submissionVersion, results.reupload.submissionVersion + 1);
  results.reupload.replacement = { status: replacement.verificationStatus, ...replacement.academicVerification };
  results.customerApi = true; save();
  console.log('Replacement verified at 100/100 on a new submission; live discovery excluded rejected and pending mechanics.');
}

const mode = process.argv[2];
if (mode === 'prepare') await prepare();
else if (mode === 'finish') await finish();
else if (mode === 'browser-before' || mode === 'browser-after') await browserCheck(mode);
else throw new Error('Choose prepare, browser-before, finish, or browser-after.');
