
import assert from 'node:assert/strict';
import test from 'node:test';
import {canLinkAnswer,interpretAnswer} from '../src/intelligence/adaptive-reasoning.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import type {Question} from '../src/intelligence/knowledge-base.js';

const wiper='My wipers stop halfway when switched off.';
const battery='My battery is dead after sitting overnight.';
const makeEngine=(knowledge=new AutomotiveKnowledge())=>new DiagnosticEngine({assess:async()=>{throw Error('unexpected model');}},knowledge);
const declared=(id:string, prompt:string, answeredBy:Question['answeredBy']=[]):Question=>({id,prompt:{en:prompt,ar:prompt},answeredBy});

test('short Arabic answers and undecided answers retain explicit semantics',()=>{
  const question=declared('p4-battery-event','هل ظهر تحذير الشحن؟',['chargingWarning']);
  for(const [value,intent,assertion] of [['آه','YES','PRESENT'],['لأ','NO','ABSENT'],['ما بعرف','UNKNOWN',undefined],
      ['مش دايمًا','CONDITIONAL',undefined],['أحيانًا','CONDITIONAL',undefined],['بس الصبح','CONDITIONAL',undefined],
      ['بس وهي باردة','CONDITIONAL',undefined],['لما أدعس','CONDITIONAL',undefined]]){
    assert(canLinkAnswer(value!));
    const answer=interpretAnswer({question:question.prompt.ar,observation:2},value!,question);
    assert.equal(answer.intent,intent,value);
    assert.equal(answer.evidence[0]?.assertion,assertion,value);
  }
});

test('free text preserves qualifiers; corrected and choice answers have bounded effects',()=>{
  const crank=declared('crank-speed','Was the crank slow or normal?');
  const link={question:crank.prompt.en,observation:3};
  const conditional=interpretAnswer(link,'Yes, but only when accelerating.',crank);
  assert.equal(conditional.intent,'CONDITIONAL');
  assert(conditional.conditions.includes('acceleration'));
  assert.deepEqual(conditional.evidence,[]);
  const correction=interpretAnswer(link,'Actually, slowly.',crank);
  assert.equal(correction.intent,'CORRECTION');
  assert.equal(correction.choice,'slow');
  assert.equal(correction.evidence[0]?.id,'slowCrank');
  const foreign=interpretAnswer(link,'On my other car, slowly.',crank);
  assert.equal(foreign.intent,'FREE_TEXT');
  assert.deepEqual(foreign.evidence,[]);
});

test('linked confirmation can retrieve a new hypothesis while rejection and uncertainty stop the questioning',async()=>{
  const engine=makeEngine();
  for(const [reply,candidate] of [['Yes.','wiper-return-control'],['No.',undefined],['I am not sure.',undefined]]){
    const first=await engine.assess({actorId:'driver',message:wiper,language:'en'});
    assert.equal(first.followUpQuestions.length,1);
    const next=await engine.assess({actorId:'driver',conversationId:first.conversationId,message:reply!,language:'en'});
    assert.equal(next.knowledge?.differential[0]?.id,candidate);
    assert.equal(next.followUpQuestions.length,0);
    const tracing=engine.reasoningFor(next);
    assert.equal(tracing?.progress,candidate?'PRELIMINARY':'ABSTAIN');
    assert.equal(tracing?.state?.answeredQuestionIds[0],'p4-wiper-sweep');
  }
});

test('battery evidence and asked IDs survive long histories; a later critical symptom interrupts immediately',async()=>{
  let calls=0;
  const engine=makeEngine(new AutomotiveKnowledge(async()=>{calls++;return {causeIds:[],questionIds:[],urgency:'UNKNOWN'};}));
  let turn=await engine.assess({actorId:'driver',message:battery,language:'en'});
  assert.match(turn.followUpQuestions[0],/charging warning/iu);
  turn=await engine.assess({actorId:'driver',language:'en',conversationId:turn.conversationId,message:'No.',answerTo:turn.followUpQuestions[0]});
  for(let i=0;i<8;i++)turn=await engine.assess({actorId:'driver',language:'en',conversationId:turn.conversationId,message:'I see.'});
  assert.equal(turn.knowledge?.differential[0]?.id,'battery-discharge');
  assert.equal(turn.followUpQuestions.length,0);
  assert(engine.reasoningFor(turn)?.state?.negatedEvidence.some(item=>item.id==='chargingWarning'));
  const before=calls;
  const final=await engine.assess({actorId:'driver',conversationId:turn.conversationId,language:'en',
    message:'The brake pedal went to the floor and the car will not stop.'});
  assert.equal(final.safety.level,'EMERGENCY');
  assert.equal(engine.reasoningFor(final)?.progress,'SAFETY_ONLY');
  assert.deepEqual(final.followUpQuestions,[]);
  assert.equal(calls,before);
});

test('new answer can rerank competing hypotheses; a correction retracts an earlier supporting code',()=>{
  const first='The engine fails to start on a hot restart and cranks normally.';
  const initial=prepareKnowledge({language:'en',observations:[first]});
  assert.equal(initial.questions[0]?.id,'p5-long-crank');
  assert.equal(initial.questions[0]?.discriminative,true);
  const answered=prepareKnowledge({language:'en',observations:[first,'Yes.'],answers:[{question:initial.questions[0]!.question,observation:2}]});
  assert.equal(answered.candidates[0]?.cause.id,'fuel-delivery');
  const corrected=prepareKnowledge({language:'en',observations:['P0302 was reported.','Correction, no P0302. The actual code is P0301.']});
  assert.deepEqual(corrected.reportedCodes.map(code=>code.code),['P0301']);
});

test('selective invocation skips a clear observation and controls model IDs on a close differential',async()=>{
  let calls=0;
  const knowledge=new AutomotiveKnowledge(async()=>{calls++;return {causeIds:['invented'],questionIds:['invented'],urgency:'UNKNOWN'};},undefined,'selective');
  await knowledge.assess({language:'en',observations:['The steering wheel grew heavy.']});
  assert.equal(calls,0);
  const assessment=await knowledge.assess({language:'en',observations:['The engine fails to start on a hot restart and cranks normally.']});
  assert.equal(calls,1);
  assert.equal(assessment.ranking,'LOCAL_RULES');
  assert.equal(assessment.followUpQuestions.length,1);
  assert(!assessment.possibleCauses.some(cause=>cause.id==='invented'));
});

