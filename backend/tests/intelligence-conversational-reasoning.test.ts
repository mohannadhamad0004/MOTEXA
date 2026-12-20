import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {analyzeObservations,currentEvidence,type StructuredEvidence} from '../src/intelligence/structured-evidence.js';

const unavailable=async()=>{throw new Error('Unexpected model request');};
const vehicle={make:'Toyota',model:'Corolla',year:2020,fuel:'PETROL'};
const create=()=>new DiagnosticEngine({assess:unavailable},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,
  new AutomotiveAssistant(unavailable,undefined,'rules'));

test('conditional cessation produces scoped denial in both languages without retracting brake pulsation',async()=>{
  for(const [language,message] of [
    ['en','My brake pedal kicks back while braking. It goes away when I take my foot off the brake.'],
    ['ar','الدواسة بتنبض وقت الفرملة. الرجفة بتختفي لما أشيل رجلي عن البريك.'],
  ] as const){
    const state=analyzeObservations([message]);
    const denied=state.evidence.find(item=>item.id==='brakeVibration'&&item.assertion==='ABSENT');
    assert.ok(denied?.triggeringConditions?.includes('coasting'),message);
    const result=await create().assess({actorId:language,language,vehicle,message});
    assert.equal(result.knowledge?.differential[0]?.id,'brake-disc-variation');
    assert.equal(result.decisionTrace?.followUpIds?.[0],'brake-effort-context');
    assert.ok(!result.knowledge?.differential[0]?.contradictoryEvidence.length);
  }
});

test('an elliptical follow-up binds to an unambiguous symptom but not to two distinct prior symptoms',()=>{
  const recovery='It disappears when the car is rolling again.';
  const one=analyzeObservations(['My engine temperature rises while idling.',recovery]).evidence;
  assert.ok(one.some(item=>item.observation===2&&item.id==='overheating'&&item.assertion==='ABSENT'&&item.conditions.includes('speed')));
  const two=analyzeObservations(['My engine temperature rises while idling and the engine shakes at idle.',recovery]).evidence;
  assert.ok(!two.some(item=>item.observation===2&&item.assertion==='ABSENT'));
});

test('a same-scope denial is retained even if a different scoped denial is more recent',()=>{
  const entry=(observation:number,assertion:StructuredEvidence['assertion'],conditions:string[],correction=false):StructuredEvidence=>({
    id:'brakeVibration',kind:'SYMPTOM',system:'braking',excerpt:'driver report',observation,assertion,
    attribution:'UNSPECIFIED',timing:'UNSPECIFIED',conditions,correction,source:'USER_REPORT',
  });
  const braking=entry(2,'PRESENT',['braking']);
  const denied=entry(3,'ABSENT',['braking']);
  const other=entry(4,'ABSENT',['coasting']);
  assert.equal(currentEvidence([braking,denied,other]).negative.get('brakeVibration'),denied);
  const corrected=entry(5,'PRESENT',['braking'],true);
  assert.equal(currentEvidence([braking,denied,other,corrected]).negative.get('brakeVibration'),other);
});

test('a driver can answer about steady speed without reasserting brake pulsation',async()=>{
  const engine=create();
  const first=await engine.assess({actorId:'driver',language:'en',message:'My pedal pulses while braking.',vehicle});
  assert.equal(first.decisionTrace?.followUpIds?.[0],'brake-only');
  const response=await engine.assess({actorId:'driver',language:'en',conversationId:first.conversationId,message:'Not at a steady speed.'});
  assert.equal(response.answeredQuestion,first.followUpQuestions[0]);
  const evidence=engine.reasoningFor(response)?.state;
  assert.ok(evidence?.negatedEvidence.some(row=>row.id==='roadVibration'&&row.conditions.includes('speed')));
  assert.ok(!evidence?.confirmedEvidence.some(row=>row.id==='brakeVibration'&&row.observation===2));
  assert.ok(!response.followUpQuestions.includes(first.followUpQuestions[0]));
});

test('rotation and no ignition in linked clauses support starting diagnosis without inventing failed starter',()=>{
  const result=prepareKnowledge({language:'en',vehicle,observations:['The warm engine spins over, but it never catches.']});
  assert.ok(result.state.currentSymptoms.includes('crankNoStart'));
  assert.ok(!result.state.currentSymptoms.includes('noCrank'));
  assert.ok(result.candidates.some(c=>['crank-signal','fuel-delivery'].includes(c.cause.id)));
});

test('contrastive answers preserve the original observation and scope each arm independently',async()=>{
  for(const [language,message,reply] of [
    ['en','The pedal vibrates each time I press the brakes.','Never at a steady speed, only while braking.'],
    ['ar','الدواسة بترج كل مرة بكبس الفرامل.','مش عند سرعة ثابتة، بس عند الفرملة.'],
  ] as const){
    const engine=create();
    const first=await engine.assess({actorId:language,language,message,vehicle});
    assert.equal(first.decisionTrace?.followUpIds?.[0],'brake-only',message);
    const next=await engine.assess({actorId:language,language,conversationId:first.conversationId,message:reply});
    assert.equal(next.answeredQuestion,first.followUpQuestions[0],reply);
    assert.ok(!next.followUpQuestions.includes(first.followUpQuestions[0]),reply);
    const cause=next.knowledge?.differential.find(item=>item.id==='brake-disc-variation');
    assert.ok(cause?.supportingEvidence.some(item=>item.observation===1),reply);
    const state=engine.reasoningFor(next)?.state;
    assert.ok(state?.negatedEvidence.some(item=>item.id==='roadVibration'&&item.conditions.includes('speed')),reply);
    assert.ok(!state?.negatedEvidence.some(item=>item.id==='brakeVibration'&&item.conditions.includes('braking')),reply);
  }
});

test('unclear HVAC descriptions explain the distinction and stopping does not invent a diagnosis',async()=>{
  const d=create();
  const first=await d.assess({actorId:'hvac',language:'en',vehicle,message:'My air conditioning feels off.'});
  assert.equal(first.decisionTrace?.followUpIds?.[0],'clarify-hvac');
  assert.match(first.assistant?.text??'',/Airflow and outlet temperature/);
  const next=await d.assess({actorId:'hvac',language:'en',conversationId:first.conversationId,message:'Not sure.'});
  assert.equal(next.followUpQuestions.length,0);
  assert.equal(next.possibleCauses.length,0);
  assert.match(next.assistant?.text??'',/technician/);
});

test('an active HVAC question can link two independent vent observations in either language',async()=>{
  for(const [language,message,reply,correction] of [
    ['en','My air conditioning feels off.','Airflow is normal, but the air feels tepid.',
      'Actually, the air is cool but the airflow is weak.'],
    ['ar','المكيف عندي مش زي العادة.','التدفق طبيعي، لكن الهوا فاتر.',
      'تصحيح: الهوا طالع بارد، بس تدفق الهوا ضعيف.'],
  ] as const){
    const engine=create();
    const first=await engine.assess({actorId:language,language,message,vehicle});
    assert.equal(first.decisionTrace?.followUpIds?.[0],'clarify-hvac',message);
    const result=await engine.assess({actorId:language,language,conversationId:first.conversationId,message:reply,vehicle});
    assert.equal(result.answeredQuestion,first.followUpQuestions[0],reply);
    const state=engine.reasoningFor(result)?.state;
    assert.ok(state?.confirmedEvidence.some(item=>item.id==='weakAc'),reply);
    assert.ok(state?.negatedEvidence.some(item=>item.id==='weakAirflow'),reply);
    assert.equal(result.knowledge?.differential[0]?.system,'air-conditioning');
    assert.ok(!result.followUpQuestions.includes(first.followUpQuestions[0]));
    const corrected=await engine.assess({actorId:language,language,conversationId:first.conversationId,message:correction,vehicle});
    assert.equal(corrected.knowledge?.differential[0]?.id,'hvac-airflow',correction);
    assert.ok(!corrected.knowledge?.differential.some(item=>item.id==='ac-cooling'),correction);
  }
});

test('vent temperature borrows a local cooling mode without borrowing a heater or outdoor temperature',()=>{
  for(const message of [
    'The air conditioner is set to cold and air flows through the vents, but it stays tepid.',
    'ضبطت المكيف على البارد والهوا طالع من الفتحات، لكن بيضل فاتر.',
  ]) assert.ok(analyzeObservations([message]).evidence.some(item=>item.id==='weakAc'&&item.assertion==='PRESENT'),message);
  assert.ok(!analyzeObservations(['Air is coming through the vents, but the weather outside is warm.']).evidence.some(item=>item.id==='weakAc'));
});

test('lack of battery charge is affirmative discharge evidence while denial of discharge stays negative',()=>{
  for(const message of ['After sitting unused overnight, my battery has no charge.',
    'بعد ما كانت السيارة راكنة طول الليل، لقيت البطارية بلا شحن.']){
    const evidence=analyzeObservations([message]).evidence;
    assert.ok(evidence.some(item=>item.id==='flatBattery'&&item.assertion==='PRESENT'&&item.conditions.includes('parked')),message);
  }
  assert.ok(!analyzeObservations(['My battery is not flat.']).evidence.some(item=>item.id==='flatBattery'&&item.assertion==='PRESENT'));
  for(const message of ['The charging light stays off.','لمبة الشحن ما بتنور.']){
    assert.ok(!analyzeObservations([message]).evidence.some(item=>item.id==='chargingWarning'&&item.assertion==='PRESENT'),message);
  }
});


test('an option belonging to a different system does not implicitly answer the active brake question',async()=>{
  const engine=create();
  const first=await engine.assess({actorId:'driver',language:'en',message:'My brake pedal pulses while braking.',vehicle});
  assert.equal(first.decisionTrace?.followUpIds?.[0],'brake-only');
  const next=await engine.assess({actorId:'driver',language:'en',conversationId:first.conversationId,message:'Air is warm.'});
  assert.equal(next.answeredQuestion,undefined);
});
