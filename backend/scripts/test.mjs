// npm test: the backend suite on its own database, never on the development one.
//   1. NODE_ENV=test, always (set here, not by the caller).
//   2. A fresh `motexa_test` (or TEST_DATABASE_URL): dropped, migrated, then filled with a READ-ONLY copy of the dev data (the tests
//      need real cars, part maps and models). The dev database is only SELECTed from.
//   3. Meshy / Sketchfab can't be reached: no key, paid generation off, mock mode, a fetch guard; src/prisma.ts and the Meshy client
//      refuse a non-*_test database / a live call under NODE_ENV=test on their own too.
// Usage: npm test [-- tests/one.test.ts ...]
import 'dotenv/config';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cp, lstat, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dev = new URL(process.env.DATABASE_URL ?? '');
const test = new URL(process.env.TEST_DATABASE_URL ?? dev.href);
if (!process.env.TEST_DATABASE_URL) test.pathname = '/motexa_test';
const dbOf = u => decodeURIComponent(u.pathname.slice(1));
const devDb = dbOf(dev), testDb = dbOf(test);
if (!/^[a-z0-9_]+_test$/.test(testDb) || testDb === devDb) { console.error(`Refusing to run: the test database must be a separate *_test database (got "${testDb}").`); process.exit(1); }
const q = s => '"' + s.replaceAll('"', '""') + '"';
const clientFor = (url, expected, options) => {
  const client = new pg.Client({ connectionString: url.href, ...options });
  if (client.database !== expected) throw new Error('Database URL parameters override the requested database.');
  return client;
};
const verifyDatabase = async (client, expected) => {
  const { rows: [identity] } = await client.query('SELECT current_database() AS name');
  if (identity.name !== expected) throw new Error('Connected to an unexpected database.');
};

// 1) fresh test database
const admin = new URL(test.href); admin.pathname = '/postgres';
const root = clientFor(admin, 'postgres');
const to = clientFor(test, testDb);
const from = clientFor(dev, devDb, { options: '-c default_transaction_read_only=on' });
await root.connect();
await verifyDatabase(root, 'postgres');
await root.query(`DROP DATABASE IF EXISTS ${q(testDb)} WITH (FORCE)`);
await root.query(`CREATE DATABASE ${q(testDb)}`);
await root.end();
await to.connect();
await verifyDatabase(to, testDb);

// 2) schema from the migrations (same as every other environment)
const env = { ...process.env, NODE_ENV: 'test', DATABASE_URL: test.href, MOTEXA_TEST_RUN: '1' };
const migrate = spawnSync('npx prisma migrate deploy', { env, stdio: 'inherit', shell: true });
if (migrate.status !== 0) { console.error('prisma migrate deploy failed on the test database.'); process.exit(1); }

// 3) read-only copy of the dev rows (FK / trigger checks off while loading)
await from.connect();
await from.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
await verifyDatabase(from, devDb);
const { rows: [source] } = await from.query('SHOW transaction_read_only');
if (source.transaction_read_only !== 'on') throw new Error('Development snapshot connection must be read only.');
// RateLimit = runtime counters (login / signup), not data: the tests start with none
const { rows: tables } = await from.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT IN ('_prisma_migrations', 'RateLimit') ORDER BY tablename");
await to.query("SET session_replication_role = replica");
// data migrations insert defaults (fit zones...): replace them with the dev rows
await to.query(`TRUNCATE ${tables.map(t => 'public.' + q(t.tablename)).join(', ')} CASCADE`);
let copied = 0;
for (const { tablename: t } of tables) {
  const table = `public.${q(t)}`;
  const { fields } = await from.query(`SELECT * FROM ${table} LIMIT 0`);
  const columns = fields.map(({ name }) => q(name)).join(', ');
  const { rows: [{ data }] } = await from.query(`SELECT coalesce(json_agg(r), '[]'::json)::text AS data FROM ${table} r`);
  // Insert only source columns so defaults apply when a new migration is still pending in dev.
  const r = await to.query(`INSERT INTO ${table} (${columns}) SELECT ${columns} FROM json_populate_recordset(NULL::${table}, $1::json)`, [data]);
  copied += r.rowCount;
}
await to.query("SET session_replication_role = DEFAULT");
await from.query('COMMIT'); await from.end(); await to.end();
console.log(`Test database "${testDb}" ready (${tables.length} tables, ${copied} rows copied read-only from "${devDb}").`);

// 4) a backend of its own for the tests that call the HTTP API (never the dev server on :PORT), on the test database, with a
//    throwaway JWT secret so no test token is valid anywhere else
const devPort = Number(process.env.PORT) || 5000;
const port = await new Promise(res => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const childEnv = { ...env, OTP_HASH_SECRET: randomBytes(32).toString('hex'), JWT_SECRET: randomBytes(32).toString('hex'), VEHICLE3D_MODE: 'mock',
  MESHY_ALLOW_PAID_GENERATION: '0', MESHY_API_KEY: '', SKETCHFAB_API_TOKEN: '', LAHZA_SECRET_KEY: '', LAHZA_CURRENCY: '', LAHZA_CALLBACK_URL: '',
  API_URL: `http://127.0.0.1:${port}/api`, MOTEXA_DEV_PORT: String(devPort), MECHANIC_DOCUMENT_DIR: '.private/mechanic-documents',
  CORS_ALLOWED_ORIGINS: 'https://app.motexa.test',
  SMTP_HOST: '', RESEND_API_KEY: '' };

// Copy mutable fixture inputs so tests and the test API never write into the live asset tree.
const repo = await realpath(fileURLToPath(new URL('../../', import.meta.url)));
const privateDir = path.join(repo, '.private');
await mkdir(privateDir, { recursive: true });
if (await realpath(privateDir) !== privateDir) throw new Error('The test workspace must be inside the repository.');
const stage = await mkdtemp(path.join(privateDir, 'backend-suite-'));
const requiredInputs = ['backend/src', 'backend/tests', 'backend/scripts', 'backend/package.json', 'backend/tsconfig.json', 'backend/prisma',
  'backend/public', 'docs/3d', '3d-source/_batch.json', 'mobile/src', 'mobile/package.json'];
const optionalInputs = ['backend/storage/vehicle3d', 'backend/storage/provider-files', 'backend/storage/mechanic-documents',
  '.private/three-r160', '3d-source/audit/vehicle-model-audit.json', '3d-source/audit/stage-a/before.json', '3d-source/qa-standins',
  '3d-source/accessory-photos/test', '3d-source/rims/bbs-rs16'];
const cwd = path.join(stage, 'backend');
const files = process.argv.slice(2);
let server;
try {
  if (files.some(file => !/^tests[\\/][a-z0-9_-]+\.test\.(?:ts|mjs)$/i.test(file))) throw new Error('Pass a test file under backend/tests.');
  for (const name of [...requiredInputs, ...optionalInputs]) {
    const source = path.join(repo, name);
    if (optionalInputs.includes(name) && !(await lstat(source).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    }))) continue;
    await cp(source, path.join(stage, name), { recursive: true, dereference: true });
  }
  for (const name of ['backend/node_modules', 'mobile/node_modules/@playwright/test', 'mobile/node_modules/playwright',
    'mobile/node_modules/playwright-core', 'mobile/node_modules/typescript']) {
    const source = path.join(repo, name);
    const target = path.join(stage, name);
    await mkdir(path.dirname(target), { recursive: true });
    try {
      await symlink(source, target, process.platform === 'win32' ? 'junction' : 'dir');
    } catch (error) {
      if (!['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) throw error;
      await cp(source, target, { recursive: true, dereference: true });
    }
  }
  const imports = ['--import', './scripts/register-typescript.mjs', '--import', './scripts/test-no-paid-provider.mjs'];
  server = spawn(process.execPath, [...imports, 'src/server.ts'],
    { cwd, env: { ...childEnv, PORT: String(port) }, stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true });
  let up = false;
  for (let i = 0; i < 120 && !up && server.exitCode === null; i++) {
    try { up = (await fetch(`http://127.0.0.1:${port}/api/health`)).ok; } catch { /* Wait for the isolated API to start. */ }
    if (!up) await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!up) throw new Error('The test backend did not start.');
  console.log(`Test backend on :${port} (development ports blocked, asset writes isolated).`);
  const child = spawn(process.execPath, [...imports, '--test', '--test-concurrency=1',
    ...(files.length ? files : ['tests/*.test.ts', 'tests/*.test.mjs'])], { cwd, stdio: 'inherit', windowsHide: true, env: childEnv });
  const [code] = await once(child, 'close');
  process.exitCode = code ?? 1;
} finally {
  if (server && server.exitCode === null && server.signalCode === null) {
    const closed = once(server, 'close');
    server.kill();
    await closed;
  }
  if (path.dirname(await realpath(stage)) === privateDir) await rm(stage, { recursive: true, force: true, maxRetries: 3 });
}
