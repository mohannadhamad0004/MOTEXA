import assert from 'node:assert/strict';
import {test} from 'node:test';
import {evaluateSafetyEvidence, safetyFinding} from '../src/intelligence/automotive-safety.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';

const exposure='POSSIBLE_EXHAUST_EXPOSURE';
const cabin='EXHAUST_IN_CABIN';

test('affirmed cabin exposure and acute symptoms require immediate action across language variants',()=>{
  for(const [language,report] of [
    ['ar','يشعر السائق بدوار شديد بعدما تسربت غازات العادم إلى المقصورة.'],
    ['ar','ريحة العادم داخل السيارة وأنا صرت دايخ.'],
    ['en','Exhaust fumes are entering my cab. My passenger feels faint.'],
    ['ar','Exhaust gases داخل السيارة، عندي دوار.'],
  ] as const){
    const finding=safetyFinding(new Set(evaluateSafetyEvidence([report]).codes),language);
    assert.equal(finding.level,'EMERGENCY',report);
    assert.ok(finding.codes.includes(exposure),report);
    assert.match(finding.actions.join(' '),language==='ar'?/هوا نقي.*الطوارئ/u:/fresh air.*emergency services/u);
  }
});

test('absent, hypothetical and spatially unrelated symptoms do not trigger medical escalation',()=>{
  for(const [report,expected] of [
    ['غازات العادم داخل السيارة لكن الراكب لا يشكو من دوار.',[cabin]],
    ['ما في غازات عادم داخل السيارة والراكب عنده دوار.',[]],
    ['لو دخل عادم للمقصورة وصار عندي دوار، شو المفروض أسوي؟',[]],
    ['Exhaust fumes are in my car. My wife is nauseous at work.',[cabin]],
    ['There is exhaust inside. Nobody feels sick or dizzy.',[]],
    ['I can smell exhaust in the cabin. No one felt faint.',[cabin]],
  ] as const) assert.deepEqual(evaluateSafetyEvidence([report]).codes,expected,report);
});

test('safety receives raw prior turns even when diagnostic context excluded them',async()=>{
  const engine=new DiagnosticEngine({assess:async()=>{throw new Error('Safety should run before diagnosis');}});
  const result=await engine.assess({actorId:'driver',language:'en',message:'Exhaust fumes are inside the vehicle.'},{
    id:'case',observations:[],safetyObservations:['The passenger next to me has started to feel lightheaded.'],
    hazards:[],questions:[],
  });
  assert.equal(result.generation,'SAFETY_ONLY');
  assert.ok(result.safety.codes.includes(exposure));
});

test('independent safety links recent reports and preserves the warning after apparent recovery',()=>{
  const report=['I noticed exhaust fumes inside our cabin.','The driver has a headache and feels dizzy.'];
  assert.ok(evaluateSafetyEvidence(report).codes.includes(exposure));
  assert.ok(evaluateSafetyEvidence([...report,'The headache went away once we left the car.']).codes.includes(exposure));
  const correction=['في ريحة عادم داخل المركبة.','تصحيح: ما في ريحة عادم داخل المركبة. الراكب دايخ.'];
  assert.deepEqual(evaluateSafetyEvidence(correction,[cabin]).codes,[]);
});

test('impaired braking and a persistent vehicle odor escalate without assuming a fire',()=>{
  const examples=[
    ['The brakes still engage but are considerably less effective.','REDUCED_BRAKING'],
    ['البريكات لسه بتمسك بس صارت أضعف من العادة.','REDUCED_BRAKING'],
    ['مع كبسة الفرامل السيارة بالكاد بتخف.','LOSS_OF_BRAKING'],
    ['An acrid burning odor is coming from the dashboard.','STRONG_VEHICLE_BURNING_ODOR'],
    ['في ريحة حرق مستمرة من الكبوت.','STRONG_VEHICLE_BURNING_ODOR'],
  ];
  for(const [message,code] of examples){
    const safety=safetyFinding(new Set(evaluateSafetyEvidence([message]).codes),'en');
    assert.ok(safety.codes.includes(code),message);
  }
  for(const message of [
    'The brakes feel normal but the headlights seem weaker.',
    'There is no strong burning smell inside the car.',
    'Smelled burnt toast at home. The car is fine.',
  ]) assert.equal(safetyFinding(new Set(evaluateSafetyEvidence([message]).codes),'en').level,'UNKNOWN',message);
});
