import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {interpretAnswer} from '../src/intelligence/adaptive-reasoning.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {extractStructuredEvidence} from '../src/intelligence/structured-evidence.js';
import {retrieveGuidance} from '../src/intelligence/automotive-guidance.js';

const vehicle={make:'Honda',model:'Civic',year:2020,fuel:'PETROL'};
const unavailable=async()=>{throw new Error('This development set uses the rules mode');};
const engine=()=>new DiagnosticEngine({assess:unavailable},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,
  new AutomotiveAssistant(unavailable,undefined,'rules'));

test('temperature predicates in both languages map to the same provisional cooling findings',async()=>{
  const en=await engine().assess({actorId:'en',vehicle,language:'en',message:
    'The heat gauge moves higher with the motor idling, but settles once traffic is moving again.'});
  const ar=await engine().assess({actorId:'ar',vehicle,language:'ar',message:
    'حرارة الماتور بتعلى عالإشارة وهو شغّال، وبعدها بتمشي السيارة وبترجع للقراءة المعتادة.'});
  assert.deepEqual(en.knowledge?.differential.map(cause=>cause.id),['cooling-fan','coolant-circulation']);
  assert.deepEqual(ar.knowledge?.differential.map(cause=>cause.id),en.knowledge?.differential.map(cause=>cause.id));
  for(const report of [en,ar]){
    assert.equal(report.safety.level,'UNKNOWN');
    assert.equal(report.confirmedDiagnosis,null);
  }
});

test('relief conditions do not turn a low-speed temperature report into a highway symptom',()=>{
  const evidence=extractStructuredEvidence(['Temperature is increasing while waiting at a light. It cools off as I pull away.']);
  const item=evidence.find(row=>row.id==='overheating'&&row.assertion==='PRESENT');
  assert.ok(item?.triggeringConditions?.includes('idle'));
  assert.ok(!item.triggeringConditions.includes('speed'));
  assert.ok(item.relievingConditions?.includes('speed'));
});

test('parked loss of charge has the same grounded differential in Arabic and English',()=>{
  for(const [language,message] of [
    ['en','The battery loses its charge after the car spends a night parked in the garage.'],
    ['ar','بعد ما خليتها مركونة عند البيت، البطارية بلا شحن.'],
  ] as const){
    const result=prepareKnowledge({language,vehicle,observations:[message]});
    const leading=result.candidates[0]?.cause;
    assert.equal(leading?.id,'battery-discharge');
    assert.ok(leading.supportingEvidence.some(e=>e.excerpt.length>5));
  }
});

test('a negated warning and an independent symptom do not become one finding',()=>{
  const result=prepareKnowledge({language:'en',vehicle,observations:[
    'No charging light came on. The car shakes at a steady highway speed.',
  ]});
  assert.equal(result.state.currentSymptoms.includes('chargingWarning'),false);
  assert.ok(result.state.currentSymptoms.includes('roadVibration'));
  assert.equal(result.candidates[0]?.cause.id,'wheel-balance');
});

test('a linked short condition narrows the earlier vibration, without assigning another fault',()=>{
  const question={id:'brake-only',prompt:{en:'Was it tied to braking?',ar:'هل ارتبط بالفرملة؟'},answeredBy:[]};
  const answer=interpretAnswer({question:question.prompt.ar,observation:2},'بس لما أضغط على الفرامل',question);
  assert.ok(answer.conditions.includes('braking'));
  assert.ok(answer.evidence.some(e=>e.id==='brakeVibration'&&e.assertion==='PRESENT'));
  assert.ok(answer.evidence.some(e=>e.id==='roadVibration'&&e.assertion==='ABSENT'));
});

test('EV battery roles use reviewed education without an automatic traction-battery diagnosis',()=>{
  const options=retrieveGuidance('What is a traction battery compared with an EV auxiliary battery?',vehicle);
  const battery=options.find(row=>row.id==='electrified-battery-roles');
  assert.equal(battery?.citation.publisher,'NHTSA');
});
