import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {decideService} from '../src/intelligence/service-decision.js';
import type {DiagnosticResult} from '../src/intelligence/contracts.js';

const vehicle={make:'Toyota',model:'Corolla',year:2020,fuel:'PETROL'};
const report:DiagnosticResult={conversationId:'case',language:'en',generation:'KNOWLEDGE_ONLY',
  confirmedDiagnosis:null,safety:{level:'UNKNOWN',source:'NONE',codes:[],warning:null,actions:[]},
  reportedSymptoms:[],possibleCauses:[],followUpQuestions:[]};

test('commuting in traffic is not an unsafe roadside location without immobilization',()=>{
  const route=(...messages:string[])=>decideService(report,vehicle,{messages}).primary;
  assert.equal(route('The temperature goes up in traffic and falls when I move. I want a workshop visit.'),'WORKSHOP');
  assert.equal(route('I cannot move in moving traffic. I want a workshop visit.'),'EMERGENCY');
  assert.equal(route('I am on the motorway shoulder and cannot start it.'),'TOWING');
});

test('scoped symptom relief preserves the diagnosis across Arabic turns',async()=>{
  const offline=async()=>{throw Error('Inference disabled');};
  const engine=new DiagnosticEngine({assess:offline},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,
    new AutomotiveAssistant(offline,undefined,'rules'));
  const first=await engine.assess({actorId:'relief',vehicle,language:'ar',message:'بحس بنبض بدواسة الفرامل وقت الفرملة.'});
  const second=await engine.assess({actorId:'relief',language:'ar',conversationId:first.conversationId,
    message:'بتختفي لما أشيل رجلي عن الفرامل.'});
  assert.equal(first.knowledge?.differential[0]?.id,'brake-disc-variation');
  assert.equal(second.knowledge?.differential[0]?.id,'brake-disc-variation');
});

test('windscreen airflow mismatch requires a selected different outlet',()=>{
  const ids=(text:string,language:'en'|'ar')=>prepareKnowledge({observations:[text],language,vehicle}).candidates.map(c=>c.cause.id);
  assert.ok(ids('I switch to floor vents, but the air still comes only from the windscreen vents.','en').includes('hvac-air-distribution'));
  assert.ok(ids('ظبطت على فتحات الرجلين، والهوا على الزجاج لحاله.','ar').includes('hvac-air-distribution'));
  assert.ok(!ids('I selected defrost and the air flows through the windscreen vents.','en').includes('hvac-air-distribution'));
});

test('interrupted AC charging requires charging context and preserves a stated denial',()=>{
  const ids=(text:string)=>prepareKnowledge({observations:[text],language:'en',vehicle:{...vehicle,fuel:'ELECTRIC'}})
    .candidates.map(c=>c.cause.id);
  assert.ok(ids('The home AC charging session is interrupted, but DC fast charging works fine.').includes('plug-in-ac-charge-path'));
  assert.ok(!ids('AC charging is never interrupted.').includes('plug-in-ac-charge-path'));
  assert.ok(!ids('The AC airflow is interrupted intermittently.').includes('plug-in-ac-charge-path'));
});

test('work on the fuel filter alone does not establish a cause',()=>{
  const ids=(text:string)=>prepareKnowledge({observations:[text],language:'en',vehicle:{...vehicle,fuel:'DIESEL'}})
    .candidates.map(c=>c.cause.id);
  assert.ok(ids('I changed the fuel filter. The engine hesitates under acceleration.').includes('fuel-supply-under-load'));
  assert.ok(!ids('I changed the fuel filter.').includes('fuel-supply-under-load'));
});
