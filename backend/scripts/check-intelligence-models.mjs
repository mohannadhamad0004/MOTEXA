import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../models/ollama/', import.meta.url);
const lock = JSON.parse(await readFile(new URL('model-lock.json', root), 'utf8'));
const checked = new Set();

async function sha256(file) {
  const digest = createHash('sha256');
  for await (const bytes of createReadStream(file)) digest.update(bytes);
  return digest.digest('hex');
}

for (const { model, manifest, sha256: manifestDigest } of lock) {
  const file = new URL(manifest, root);
  assert.equal(await sha256(file), manifestDigest, `${model} manifest differs from the saved version`);
  const { config, layers } = JSON.parse(await readFile(file, 'utf8'));
  for (const { digest, size } of [config, ...layers]) {
    assert.match(digest, /^sha256:[a-f0-9]{64}$/);
    if (checked.has(digest)) continue;
    const blob = new URL('blobs/' + digest.replace(':', '-'), root);
    assert.equal((await stat(blob)).size, size, `Wrong asset size at ${fileURLToPath(blob)}`);
    assert.equal(await sha256(blob), digest.substring(7), `Wrong asset hash for ${model}`);
    checked.add(digest);
  }
  console.log(`${model} verified`);
}
