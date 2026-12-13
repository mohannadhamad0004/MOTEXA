// npm test: the backend suite on its own database, never on the development one.
//   1. NODE_ENV=test, always (set here, not by the caller).
//   2. Recreate `motexa_test` (or TEST_DATABASE_URL) from the seeded motexa_prep template.
//   3. Meshy / Sketchfab can't be reached: no key, paid generation off, mock mode, a fetch guard; src/prisma.ts and the Meshy client
//      refuse a non-*_test database / a live call under NODE_ENV=test on their own too.
// Usage: npm test [-- tests/one.test.ts ...]
import 'dotenv/config';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cp, lstat, mkdir, mkdtemp, readdir, realpath, rm, symlink } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const prep = new URL(process.env.DATABASE_URL ?? '');
prep.pathname = '/motexa_prep';
const test = new URL(process.env.TEST_DATABASE_URL ?? prep.href);
if (!process.env.TEST_DATABASE_URL) test.pathname = '/motexa_test';
const testDb = decodeURIComponent(test.pathname.slice(1));
if (!/^[a-z0-9_]+_test$/.test(testDb)) throw new Error('The test database must be a separate *_test database.');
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

// Copy the prepared database as a template so the removal migration only runs there.
const source = clientFor(prep, 'motexa_prep', { options: '-c default_transaction_read_only=on' });
await source.connect();
try {
  await verifyDatabase(source, 'motexa_prep');
  // Every migration folder must be finished on prep, or the copy would miss columns and tests would fail confusingly.
  const folders = (await readdir(new URL('../prisma/migrations/', import.meta.url), { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name);
  const { rows } = await source.query('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL');
  const done = new Set(rows.map(row => row.migration_name));
  const missing = folders.filter(name => !done.has(name));
  if (missing.length) throw new Error(`Run npx prisma migrate deploy on motexa_prep first: ${missing.join(', ')}`);
} finally {
  await source.end();
}
const admin = new URL(test.href); admin.pathname = '/postgres';
const root = clientFor(admin, 'postgres');
const to = clientFor(test, testDb);
await root.connect();
try {
  await verifyDatabase(root, 'postgres');
  const { rows: [{ connected }] } = await root.query(
    "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE datname = 'motexa_prep') AS connected",
  );
  if (connected) throw new Error('Stop the prep API before recreating the test database.');
  await root.query(`DROP DATABASE IF EXISTS ${q(testDb)} WITH (FORCE)`);
  await root.query(`CREATE DATABASE ${q(testDb)} TEMPLATE motexa_prep`);
} finally {
  await root.end();
}
await to.connect();
try {
  await verifyDatabase(to, testDb);
  await to.query('TRUNCATE "RateLimit"');
} finally {
  await to.end();
}
const env = { ...process.env, NODE_ENV: 'test', DATABASE_URL: test.href, MOTEXA_TEST_RUN: '1' };
console.log(`Test database "${testDb}" ready from the motexa_prep template.`);

// A backend of its own for the tests that call the HTTP API, on the test database, with a
//    throwaway JWT secret so no test token is valid anywhere else
const devPort = Number(process.env.PORT) || 5000;
const port = await new Promise(res => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const childEnv = { ...env, OTP_HASH_SECRET: randomBytes(32).toString('hex'), JWT_SECRET: randomBytes(32).toString('hex'), VEHICLE3D_MODE: 'mock',
  MESHY_ALLOW_PAID_GENERATION: '0', MESHY_API_KEY: '', SKETCHFAB_API_TOKEN: '', LAHZA_SECRET_KEY: '', LAHZA_CURRENCY: '', LAHZA_CALLBACK_URL: '',
  API_URL: `http://127.0.0.1:${port}/api`, MOTEXA_DEV_PORT: String(devPort),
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
const optionalInputs = ['backend/storage/vehicle3d', 'backend/storage/provider-files',
  '.private/three-r160', '3d-source/audit/vehicle-model-audit.json', '3d-source/audit/stage-a/before.json', '3d-source/qa-standins',
  '3d-source/accessory-photos/test', '3d-source/rims/bbs-rs16'];
const cwd = path.join(stage, 'backend');
const files = process.argv.slice(2);
let server;
try {
  if (files.some(file => !/^tests[\\/][a-z0-9_-]+\.test\.(?:ts|mjs)$/i.test(file))) throw new Error('Pass a test file under backend/tests.');
  const prepAssets = process.env.MOTEXA_PREP_ASSETS ? await realpath(process.env.MOTEXA_PREP_ASSETS) : null;
  if (prepAssets && !prepAssets.startsWith(privateDir + path.sep)) throw new Error('Prep assets must be inside .private.');
  for (const name of [...requiredInputs, ...optionalInputs]) {
    const root = prepAssets && (name === 'backend/public' || name.startsWith('backend/storage/')) ? prepAssets : repo;
    const source = path.join(root, name);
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
