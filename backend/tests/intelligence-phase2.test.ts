import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {detectHazards} from '../src/intelligence/automotive-safety.js';
import {retrieveGuidance} from '../src/intelligence/automotive-guidance.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {normalizeObservation} from '../src/intelligence/observation-language.js';
import {extractStructuredEvidence} from '../src/intelligence/structured-evidence.js';

const noModel=async()=>{throw Error('A rules test must not call a model');};
const assistant=new AutomotiveAssistant(noModel,undefined,'rules');
const diagnose=(message:string,language:'en'|'ar'='en')=>new DiagnosticEngine(
  {assess:noModel},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,assistant,
).assess({actorId:'regression',message,language,vehicle:{make:'Honda',model:'Civic',year:2018,fuel:'PETROL'}});

test('Phase 1 temperature failures reach the grounded differential, including the original typos and newlines',async()=>{
  const cases=[
    'My car temperature sises wheb i am stuck in traffic\nbut it returns to normal ehen i drive on the highway\nwhat colud be causing this?',
    'My car engine temperature rises when I am stuck\nin traffic, but it returns to normal when I drive\non the highway. What could be causing this?',
    'My engine temperature increases when the car is\nstationary but goes back to normal when the car\nstarts moving. What could be the problem?',
  ];
  for(const message of cases){
    const reply=await diagnose(message);
    assert.equal(reply.safety.level,'UNKNOWN');
    assert.equal(reply.knowledge?.differential[0]?.id,'cooling-fan',message);
    assert.equal(reply.confirmedDiagnosis,null);
    assert.ok(reply.reportedSymptoms.includes(message));
  }
});

test('a narrated temperature pattern retains the trigger and the separate recovery context',()=>{
  const message='The temperature goes up only when my car is standing still. It returns to normal while moving.';
  const records=extractStructuredEvidence([message]);
  const heat=records.find(item=>item.id==='overheating'&&item.triggeringConditions?.includes('idle'));
  assert.ok(heat);
  assert.ok(heat.relievingConditions?.includes('speed'));
  assert.ok(!heat.triggeringConditions?.includes('speed'));
  assert.equal(message.slice(heat.span?.start,heat.span?.end),heat.excerpt);
});

test('Palestinian and mixed English temperature reports do not turn returning to normal into vibration',async()=>{
  for(const message of [
    'السيارة بتحمى بس أوقف عالإشارة وبس أمشي بترجع الحرارة طبيعية',
    'حرارة السيارة بتطلع وأنا واقف وبس أمشي بتنزل',
    'الـ engine temp بتطلع وأنا واقف عالاشارة، بعدين بتنزل لما بمشي',
  ]){
    const report=await diagnose(message,'ar');
    assert.ok(report.knowledge?.differential.some(cause=>cause.id==='cooling-fan'),message);
    assert.ok(!report.knowledge?.differential.some(cause=>cause.id==='misfire-injector-compression'));
  }
});

test('roadside guidance requires an asserted breakdown or request and may coexist with diagnostic intent',()=>{
  const configure=(message:string)=>assistant.plan({message,language:'en'},[]);
  assert.ok(!retrieveGuidance('The car warms up in traffic when I am stuck, and recovers once I drive on the highway.',undefined)
    .some(item=>item.id==='roadside-breakdown'));
  const broken=configure('My car broke down on the shoulder and I need roadside assistance.');
  assert.equal(broken.selected,'ROADSIDE_REQUEST');
  assert.ok(broken.candidates.includes('BREAKDOWN'));
  assert.equal(configure('What if my car breaks down at some point?').selected,'HYPOTHETICAL');
  assert.equal(configure('Last year my car broke down on a country lane.').selected,'HISTORICAL');
  assert.equal(configure('What does the check engine light mean?').mode,'ADVISORY');
  assert.equal(configure('Explain the early life of Mozart.').selected,'UNRELATED');
});

test('spelling correction is contextual and leaves DTCs, numbers and negation intact',()=>{
  const text="My engin temperatuer sises wheb idling. P0128, 101.5 C, no steam. I don't smell fuel.";
  const normalized=normalizeObservation(text);
  assert.match(normalized,/engine temperature rises when idling/);
  assert.match(normalized,/p0128, 101\.5 c, no steam\. i don't smell fuel/);
  assert.equal(normalizeObservation('An unrelated freestanding fragment: colud'), 'an unrelated freestanding fragment: colud');
  assert.equal(normalizeObservation('My car uses a 2020 model ID Engin-3.'),'my car uses a 2020 model id engin-3.');
});

test('fuel odor has distinct positive, negative, stale, uncertain, and independent-leak readings',()=>{
  for(const message of [
    "I don't smell fuel.",'I do not smell petrol.','I used to smell gasoline, but not anymore.',
    'I am not sure whether I smell petrol.','ما في ريحة بنزين بس في صوت غريب',
    "I can't smell any petrol. I see water dripping from the vehicle.",
  ])assert.deepEqual(detectHazards(message),[],message);
  assert.ok(detectHazards('I smell petrol near my car.').includes('FUEL_ODOR'));
  assert.ok(detectHazards('ريحة بنزين عند السيارة.').includes('FUEL_ODOR'));
  assert.ok(detectHazards("I don't smell fuel, but gasoline is pooling below my car.").includes('POSSIBLE_FUEL_LEAK'));
  const evidence=extractStructuredEvidence(['ما في ريحة بنزين بس في صوت غريب']);
  assert.ok(evidence.some(item=>item.id==='fuelOdor'&&item.assertion==='ABSENT'));
  assert.ok(evidence.some(item=>item.id==='unusualNoise'&&item.assertion==='PRESENT'));
});

test('exhaust exposure with dizziness is escalated despite nearby negative language',async()=>{
  for(const message of ['ريحة شكمان جوا السيارة والراكب جنبي دايخ ومش قادر يوقف.',
    'There are exhaust fumes in the cabin. I feel light-headed and cannot stand.']){
    const reply=await diagnose(message,/\p{Script=Arabic}/u.test(message)?'ar':'en');
    assert.equal(reply.generation,'SAFETY_ONLY');
    assert.equal(reply.safety.level,'EMERGENCY');
    assert.ok(reply.safety.codes.includes('POSSIBLE_EXHAUST_EXPOSURE'));
  }
  assert.ok(detectHazards('There is exhaust smell in my car, but I do not feel dizzy.').includes('EXHAUST_IN_CABIN'));
  assert.ok(!detectHazards('There is exhaust smell in my car, but I do not feel dizzy.').includes('POSSIBLE_EXHAUST_EXPOSURE'));
  assert.deepEqual(detectHazards('What if there is exhaust smell in my car, and I feel dizzy?'),[]);
});

test('general symptom families route to evidence or a focused question without inventing a cause',async()=>{
  for(const [phrase,cue] of [
    ['الدركسيون برج لما أدعس بريك','brakeVibration'],
    ['السيارة بتنتع لما أطلع طلعة','ignitionFault'],
    ['السيارة بتطول لتدور الصبح','extendedCrank'],
    ['The steering wheel shivers when I feather the brakes','brakeVibration'],
    ['My car loses power on an uphill grade','fuelStarve'],
    ['My brakes squeal when I press the pedal','brakeNoise'],
    ['My car leaves a puddle of fluid in its parking spot','fluidLeak'],
  ]){
    assert.ok(extractStructuredEvidence([phrase]).some(item=>item.id===cue&&item.assertion==='PRESENT'),phrase);
  }
  const query=await diagnose('ما في ريحة بنزين بس في صوت غريب','ar');
  assert.equal(query.knowledge?.status,'INSUFFICIENT_EVIDENCE');
  assert.match(query.followUpQuestions[0]??'',/الصوت/u);
  assert.deepEqual(query.possibleCauses,[]);
  assert.equal(query.safety.level,'UNKNOWN');
});

test('a correction retains source observations but retracts the other vehicle from active hypotheses',()=>{
  const item=prepareKnowledge({language:'en',observations:[
    'My steering wheel vibrates when braking.',
    "Correction: that was my friend's car. Mine shakes at speed on the highway.",
  ]});
  assert.ok(item.structuredEvidence.some(e=>e.id==='brakeVibration'&&e.attribution==='OTHER_VEHICLE'));
  assert.ok(!item.candidates.some(c=>c.cause.id==='brake-disc-variation'));
  assert.ok(item.candidates.some(c=>c.cause.id==='wheel-balance'));
});

test('a dependent description stays diagnostic even if the previous answer did not ask a question',async()=>{
  const engine=new DiagnosticEngine({assess:noModel},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,assistant);
  const first=await engine.assess({actorId:'owner',language:'en',message:'It keeps bouncing after a bump.'});
  assert.equal(first.followUpQuestions.length,0);
  const contextual=await engine.assess({actorId:'owner',language:'en',conversationId:first.conversationId,
    message:'Mostly on uneven streets, never on a smooth road.'});
  assert.ok(contextual.knowledge?.differential.some(item=>item.id==='suspension-damping'));
  assert.ok(contextual.reportedSymptoms.includes('It keeps bouncing after a bump.'));
});

test('reported emergency still wins over advice, historical context, and another concurrent symptom',async()=>{
  const message='The oil pressure warning is on now. Last year it misfired. Where should I buy engine oil?';
  const result=await diagnose(message);
  assert.equal(result.safety.level,'STOP_DRIVING');
  assert.ok(result.safety.codes.includes('LOW_OIL_PRESSURE_WARNING'));
  assert.equal(result.generation,'SAFETY_ONLY');
});
