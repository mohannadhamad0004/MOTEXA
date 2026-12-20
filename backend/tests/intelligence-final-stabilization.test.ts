import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {detectHazards} from '../src/intelligence/automotive-safety.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import type {DiagnosticLanguage} from '../src/intelligence/contracts.js';

const unavailable=async()=>{throw new Error('Unexpected model invocation');};
const engine=()=>new DiagnosticEngine({assess:unavailable},new AutomotiveKnowledge(undefined,undefined,'rules'),
  undefined,new AutomotiveAssistant(unavailable,undefined,'rules'));
const highVoltage='ELECTRICAL_FIRE_OR_SHOCK';

test('asserted flashes originating at a high-voltage part are urgent across grammatical forms',()=>{
  for(const message of [
    'Flashes of light are coming from the high-voltage connector on the battery after a crash.',
    'The high voltage connector was emitting bright flashes.',
    'صارت ومضات طالعة من موصل الجهد العالي بعد الاصطدام.',
  ])assert.ok(detectHazards(message).includes(highVoltage),message);
});

test('optical discharge does not treat denial, hypothetical emissions or indicator light as arcing',()=>{
  for(const message of [
    'No flashes of light are coming from the high voltage connector.',
    'What if flashes were coming from the high voltage connector?',
    'A flash from my camera reflected off the high voltage connector.',
    'The status LED on the high voltage connector is flashing.',
    'لا يوجد وميض طالع من موصل الجهد العالي.',
    'شو لو كانت ومضات طالعة من موصل الجهد العالي؟',
  ])assert.ok(!detectHazards(message).includes(highVoltage),message);
});

test('bilingual temperature clarification binds the reported trigger and relief to the next assessment',async()=>{
  const examples=[
    ['en','My temperature gauge acts strange.','Rises while stopped, drops when moving'],
    ['ar','عداد الحرارة عندي وضعه غريب.','بتعلى وأنا واقف وبتنزل لما أمشي'],
  ] satisfies [DiagnosticLanguage,string,string][];
  for(const [language,message,reply] of examples){
    const d=engine(),actorId=language;
    const first=await d.assess({actorId,language,message});
    assert.equal(first.decisionTrace?.followUpIds?.[0],'clarify-cooling');
    assert.equal(first.knowledge?.differential.length,0);
    const second=await d.assess({actorId,language,message:reply,conversationId:first.conversationId});
    assert.equal(second.answeredQuestion,first.followUpQuestions[0]);
    assert.equal(second.knowledge?.differential[0]?.id,'cooling-fan');
    assert.equal(second.confirmedDiagnosis,null);
    const linked=d.reasoningFor(second)?.state?.confirmedEvidence.find(e=>e.id==='overheating'&&e.source==='LINKED_ANSWER');
    assert.deepEqual(linked?.triggeringConditions,['idle']);
    assert.deepEqual(linked?.relievingConditions,['speed']);
  }
});

test('a broad complaint moves to the selected observation and stops if the driver cannot identify it',async()=>{
  const examples=[
    ['en','Something feels off with my car.','A warning light','Not sure'],
    ['ar','سيارتي فيها اشي غريب.','لمبة تحذير','مش متأكد'],
  ] satisfies [DiagnosticLanguage,string,string,string][];
  for(const [language,message,reply,unknown] of examples){
    const d=engine(),actorId=language;
    const first=await d.assess({actorId,language,message});
    assert.equal(first.decisionTrace?.followUpIds?.[0],'clarify-observation');
    const second=await d.assess({actorId,language,message:reply,conversationId:first.conversationId});
    assert.equal(second.decisionTrace?.followUpIds?.[0],'clarify-electrical');
    assert.equal(second.possibleCauses.length,0);
    const third=await d.assess({actorId,language,message:unknown,conversationId:first.conversationId});
    assert.equal(third.followUpQuestions.length,0);
    assert.equal(third.possibleCauses.length,0);
    assert.equal(third.assistant?.source,'INSUFFICIENT_EVIDENCE');
  }
});

test('free text remains supported and a hazard interrupts a clarification before applying the answer',async()=>{
  const d=engine(),actorId='driver',language='en' as const;
  const first=await d.assess({actorId,language,message:'My air conditioning feels off.'});
  assert.equal(first.decisionTrace?.followUpIds?.[0],'clarify-hvac');
  const second=await d.assess({actorId,language,conversationId:first.conversationId,answerTo:first.followUpQuestions[0],
    message:'Very little air out of the vents, even with the fan at full speed.'});
  assert.equal(second.knowledge?.differential[0]?.id,'hvac-airflow');
  assert.ok(!second.followUpQuestions.includes(first.followUpQuestions[0]));
  const third=await d.assess({actorId,language,conversationId:first.conversationId,
    message:'Flashes of light are coming from the high-voltage connector.'});
  assert.equal(third.safety.level,'EMERGENCY');
  assert.equal(third.generation,'SAFETY_ONLY');
  assert.equal(third.followUpQuestions.length,0);
});


test('the explicit symptom domain outranks a vague complaint about a broader system',async()=>{
  const d=engine(),actorId='driver',language='en' as const;
  const result=await d.assess({actorId,language,message:'The engine feels off. I am not sure if the temperature is rising.'});
  assert.equal(result.decisionTrace?.followUpIds?.[0],'clarify-cooling');
  assert.equal(result.possibleCauses.length,0);
});

test('social follow-ups remain conversational while an active emergency persists', async()=>{
  const d=engine();
  const first=await d.assess({actorId:'social-emergency',language:'en',message:'The brake pedal went to the floor and I cannot stop the car.'});
  assert.equal(first.safety.level,'EMERGENCY');
  for(const [message,language] of [['شكرًا','ar'],['Hello','en'],['Thank you!','en']] as const){
    const reply=await d.assess({actorId:'social-emergency',conversationId:first.conversationId,message,language});
    assert.equal(reply.generation,'SAFETY_ONLY');
    assert.deepEqual(reply.safety.codes,first.safety.codes);
    assert.ok(reply.safety.actions.length);
    assert.ok(reply.assistant?.text.startsWith(language==='ar'?'العفو.':message==='Hello'?'Hello.':'You’re welcome.'));
    assert.deepEqual(reply.reportedSymptoms,first.reportedSymptoms);
  }
});

test('colloquial steering lock while driving takes precedence without treating a parked lock as an emergency',async()=>{
 const d=engine();
 const baseline=await d.assess({actorId:'dialect-steering',language:'ar',message:'شو يعني ABS؟'});
 const result=await d.assess({actorId:'dialect-steering',conversationId:baseline.conversationId,language:'ar',
   message:'الدركسيون قفل وأنا سايق وما بقدر ألف المقود'});
 assert.equal(result.safety.level,'EMERGENCY');
 assert.ok(result.safety.codes.includes('LOSS_OF_STEERING'));
 for(const text of ['الدركسيون قفل والسيارة طافية ومصفوفة','لو الدركسيون قفل وأنا سايق، شو أعمل؟','الدركسيون ما قفل وأنا سايق']){
   assert.ok(!detectHazards(text).includes('LOSS_OF_STEERING'),text);
 }
});
