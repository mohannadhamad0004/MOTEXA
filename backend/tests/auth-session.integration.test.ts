import assert from 'node:assert/strict';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import {randomBytes, randomUUID} from 'node:crypto';
import {test} from 'node:test';

test('existing roles keep their access behavior and renewable sessions rotate, expire, and revoke', async t => {
  const database = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
  if (process.env.MOTEXA_SESSION_TEST !== '1' || database?.hostname !== '127.0.0.1' ||
      database.pathname !== '/motexa_restore' || !database.port || database.port === '5433') {
    t.skip('Requires an isolated MOTEXA restore database on loopback with AuthSession applied.');
    return;
  }
  process.env.MOTEXA_SESSION_RENEWAL_ENABLED = 'true';
  process.env.JWT_SECRET = randomBytes(48).toString('hex');
  const {default: express} = await import('express');
  const {default: jwt} = await import('jsonwebtoken');
  const {default: argon2} = await import('argon2');
  const {prisma} = await import('../src/prisma.js');
  const {default: authRoutes} = await import('../src/routes/auth.routes.js');
  const {requireAuth} = await import('../src/middleware/auth.middleware.js');
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.get('/session-check', requireAuth, (_req, res) => res.json({role: res.locals.authUser.role}));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const ids: string[] = [];
  const password = 'Session-test-Only-9!';
  const passwordHash = await argon2.hash(password);
  async function post(route: string, body: unknown) {
    return fetch(base + '/api/auth/' + route, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body)});
  }
  const get = (route: string, token: string) => fetch(base + route, {headers: {Authorization: 'Bearer ' + token}});

  try {
    for (const role of ['CUSTOMER','MECHANIC','ADMIN','SUPER_ADMIN','PARTS_PROVIDER','TOW_PROVIDER'] as const) {
      await t.test(role, async () => {
        const email = 'session-' + randomUUID() + '@example.invalid';
        const user = await prisma.user.create({data: {email, passwordHash, role, status: 'ACTIVE', fullName: 'Session Test',
          ...(role === 'ADMIN' ? {adminPermissions: {create: {permission: 'MANAGE_MECHANICS'}}} : {})}, select: {id: true}});
        ids.push(user.id);
        const renewable = !['PARTS_PROVIDER','TOW_PROVIDER'].includes(role);
        const oldLogin = await post('login', {email, password});
        assert.equal(oldLogin.status, 200);
        const legacy = await oldLogin.json();
        assert.equal(legacy.refreshToken, undefined);
        assert.equal((await get('/session-check', legacy.accessToken)).status, 200);

        const login = await post('login', {email, password, renewableSession: true});
        assert.equal(login.status, 200);
        const first = await login.json();
        const info = await get('/api/auth/me', first.accessToken);
        assert.equal(info.status, renewable ? 200 : 403);
        if (!renewable) {
          assert.equal(first.refreshToken, undefined);
          return;
        }
        assert.equal(first.accessExpiresIn, 900);
        if (role === 'ADMIN') assert.deepEqual((await info.json()).user.adminPermissions, [{permission: 'MANAGE_MECHANICS'}]);
        const claims = jwt.decode(first.accessToken);
        assert.ok(claims && typeof claims !== 'string' && typeof claims.sid === 'string');
        const sessionId = claims.sid;
        const stored = await prisma.authSession.findUniqueOrThrow({where: {id: sessionId}});
        assert.notEqual(stored.refreshHash, first.refreshToken);
        assert.match(stored.refreshHash, /^[a-f0-9]{64}$/);

        const race = await Promise.all(Array.from({length: 2}, () => post('session/refresh', {refreshToken: first.refreshToken})));
        assert.deepEqual(race.map(result => result.status).sort(), [200, 401]);
        const winner = await race.find(result => result.ok)!.json();
        assert.notEqual(winner.refreshToken, first.refreshToken);
        assert.equal((await post('session/refresh', {refreshToken: first.refreshToken})).status, 401);
        assert.equal((await get('/session-check', winner.accessToken)).status, 200);
        assert.equal((await post('session/revoke', {refreshToken: winner.refreshToken})).status, 204);
        assert.equal((await get('/session-check', winner.accessToken)).status, 401);
        assert.equal((await post('session/refresh', {refreshToken: winner.refreshToken})).status, 401);
        assert.equal((await get('/session-check', legacy.accessToken)).status, 200);

        const next = await (await post('login', {email, password, renewableSession: true})).json();
        await prisma.authSession.updateMany({where: {userId: user.id}, data: {expiresAt: new Date(0)}});
        assert.equal((await post('session/refresh', {refreshToken: next.refreshToken})).status, 401);
        assert.equal((await get('/session-check', next.accessToken)).status, 401);

        const changed = await (await post('login', {email, password, renewableSession: true})).json();
        await prisma.user.update({where: {id: user.id}, data: {sessionVersion: {increment: 1}}});
        assert.equal((await get('/session-check', changed.accessToken)).status, 401);
        assert.equal((await post('session/refresh', {refreshToken: changed.refreshToken})).status, 401);
      });
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await prisma.user.deleteMany({where: {id: {in: ids}}});
    await prisma.$disconnect();
  }
});

