import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {analyzeObservations} from '../src/intelligence/structured-evidence.js';

const unavailable=async()=>{throw new Error('Unexpected model request');};
const vehicle={make:'Honda',model:'Civic',year:2020,fuel:'PETROL'};
const create=()=>new DiagnosticEngine({assess:unavailable},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,
  new AutomotiveAssistant(unavailable,undefined,'rules'));
const run=(message:string,language:'ar'|'en'='en')=>create().assess({actorId:'test-driver',language,message,vehicle});

test('brake actuation identifies pedal pulsation and coasting relief without a road-vibration hypothesis',async()=>{
  for(const [language,message] of [
    ['en','There is a pulsing pedal as I use the brake to come down from speed, and none when coasting.'],
    ['ar','نبض في الدواسة عند تخفيض السرعة باستخدام الفرامل ولا أشعر به عند تركها.'],
  ] as const){
    const d=create();
    const result=await d.assess({actorId:language,language,message,vehicle});
    assert.equal(result.knowledge?.differential[0]?.id,'brake-disc-variation');
    assert.ok(!result.knowledge?.differential.some(cause=>cause.id==='wheel-balance'));
    const evidence=d.reasoningFor(result)?.state?.confirmedEvidence.find(item=>item.id==='brakeVibration');
    assert.ok(evidence?.triggeringConditions?.includes('braking'));
    assert.ok(evidence?.relievingConditions?.includes('coasting'));
    assert.equal(result.confirmedDiagnosis,null);
  }
});

test('weak vent airflow and warm discharge can coexist as independently supported observations',async()=>{
  const result=await run('الهوا دافي وضعيف من فتحات المكيف.','ar');
  assert.deepEqual(result.knowledge?.differential.map(cause=>cause.id).sort(),['ac-cooling','hvac-airflow']);
  for(const cause of result.knowledge!.differential){
    assert.equal(cause.uncertainty,'LIMITED');
    assert.deepEqual(cause.contradictoryEvidence,[]);
  }
});

test('damp hesitation supports a preliminary inspection on spark ignition without opening incompatible fuel records',async()=>{
  const message='On damp days the engine hesitates before settling.';
  const petrol=await run(message);
  assert.equal(petrol.knowledge?.differential[0]?.id,'ignition-load-pattern');
  assert.equal(petrol.followUpQuestions.length,1);
  const diesel=await create().assess({actorId:'diesel',language:'en',message,vehicle:{...vehicle,fuel:'DIESEL'}});
  assert.ok(!diesel.knowledge?.differential.some(cause=>cause.id==='ignition-load-pattern'));
});

test('loss of power under load asks about how the engine ran, preserves the reported contrast and does not name a part',async()=>{
  const d=create();
  const first=await d.assess({actorId:'load',language:'ar',message:'لما أطلع المرتفع المحرك بفقد العزم مع التسارع.',vehicle});
  assert.equal(first.decisionTrace?.followUpIds?.[0],'p4-load-behavior');
  assert.equal(first.knowledge?.differential.length,0);
  const second=await d.assess({actorId:'load',language:'ar',message:'شغال بسلاسة',vehicle,
    conversationId:first.conversationId,answerTo:first.followUpQuestions[0]});
  assert.ok(d.reasoningFor(second)?.state?.negatedEvidence.some(item=>item.id==='ignitionFault'&&item.conditions.includes('acceleration')));
  assert.ok(!second.followUpQuestions.includes(first.followUpQuestions[0]));
  assert.equal(second.confirmedDiagnosis,null);
});

test('shared observations retain warning polarity and keep hypothetical or educational wording outside diagnosis',async()=>{
  const message='No steering warning has shown, and the steering effort is normal.';
  const evidence=analyzeObservations([message]).latest.evidence;
  assert.ok(evidence.some(item=>item.id==='steeringWarning'&&item.assertion==='ABSENT'));
  assert.equal((await run(message)).assistant?.intent,'ADVISORY');
  assert.equal((await run('What is an ABS warning?')).assistant?.intent,'ADVISORY');
  assert.equal((await run('What if a brake pedal pulsates when braking?')).assistant?.intent,'ADVISORY');
  const actual=await run('The ABS indicator stayed lit after I pulled away.');
  assert.equal(actual.knowledge?.differential[0]?.id,'abs-wheel-speed');
});

test('the raw safety rule still runs before observation-driven diagnosis',async()=>{
  const response=await run('My cabin vents hardly move air, and now smoke is coming from under the hood.');
  assert.equal(response.safety.level,'EMERGENCY');
  assert.equal(response.generation,'SAFETY_ONLY');
  assert.equal(response.possibleCauses.length,0);
});


test('explicit absence of brake actuation preserves a speed-conditioned steering vibration',async()=>{
  for(const [language,message] of [
    ['en','The steering column trembles at a steady speed without touching the brakes.'],
    ['ar','بحس برجفة في المقود على الطريق السريع دون استخدام المكابح.'],
  ] as const){
    const result=await run(message,language);
    assert.equal(result.knowledge?.differential[0]?.id,'wheel-balance');
    assert.ok(!result.knowledge?.differential.some(cause=>cause.id==='brake-disc-variation'));
  }
});
