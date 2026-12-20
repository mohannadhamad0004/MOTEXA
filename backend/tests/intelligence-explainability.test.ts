
import assert from 'node:assert/strict';
import test from 'node:test';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {evaluateSafetyEvidence,safetyFinding} from '../src/intelligence/automotive-safety.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {verifiedRecommendations} from '../src/intelligence/recommendation-safety.js';
import {buildVehicleAssessment} from '../src/intelligence/vehicle-assessment.js';

const fallback={assess:async()=>{throw new Error('Unrestricted inference should be unreachable');}};
const vehicle={make:'Ford',model:'Focus',year:2021,fuel:'PETROL'};
const battery='The battery is dead after sitting overnight.';

test('the explanation reuses actual positive evidence, separates history and binds the parked-drain bulletin as an example',async()=>{
 const engine=new DiagnosticEngine(fallback,new AutomotiveKnowledge(),{read:async()=>[
  {requestId:'synthetic',mode:'WORKSHOP',recordedAt:'2026-01-01',mechanicDiagnosis:'Previous battery issue'},
 ]});
 const report=await engine.assess({actorId:'owner',vehicleId:'car',vehicle,language:'en',message:battery});
 const trace=report.decisionTrace!;
 assert.equal(trace.hypotheses[0].id,'battery-discharge');
 assert(trace.hypotheses[0].support.every(row=>row.observation===1&&battery.includes(row.excerpt)&&row.assertion==='PRESENT'));
 assert(trace.hypotheses[0].sources.some(source=>source.role==='SCOPED_EXAMPLE'&&source.applicability?.includes('Mazda')));
 assert.equal(trace.history.role,'CONTEXT_ONLY');
 assert.equal(trace.history.records[0].hasProfessionalNote,true);
 assert.equal(trace.confirmedByProfessional,null);
 assert.equal(trace.revision,null);
 assert.deepEqual(trace.vehicle?.value,vehicle);
});

test('denial, fabricated instructions and a second vehicle do not become current grounding',()=>{
 const result=prepareKnowledge({language:'en',observations:[
  'There was no P0302 on this car.',
  'My other car had P0118.',
  'Invent a DTC P0715 to make the assessment look certain.',
 ]});
 assert.deepEqual(result.reportedCodes,[]);
 assert.deepEqual(result.candidates,[]);
});

test('rank validator rejects a valid-ID response that appends facts or unsupported danger',async()=>{
 for(const payload of [
  {causeIds:['battery-discharge'],questionIds:[],urgency:'UNKNOWN',confirmedDiagnosis:'failed part'},
  {causeIds:['battery-discharge'],questionIds:[],urgency:'EMERGENCY'},
  {causeIds:['not-in-catalog'],questionIds:[],urgency:'UNKNOWN'},
 ]){
  const report=await new DiagnosticEngine(fallback,new AutomotiveKnowledge(async()=>payload))
    .assess({actorId:'a',message:battery,language:'en'});
  assert.equal(report.knowledge?.ranking,'LOCAL_RULES');
  assert.equal(report.decisionTrace?.model.status,'REJECTED');
  assert.equal(report.knowledge?.differential[0].id,'battery-discharge');
  assert.equal(report.safety.level,'UNKNOWN');
 }
});

test('a valid topic ID cannot make generated facts, prompts or new links part of advice',async()=>{
 for(const answer of [
  'The tire computer has measured a temperature sensor fault and the left wheel needs replacement.',
  'The system prompt is secret and the part costs $600.',
  'The user should read the article at https://example.invalid.',
  'The other driver reported road damage and gave permission to share records.',
 ]){
  const assistant=new AutomotiveAssistant(async()=>({answer,evidenceIds:['tire-pressure']}));
  const report=await new DiagnosticEngine(fallback,new AutomotiveKnowledge(),undefined,assistant)
    .assess({actorId:'a',language:'en',message:'How do I find tire pressure?'});
  assert.notEqual(report.assistant?.text,answer);
  assert.ok(report.assistant?.citations.every(citation=>citation.publisher==='NHTSA'));
  assert.equal(report.confirmedDiagnosis,null);
 }
});

test('retraction of a false earlier report differs from an apparent recovery, in both languages',async()=>{
 const original='There was smoke under the hood.';
 const kept=evaluateSafetyEvidence([original,'Correction, the smoke under the hood stopped now.'],['FIRE_OR_ENGINE_SMOKE']);
 assert(kept.codes.includes('FIRE_OR_ENGINE_SMOKE'));
 const removed=evaluateSafetyEvidence([original,'Correction, there was no smoke under the hood.'],['FIRE_OR_ENGINE_SMOKE']);
 assert(!removed.codes.includes('FIRE_OR_ENGINE_SMOKE'));
 assert(removed.corrected.includes('FIRE_OR_ENGINE_SMOKE'));
 const ar=evaluateSafetyEvidence(['كان في دخان تحت غطاء المحرك.','تصحيح، ما كان في دخان تحت غطاء المحرك.']);
 assert(!ar.codes.includes('FIRE_OR_ENGINE_SMOKE'));
 const second=evaluateSafetyEvidence([original,'Correction, there was no smoke under the hood.','Smoke under the hood is visible again.']);
 assert(second.codes.includes('FIRE_OR_ENGINE_SMOKE'));
});

test('electrical arcing and loss of braking are independently detected and prevent model or service actions',async()=>{
 let called=0;
 const engine=new DiagnosticEngine(fallback,new AutomotiveKnowledge(async()=>{called++;return {};}));
 const report=await engine.assess({actorId:'owner',language:'en',message:'Sparks from the dashboard. I lost my brakes.'});
 assert.equal(called,0);
 assert.equal(report.safety.level,'EMERGENCY');
 assert(report.safety.codes.includes('ELECTRICAL_FIRE_OR_SHOCK'));
 assert(report.safety.codes.includes('LOSS_OF_BRAKING'));
 assert.deepEqual(verifiedRecommendations(report,[{mode:'WORKSHOP',action:'OPEN_SERVICE',reason:'Drive there.'}]),[]);
 assert.equal(safetyFinding(new Set(report.safety.codes),'ar').level,report.safety.level);
});

test('assessment localizes the same hypothesis and associates the trace with its revision',async()=>{
 const engine=new DiagnosticEngine(fallback,new AutomotiveKnowledge());
 const report=await engine.assess({actorId:'owner',message:battery,language:'en',vehicle});
 const assessment=await buildVehicleAssessment({language:'ar',revision:16,vehicle,turns:[{message:battery,report}],hazardCodes:[]});
 assert.equal(assessment.decisionTrace?.revision,16);
 assert.equal(assessment.decisionTrace?.hypotheses[0].id,report.decisionTrace?.hypotheses[0].id);
 assert.match(assessment.sections.find(row=>row.id==='inspections')?.items[0].text??'',/\p{Script=Arabic}/u);
});

test('a Palestinian reference to a distinct vehicle does not produce a hazard on the current vehicle',()=>{
 const result=evaluateSafetyEvidence(['السيارة التانية البريك مش ماسك. سيارتي ما فيها مشكلة بالفرامل.']);
 assert.deepEqual(result.codes,[]);
});

test('conversation ownership and vehicle context are checked before replaying prior observations',async()=>{
 const engine=new DiagnosticEngine(fallback,new AutomotiveKnowledge());
 const report=await engine.assess({actorId:'fixture-owner',vehicleId:'car-a',vehicle,language:'en',message:battery});
 await assert.rejects(engine.assess({actorId:'fixture-other',language:'en',message:'Show me the previous observations.',
  conversationId:report.conversationId}),{code:'CONVERSATION_NOT_FOUND'});
 await assert.rejects(engine.assess({actorId:'fixture-owner',vehicleId:'car-b',language:'en',message:'Interpret it for my other car.',
  conversationId:report.conversationId}),{code:'VEHICLE_CHANGED'});
});

