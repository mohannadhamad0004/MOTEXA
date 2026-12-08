// A fit must FAIL when the part cannot actually be seen (REAL viewer code, headless, local Three.js; like rims-viewer.test.mjs):
//  1. a stock piece in front of the wheels that the wheel detection does not take off (a "brake" disc just outboard of each tyre, the shape
//     of the W210 bug): the rims behind it measure PERFECT on clip / gap, so fitQA's Seen check must refuse the fit;
//  2. the W210 (Sketchfab import whose rim faces are called "Tire_Hub"): the stock rim faces are taken off, so the new rims are seen and sit
//     on the wheel centres at a wheel's size.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process'; import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'; import { resolve } from 'node:path';
import { ROOT, loadTS } from '../scripts/vehicle-audit-lib.mjs';

const { CAR_MODELS } = loadTS(resolve(ROOT, 'mobile/src/features/car3d/models.ts'));
const RIM = resolve(ROOT, '3d-source/rims/bbs-rs16/rim.glb'); // CC BY test rim (not in git)
const W210 = 'manual-784c0eeb-0a98-46e6-a7ee-df87bb23b844-73eb4209497c0413';
const TMP = resolve(ROOT, 'backend/.private/rims-seen-test');
const skip = !existsSync(RIM) || !existsSync(resolve(ROOT, '.private/three-r160/package')) ? 'test rim or local Three.js missing' : false;
test.after(() => rmSync(TMP, { recursive: true, force: true }));
// the W210's automatic wheel proposal (part map of this exact file; the app gets it with the catalog entry)
const PROPOSAL = { [W210]: { ids: ['m32c1', 'm33c0', 'm32c0', 'm35c0', 'm31c1', 'm11c0', 'm31c0', 'm10c0'], confidence: 0.9 } };
function fit(key, extra = []) {
  const dir = resolve(TMP, key.slice(0, 30) + extra.join('')); mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'config.json'), JSON.stringify({ ...CAR_MODELS.find(m => m.key === key), ...(PROPOSAL[key] ? { rimProposal: PROPOSAL[key] } : {}) })); writeFileSync(resolve(dir, 'kit.json'), JSON.stringify({ type: 'RIMS', size: { rimInches: 17 } }));
  try {
    const out = execFileSync(process.execPath, [resolve(ROOT, 'backend/scripts/accessory-fit-check.mjs'), `--car=${resolve(ROOT, 'backend/public/3d', key + '.glb')}`, `--config=${resolve(dir, 'config.json')}`,
      `--part=${RIM}`, `--kit=${resolve(dir, 'kit.json')}`, `--out=${dir}`, '--views=fit', ...extra], { encoding: 'utf8', timeout: 240_000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    return JSON.parse(out.trim().split('\n').pop());
  } catch (e) { return { error: String(e.stderr ?? e).match(/Error: ([^\n]*)/)?.[1] ?? String(e) }; }
}

test('rims behind a stock piece that is not taken off are refused: the part cannot be seen', { skip }, () => {
  const r = fit('bmw-3-series-e36', ['--cover-wheels']);
  assert.match(r.error ?? '', /can be seen.*test_brake_cover/, JSON.stringify(r).slice(0, 400));
  const one = fit('bmw-3-series-e36', ['--cover-wheels=FR']); // one hidden wheel is enough, even when the car as a whole shows
  assert.match(one.error ?? '', /can be seen \(FR\)/, JSON.stringify(one).slice(0, 400));
  const clean = fit('bmw-3-series-e36'); // the same car without the cover passes, and says how much of the rims shows
  assert.equal(clean.error, undefined, clean.error); assert.ok(clean.fit.qa.seen.seen >= 0.6, JSON.stringify(clean.fit.qa.seen));
});

test('W210: the stock "Tire_Hub" rim faces are taken off, the new rims are seen, on the wheel centres, at a wheel size', { skip: skip || (!existsSync(resolve(ROOT, 'backend/public/3d', W210 + '.glb')) && 'W210 model missing') }, () => {
  const r = fit(W210);
  assert.equal(r.error, undefined, r.error);
  const qa = r.fit.qa;
  assert.ok(qa.ok && qa.seen.seen >= 0.6, `seen ${JSON.stringify(qa.seen)}`);
  assert.equal(qa.onWheels.length, 4);
  for (const w of qa.onWheels) { assert.ok(w.offMm <= 15, `${w.wheel} ${w.offMm} mm off`); assert.ok(w.sizeRatio >= 0.5 && w.sizeRatio <= 0.95, `${w.wheel} size ${w.sizeRatio}`); }
  assert.ok(r.fit.replaces.hidden >= 10, `tyres, discs and the 4 Tire_Hub rim faces hidden: ${r.fit.replaces.hidden}`);
});
