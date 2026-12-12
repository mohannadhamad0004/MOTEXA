import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import { indoorPosition, indoorReadout, indoorStepTarget, motionStepCounter, nextIndoorStep } from '../../mobile/src/components/indoor-journey-motion.ts';

import { distance, orderWorkshopsByDistance } from '../../mobile/src/components/workshop-distance.ts';

test('Workshop Visit uses the displayed GPS distances and keeps providers without coordinates', () => {
  const origin = { latitude: 32, longitude: 35 };
  const workshops = ['unmapped', 'farther', 'closer', 'also-unmapped'].map((userId) => ({ userId }));
  const distances = new Map([
    ['farther', distance(origin, { latitude: 32, longitude: 35.002 })],
    ['closer', distance(origin, { latitude: 32, longitude: 35.001 })],
  ]);
  assert.deepEqual(orderWorkshopsByDistance(workshops, distances).map(({ userId }) => userId),
    ['closer', 'farther', 'unmapped', 'also-unmapped']);
  assert.equal(workshops[0].userId, 'unmapped');
});

const destination = { latitude: 32.221, longitude: 35.254 };
const orderedSteps = [0, 1, indoorStepTarget];

test('two separated motion pulses publish every indoor step and decrease GPS distance and ETA', () => {
  const steps = [];
  const sample = motionStepCounter((step) => steps.push(step));
  for (const [z, time] of [[1, 0], [1.22, 75], [1, 155], [1.22, 200], [1, 315], [1.22, 440], [1, 600], [1.22, 800]]) {
    sample(0, 0, z, time);
  }
  assert.deepEqual(steps, [1, 2]);
  assert.equal(nextIndoorStep(-1, 2), 0);
  assert.equal(nextIndoorStep(0, 2), 1);
  assert.equal(nextIndoorStep(1, 2), 2);
  const readouts = orderedSteps.map((step) => indoorReadout(indoorPosition(destination, step), destination));
  assert.deepEqual(readouts.map(({ minutes }) => minutes), [2, 1, 0]);
  assert.ok(readouts[0].meters > readouts[1].meters && readouts[1].meters > 0);
  assert.equal(readouts[2].meters, 0);
});

test('GPS discovery and both indoor journeys through real routers with in-memory records', async (t) => {
  process.env.DATABASE_URL = 'postgresql://unused@127.0.0.1:1/never_connect';
  process.env.JWT_SECRET = 'gps-in-memory-test-fixture';
  process.env.NODE_ENV = 'development';
  const { prisma } = await import('../src/prisma.ts');
  const { default: mobile } = await import('../src/routes/mobile-service.routes.ts');
  const { default: workshop } = await import('../src/routes/workshop.routes.ts');

  const customer = { id: 'car-owner', role: 'CUSTOMER', status: 'ACTIVE', sessionVersion: 0 };
  const mechanic = { id: 'mechanic', role: 'MECHANIC', status: 'ACTIVE', sessionVersion: 0 };
  const workshopRow = {
    id: 'workshop', title: 'Workshop visit', mode: 'WORKSHOP', customerId: customer.id, mechanicId: mechanic.id,
    status: 'ACCEPTED', mechanic: { status: 'ACTIVE', mechanicProfile: {
      verificationStatus: 'VERIFIED', workshopLatitude: destination.latitude, workshopLongitude: destination.longitude,
    } },
  };
  const mobileRow = {
    id: 'mobile', title: 'Mobile service', mobileWorkflow: true, customerId: customer.id, mechanicId: mechanic.id,
    status: 'ACCEPTED', version: 1, customer: { fullName: 'Customer' }, mechanic: { fullName: 'Mechanic' },
    mobile: { stage: 'EN_ROUTE', ...destination, photos: [], mechanicLatitude: null, mechanicLongitude: null },
  };
  const notifications = [];
  let journey;
  const mocked = {
    user: { findUnique: async ({ where }) => [customer, mechanic].find((item) => item.id === where.id) },
    serviceRequest: {
      findMany: async () => [],
      findFirst: async ({ where }) => [workshopRow, mobileRow].find((row) =>
        row.id === where.id && (where.customerId ? row.customerId === where.customerId : row.mechanicId === where.mechanicId)),
      update: async ({ data }) => {
        mobileRow.status = data.status;
        mobileRow.version += data.version.increment;
        mobileRow.mobile = { ...mobileRow.mobile, ...data.mobile.update };
        return mobileRow;
      },
    },
    mechanicProfile: {
      updateMany: async () => ({}),
      findMany: async ({ where }) => {
        assert.equal(where.verificationStatus, 'VERIFIED');
        assert.equal(where.offersOnSite, true);
        assert.equal(where.specializations.has, 'PETROL_ENGINES');
        return Array.from({ length: 54 }, (_, index) => {
          const n = 53 - index;
          return { userId: 'mechanic-' + n, mobileLatitude: 32, mobileLongitude: 35.201 + n / 20000 };
        }).concat({ userId: 'outside-range', mobileLatitude: 32, mobileLongitude: 38 });
      },
    },
    workshopJourney: {
      findUnique: async () => journey,
      upsert: async ({ create, update }) => {
        journey = { sequence: 0, ...journey, ...(journey ? update : create), updatedAt: new Date() };
        return journey;
      },
      update: async ({ data }) => { journey = { ...journey, ...data, updatedAt: new Date() }; return journey; },
    },
    mobileService: {
      update: async ({ data }) => { mobileRow.mobile = { ...mobileRow.mobile, ...data }; return mobileRow.mobile; },
    },
    notification: {
      findFirst: async () => null,
      create: async ({ data }) => { notifications.push(data); return data; },
    },
    auditLog: { create: async () => ({}) },
    $queryRaw: async () => [],
    $transaction: async (operation) => operation(mocked),
  };
  for (const [key, value] of Object.entries(mocked)) {
    Object.defineProperty(prisma, key, { configurable: true, value });
  }

  const originalNow = Date.now;
  let now = originalNow();
  Date.now = () => now;
  t.after(() => { Date.now = originalNow; });

  async function call(router, user, method, url, body, expected = 200) {
    const token = jwt.sign({ sessionVersion: 0 }, process.env.JWT_SECRET, { subject: user.id, expiresIn: '10m' });
    const result = await new Promise((resolve, reject) => {
      router.handle({ method, url, body, headers: { authorization: 'Bearer ' + token } }, {
        locals: {}, statusCode: 200, setHeader() {},
        status(code) { this.statusCode = code; return this; },
        json(data) { resolve({ status: this.statusCode, data }); return this; },
      }, (error) => reject(error ?? new Error('Missing test route ' + url)));
    });
    assert.equal(result.status, expected, JSON.stringify(result.data));
    return result.data;
  }

  await t.test('mobile discovery sorts unrounded GPS distance and keeps every eligible pin', async () => {
    const { mechanics } = await call(mobile, customer, 'POST', '/mechanics/search', {
      destination: { latitude: 32, longitude: 35.22 },
      origin: { latitude: 32, longitude: 35.2 },
      specialization: 'PETROL_ENGINES',
    });
    assert.equal(mechanics.length, 54);
    assert.deepEqual(mechanics.slice(0, 3).map((item) => item.userId), ['mechanic-0', 'mechanic-1', 'mechanic-2']);
    assert.equal(mechanics[0].distanceKm, mechanics[1].distanceKm);
    assert.deepEqual(mechanics[1].discoveryPoint, { latitude: 32, longitude: 35.2 });
    assert.ok(!Object.hasOwn(mechanics[1], 'mobileLongitude'));
  });

  await t.test('Workshop Visit shares each step and arrival with the mechanic', async () => {
    const path = '/requests/workshop';
    const { session } = await call(workshop, customer, 'POST', path + '/start', { sharing: true, indoor: true });
    for (const step of orderedSteps) {
      now += 5000;
      const position = indoorPosition(destination, step);
      await call(workshop, customer, 'POST', path + '/point', {
        ...position, sequence: step + 1, accuracy: 10, capturedAt: now, session, indoor: true,
      });
      const [owner, professional] = await Promise.all([customer, mechanic].map((user) => call(workshop, user, 'GET', path)));
      assert.deepEqual(owner.location, professional.location);
      assert.equal(professional.location.indoor, true);
      assert.equal(indoorReadout(professional.location, destination).minutes, indoorStepTarget - step);
      if (step === 1) await call(workshop, customer, 'POST', path + '/test-arrive', { session }, 409);
    }
    await call(workshop, customer, 'POST', path + '/test-arrive', { session });
    for (const user of [customer, mechanic]) {
      const response = await call(workshop, user, 'GET', path);
      assert.equal(response.state, 'ARRIVED');
      assert.equal(response.location, null);
    }
    assert.ok(notifications.some(({ userId, kind }) => userId === mechanic.id && kind === 'WORKSHOP_CUSTOMER_ARRIVED'));
  });

  await t.test('Mobile Mechanic shares progress and reaches the existing arrival checkpoint', async () => {
    const path = '/requests/mobile';
    const { token } = await call(mobile, mechanic, 'POST', path + '/tracking/resume', { indoor: true });
    for (const step of orderedSteps) {
      now += 5000;
      const update = await call(mobile, mechanic, 'POST', path + '/tracking/position', {
        ...indoorPosition(destination, step), token, indoor: true, capturedAt: now,
      });
      assert.equal(update.accepted, true);
      const [owner, professional] = await Promise.all([customer, mechanic].map((user) => call(mobile, user, 'GET', path)));
      assert.deepEqual(owner.request.position, professional.request.position);
      assert.equal(owner.request.position.indoor, true);
      assert.equal(indoorReadout(owner.request.position, destination).minutes, indoorStepTarget - step);
      if (step === 1) await call(mobile, mechanic, 'POST', path + '/action', { action: 'ARRIVE', version: 1 }, 409);
    }
    await call(mobile, mechanic, 'POST', path + '/action', { action: 'ARRIVE', version: 1 });
    for (const user of [customer, mechanic]) {
      const { request } = await call(mobile, user, 'GET', path);
      assert.equal(request.stage, 'ARRIVED');
      assert.equal(request.position, null);
    }
    assert.ok(notifications.some(({ userId, kind }) => userId === customer.id && kind === 'MOBILE_SERVICE_ARRIVED'));
  });
});

