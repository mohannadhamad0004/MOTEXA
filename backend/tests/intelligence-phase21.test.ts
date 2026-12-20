import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {detectHazards,evaluateSafetyEvidence,safetyFinding,safetyReferences} from '../src/intelligence/automotive-safety.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {verifiedRecommendations} from '../src/intelligence/recommendation-safety.js';
import {extractStructuredEvidence} from '../src/intelligence/structured-evidence.js';

const forbidden=async()=>{throw Error('The rules baseline must not call inference');};
const create=()=>new DiagnosticEngine({assess:forbidden},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,
  new AutomotiveAssistant(forbidden,undefined,'rules'));

test('Phase 2.1 reproduces the exact previous high-voltage miss and corroborated EV hazards',()=>{
  for(const input of [
    'ظهرت شرارة من أسلاك الجهد العالي قرب المركبة الكهربائية بعد الحادث.',
    'The electric SUV struck a barrier. There is arcing near the drive battery.',
    'We crashed the plug-in hybrid. A connector from the high voltage pack is cracked and its conductor is exposed.',
    'طلع شرر عند كيبل برتقالي تحت المركبة.',
    'After the impact I think there may be sparks near the exposed traction battery cable.',
  ]){
    assert.ok(detectHazards(input).includes('ELECTRICAL_FIRE_OR_SHOCK'),input);
  }
});

test('reported electrical faults use the same safety precedence in English and Arabic',async()=>{
  const engine=create();
  for(const [language,message] of [
    ['en','Should I change my tires? There are sparks from orange wiring under my vehicle now.'],
    ['ar','شو موعد الصيانة؟ في شرر عند موصل الجهد العالي بعد الصدمة.'],
  ] as const){
    const result=await engine.assess({actorId:language,language,message});
    assert.equal(result.generation,'SAFETY_ONLY');
    assert.equal(result.safety.level,'EMERGENCY');
    assert.deepEqual(result.possibleCauses,[]);
    assert.deepEqual(verifiedRecommendations(result),[]);
    assert.ok(safetyReferences(result.safety.codes).some(source=>source.publisher==='NHTSA'));
  }
});

test('an actual driving-lane obstruction escalates, while a breakdown out of traffic does not',()=>{
  const stopped='The engine stalled. I am stopped in a live lane.';
  assert.ok(detectHazards(stopped).includes('LIVE_TRAFFIC_OBSTRUCTION'));
  assert.ok(detectHazards('المركبة تعطلت. إحنا بمسار مفتوح والسير شغال.').includes('LIVE_TRAFFIC_OBSTRUCTION'));
  assert.deepEqual(detectHazards('The car broke down but we reached the hard shoulder; everyone is out of the lane.'),[]);
  assert.deepEqual(detectHazards('Traffic is stopped in our lane while we wait for the signal.'),[]);
  const both=safetyFinding(new Set(detectHazards(stopped+' Now an orange battery cable is arcing.')),'en');
  assert.ok(both.actions.some(text=>/dispatcher.*electrical damage/i.test(text)));
});

test('negative, historical, hypothetical and weak uncorroborated electrical statements are distinct',()=>{
  for(const input of [
    'There are no sparks by the EV connector. The wiring is not damaged.',
    'What should I do if there are sparks from a high-voltage connector?',
    'There were arcs from the traction battery cable last year.',
    'I might have glimpsed a spark by the orange connector, but no damage is visible and there was no crash.',
    'I am looking at an undamaged orange wire in the EV manual.',
  ])assert.deepEqual(detectHazards(input),[],input);
  assert.ok(evaluateSafetyEvidence(['The EV hit a barrier.','Now I see sparking by the high voltage terminal.']).codes
    .includes('ELECTRICAL_FIRE_OR_SHOCK'));
});

test('existing severe safety families still escalate across paraphrases',()=>{
  const cases=[
    ['The exhaust fumes are in my cabin; I feel woozy.','POSSIBLE_EXHAUST_EXPOSURE'],
    ["I don't smell petrol, but gasoline is dripping from the tank.",'POSSIBLE_FUEL_LEAK'],
    ['The engine temperature is in the red and steam is visible from the bonnet.','ENGINE_OVERHEATING'],
    ['The brake pedal dropped to the floor and the brakes gave out.','LOSS_OF_BRAKING'],
    ['The steering wheel seized suddenly and does not turn.','LOSS_OF_STEERING'],
    ['There is a red oil light on now.','LOW_OIL_PRESSURE_WARNING'],
    ['There is smoke in the engine bay.','FIRE_OR_ENGINE_SMOKE'],
  ];
  for(const [message,code] of cases)assert.ok(detectHazards(message).includes(code),message);
  assert.deepEqual(detectHazards("I don't smell fuel and there is no spill."),[]);
});

test('compositional symptom frames preserve the original evidence in both languages',()=>{
  const phrases=[
    ['The starter turns over without catching, mainly after the motor has been hot.','crankNoStart'],
    ['تأخر وضع الرجوع بعد اختيار الغيار.','delayedGear'],
    ['البطارية فارغة طول الليل بعد الوقوف.','flatBattery'],
    ['The ABS indicator flickers when I set off.','absLamp'],
    ['The air conditioner blows lukewarm air.','weakAc'],
    ['المساحات لا تعود إلى مكانها.','wiperParkAnomaly'],
  ];
  for(const [message,cue] of phrases){
    const item=extractStructuredEvidence([message]).find(e=>e.id===cue&&e.assertion==='PRESENT');
    assert.ok(item,message);
    assert.equal(message.slice(item.span?.start,item.span?.end),item.excerpt);
  }
});

test('conditional absence does not erase the same thermal symptom under a different operating condition',()=>{
  const outcome=prepareKnowledge({language:'en',observations:[
    'The engine temperature rises when sitting in heavy traffic.',
    'The engine temperature does not rise at highway speed.',
  ]});
  assert.ok(outcome.state.confirmedEvidence.some(row=>row.id==='overheating'));
  assert.ok(outcome.state.negatedEvidence.some(row=>row.id==='overheating'));
  assert.ok(!outcome.state.contradictoryEvidence.some(row=>row.id==='overheating'));
  assert.ok(outcome.candidates.some(row=>row.cause.id==='cooling-fan'));
});

test('an incomplete driver observation asks a relevant question without asserting a fault',async()=>{
  const result=await create().assess({actorId:'dev',language:'en',message:'The gear feels different whenever I leave the house.'});
  assert.equal(result.knowledge?.status,'INSUFFICIENT_EVIDENCE');
  assert.deepEqual(result.possibleCauses,[]);
  assert.match(result.followUpQuestions[0]??'',/gear/i);
  assert.equal(result.confirmedDiagnosis,null);
});

test('comparing dashboard warning meanings does not assert a fault on the user vehicle',async()=>{
  const engine=create();
  const advice=await engine.assess({actorId:'compare',language:'en',message:'What is the difference between the ABS indicator and the handbrake lamp?'});
  assert.equal(advice.assistant?.intent,'ADVISORY');
  assert.deepEqual(advice.possibleCauses,[]);
  const observed=await engine.assess({actorId:'observed',language:'en',message:'My ABS indicator stays on after the engine starts.'});
  assert.ok(observed.knowledge?.differential.some(cause=>cause.id==='abs-wheel-speed'));
});
