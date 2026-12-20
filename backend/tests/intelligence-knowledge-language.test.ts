import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {AutomotiveKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {knowledgeRecords} from '../src/intelligence/knowledge-base.js';
import {differentialRecords} from '../src/intelligence/differential-catalog.js';
import {assistLanguage,observationConfirmations} from '../src/intelligence/language-observations.js';
import {analyzeObservations} from '../src/intelligence/structured-evidence.js';

const base={make:'Fixture',model:'Example',fuel:'PETROL',year:2022};
const knowledge=new AutomotiveKnowledge();
const assess=(observation:string,language:'en'|'ar'='en',vehicle:typeof base&{transmission?:string}={...base})=>
  knowledge.assess({language,vehicle,observations:[observation],priorQuestions:[]});

test('catalog expands the actual index and chooses different differentials for known gearbox architecture',async()=>{
  assert(differentialRecords.length>=30);
  assert.equal(new Set(knowledgeRecords.map(record=>record.id)).size,knowledgeRecords.length);
  const message='The gearbox gives a jolt while changing gears.';
  const auto=await assess(message,'en',{...base,transmission:'AUTOMATIC'});
  const dct=await assess(message,'en',{...base,transmission:'DCT'});
  assert(auto.possibleCauses.some(cause=>cause.id==='automatic-shift-pressure-control'));
  assert(dct.possibleCauses.some(cause=>cause.id==='dct-launch-or-shift-control'));
  assert(!auto.possibleCauses.some(cause=>cause.id==='dct-launch-or-shift-control'));
  assert(!dct.possibleCauses.some(cause=>cause.id==='automatic-shift-pressure-control'));
});

test('independent mechanical and cabin symptoms retain separately cited differentials',async()=>{
  const result=await assess('The engine runs rough at cold start. One side blows hot while the other stays cold.');
  assert(result.possibleCauses.some(cause=>cause.id==='cold-start-combustion-imbalance'));
  assert(result.possibleCauses.some(cause=>cause.id==='hvac-side-temperature-control'));
  assert(result.possibleCauses.every(cause=>cause.supportingEvidence.length&&cause.citations.length));
});

test('model can clarify a paraphrase, and confirmation writes a driver observation instead of a model diagnosis',async()=>{
  const message='My car feels as though something is pulling it backward as I try to speed up.';
  let calls=0;
  const engine=new DiagnosticEngine({assess:async()=>{throw Error('unexpected legacy model');}},knowledge,undefined,
    new AutomotiveAssistant(async()=>{throw Error('no advisory');}),async({clauses})=>{
      calls++;
      return {observations:[{concept:'powerLoss',clause:0,quote:'pulling it backward'},{concept:'P0300',clause:0,quote:clauses[0]}]};
    });
  const response=await engine.assess({actorId:'test',message,language:'en',vehicle:base});
  const followup=observationConfirmations.find(question=>question.confirmsCue==='powerLoss')!;
  assert.deepEqual(response.followUpQuestions,[followup.prompt.en]);
  assert.equal(response.possibleCauses.length,0);
  assert.equal(response.decisionTrace?.languageInference?.status,'ACCEPTED_SELECTION');
  const answer=await engine.assess({actorId:'test',conversationId:response.conversationId,
    message:'Yes',language:'en',vehicle:base,answerTo:followup.prompt.en});
  assert(engine.reasoningFor(answer)?.state?.confirmedEvidence.some(item=>item.id==='powerLoss'&&item.source==='LINKED_ANSWER'));
  assert.equal(calls,1);
});

test('a fabricated quotation cannot become evidence and an emergency bypasses the model',async()=>{
  const statement='My car feels strange on the way home.';
  const missed=await assistLanguage(async()=>({observations:[{concept:'powerLoss',clause:0,quote:'my engine has no power'}]}),
    statement,'en',analyzeObservations([statement]));
  assert.deepEqual(missed.nominated,[]);
  const engine=new DiagnosticEngine({assess:async()=>{throw Error('unexpected legacy model');}},knowledge,undefined,
    new AutomotiveAssistant(async()=>{throw Error('unexpected advisory');}),async()=>{assert.fail('Model ran before safety')});
  const response=await engine.assess({actorId:'test',message:'Smoke is coming from my car traction battery case.',language:'en'});
  assert.equal(response.generation,'SAFETY_ONLY');
  assert.equal(response.safety.level,'EMERGENCY');
});

test('manufacturer bulletin is gated by model and year, and generic terms remain available',async()=>{
  const report=await assess('My diagnostic scan shows P0A80.','en',{make:'Toyota',model:'Prius',fuel:'HYBRID',year:2014});
  assert(report.possibleCauses.some(cause=>cause.id==='prius-battery-cooling-screen'));
  const other=await assess('My diagnostic scan shows P0A80.','en',{make:'Toyota',model:'Prius',fuel:'HYBRID',year:2024});
  assert(!other.possibleCauses.some(cause=>cause.id==='prius-battery-cooling-screen'));
  assert(other.reportedCodes.some(code=>code.code==='P0A80'&&code.known));
});

test('generic questions with symptom vocabulary use reviewed automotive guidance',async()=>{
  const assistant=new AutomotiveAssistant(async()=>{throw new Error('rules-only');},undefined,'rules');
  const engine=new DiagnosticEngine({assess:async()=>{throw new Error('unexpected legacy model');}},knowledge,undefined,assistant);
  const response=await engine.assess({actorId:'test',language:'en',vehicle:{...base,fuel:'PHEV'},
    message:'Explain in detail what the traction battery does and why the electric range estimate can drop in cold weather.'});
  assert.equal(response.assistant?.intent,'ADVISORY');
  assert.equal(response.possibleCauses.length,0);
  assert(response.assistant?.citations.length);
});
