import assert from 'node:assert/strict';
import {test} from 'node:test';
import {prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {analyzeObservations} from '../src/intelligence/structured-evidence.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {decideService} from '../src/intelligence/service-decision.js';

const petrol={make:'Toyota',model:'Corolla',year:2020,fuel:'PETROL'};
const prepare=(observations:string[],fuel='PETROL')=>
  prepareKnowledge({language:'en',observations,vehicle:{...petrol,fuel}});
const unavailable=async()=>{throw Error('Inference is disabled');};

test('separates engine load symptoms from RPM and road-speed mismatch',()=>{
  const loss='The car struggles to pull uphill.';
  assert.ok(!prepare([loss]).candidates.length);
  assert.equal(prepare([loss,'The engine stumbles while accelerating.']).candidates[0]?.cause.id,'load-related-engine-performance');
  const mismatch='The revs jump but the car hardly picks up speed.';
  const result=prepare([loss,mismatch]);
  assert.equal(result.candidates[0]?.cause.id,'driveline-transfer-pattern');
  assert.ok(!result.candidates.some(x=>x.cause.id==='load-related-engine-performance'));
  assert.equal(prepare([loss,mismatch,'It has a manual gearbox.']).candidates[0]?.cause.id,'manual-clutch-transfer');
  assert.ok(!prepare([loss,mismatch,'It has a manual gearbox.','Correction: it is an automatic transmission.'])
    .candidates.some(x=>x.cause.id==='manual-clutch-transfer'));
});

test('AC and DC outcomes stay separate and plug-in records require compatible saved powertrain',()=>{
  const message='DC fast charging fails, but AC charging works at home.';
  const result=prepare([message],'BEV');
  assert.equal(result.candidates[0]?.cause.id,'plug-in-dc-charge-path');
  assert.ok(!result.candidates.some(x=>x.cause.id==='plug-in-ac-charge-path'));
  assert.ok(!prepare([message],'PETROL').candidates.some(x=>x.cause.system==='electric-charging'));
  assert.ok(!prepare([message,'Correction: DC charging works normally.'],'BEV')
    .candidates.some(x=>x.cause.id==='plug-in-dc-charge-path'));
  assert.ok(!prepare(['The heater works on AC while driving.'],'BEV')
    .candidates.some(x=>x.cause.system==='electric-charging'));
});

test('localized repeated tire-pressure loss and HVAC outlet mismatch remain independently scoped',()=>{
  const one='الكفر الخلفي شمال بنقص هوا كل أسبوع.';
  const two='أختار فتحات الرجلين لكن الهوا بيضل بس على الزجاج.';
  const result=prepare([one,two]);
  assert.ok(result.candidates.some(x=>x.cause.id==='single-tire-pressure-loss'));
  assert.ok(result.candidates.some(x=>x.cause.id==='hvac-air-distribution'));
  assert.ok(!analyzeObservations(['One tire does not lose pressure every week.']).evidence
    .some(x=>x.id==='tirePressureLoss'&&x.assertion==='PRESENT'));
  assert.ok(!analyzeObservations(['The air is cold enough and the windshield vent works.']).evidence
    .some(x=>x.id==='ventModeMismatch'));
});

test('the Corolla axle example is gated by saved make and model and codes alone do not prove damage',()=>{
  const observation='There is repeated clicking while turning sharply.';
  assert.ok(prepare([observation]).candidates.some(x=>x.cause.id==='toyota-turning-axle-check'));
  const other=prepareKnowledge({language:'en',observations:[observation],vehicle:{...petrol,model:'Camry'}});
  assert.ok(!other.candidates.some(x=>x.cause.id==='toyota-turning-axle-check'));
  const code=prepare(['The scanner lists P0730.']);
  assert.ok(code.reportedCodes.some(x=>x.code==='P0730'&&x.known));
  assert.ok(!code.candidates.some(x=>x.cause.id==='driveline-transfer-pattern'));
});

test('answered load clarification uses prior context while an independent hazard still takes priority',async()=>{
  const engine=new DiagnosticEngine({assess:unavailable},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,
    new AutomotiveAssistant(unavailable,undefined,'rules'));
  const first=await engine.assess({actorId:'demo',language:'en',message:'My car loses power while climbing uphill.',vehicle:petrol});
  assert.equal(first.decisionTrace?.followUpIds?.[0],'p4-load-behavior');
  const second=await engine.assess({actorId:'demo',language:'en',conversationId:first.conversationId,
    answerTo:first.followUpQuestions[0],message:'Rev counter rises but the car does not gain speed.'});
  assert.equal(second.answeredQuestion,first.followUpQuestions[0]);
  assert.equal(second.knowledge?.differential[0]?.id,'driveline-transfer-pattern');
  const urgent=await engine.assess({actorId:'demo',language:'en',conversationId:first.conversationId,
    message:'Now flames are coming from under the hood.'});
  assert.equal(urgent.generation,'SAFETY_ONLY');
  assert.equal(decideService(urgent,petrol,{messages:['Flames are coming from under the hood.']}).primary,'EMERGENCY');
});

