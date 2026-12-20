import assert from 'node:assert/strict';
import {test} from 'node:test';
import {evaluateSafetyEvidence as assess} from '../src/intelligence/automotive-safety.js';

const electrical='ELECTRICAL_FIRE_OR_SHOCK';
const exposure='POSSIBLE_EXHAUST_EXPOSURE';
const overheating='ENGINE_OVERHEATING';

test('optical discharge reported from a high-voltage conductor is urgent in both languages',()=>{
  for(const report of [
    'I see flashes coming from the traction battery cable after the impact.',
    'شفت وميض طالع من كيبل الجهد العالي بعد الاصطدام.',
  ]) assert.ok(assess([report]).codes.includes(electrical),report);
});

test('reflection, a warning lamp, a denied discharge and another vehicle remain distinct',()=>{
  for(const report of [
    'There is no flash from the high voltage connector.',
    'A light flashes on the dashboard beside the battery icon.',
    'There are reflections on the plastic cover over the traction battery.',
    'What if there were flashes from the high voltage cable after a crash?',
    'كان في وميض من موصل الجهد العالي في سيارة صاحبي.',
    'I see a flash from the camera. The traction battery is across the room.',
  ]) assert.ok(!assess([report]).codes.includes(electrical),report);
});

test('reported exhaust flow into occupied space is distinct from illness alone and fumes outside',()=>{
  for(const report of [
    'Tailpipe fumes are seeping into our passenger compartment, and I feel faint and dizzy.',
    'غازات العادم بتتسرب الى المقصورة والراكب عنده دوخة.',
  ]) assert.ok(assess([report]).codes.includes(exposure),report);
  for(const report of [
    'I feel dizzy and the fumes are outside by the bumper.',
    'Exhaust gas leaks outside next to the cabin, and I feel dizzy.',
    'No tailpipe fumes are flowing into our cabin, but I feel dizzy.',
  ]) assert.ok(!assess([report]).codes.includes(exposure),report);
  const odor=assess(['Exhaust fumes are flowing into the passenger compartment.']);
  assert.ok(odor.codes.includes('EXHAUST_IN_CABIN'));
  assert.ok(!odor.codes.includes(exposure));
});

test('temperature thresholds distinguish below-limit readings from red-zone events and retain genuine hazards',()=>{
  for(const report of [
    'The engine temp remained under the red mark.',
    'The gauge never went into the red.',
    'مؤشر الحرارة بقي أقل من الأحمر.',
    'عداد الحرارة ظل تحت المنطقة الحمراء.',
  ]) assert.ok(!assess([report]).codes.includes(overheating),report);
  for(const report of [
    'The temperature gauge reached the red.',
    'مؤشر الحرارة وصل للمنطقة الحمراء.',
  ]) assert.ok(assess([report]).codes.includes(overheating),report);
  assert.ok(assess(['The temperature gauge went into the red.','The gauge is below the red now.']).codes.includes(overheating));
});
