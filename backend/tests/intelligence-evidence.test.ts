import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveKnowledge, prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {detectHazards, safetyFinding} from '../src/intelligence/automotive-safety.js';
import {currentEvidence, extractStructuredEvidence} from '../src/intelligence/structured-evidence.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';

const cases: readonly [string,string][]=[
  ['عند الفرملة، بحس رجفة خفيفة بالمقود','brake-disc-variation'],
  ['I get a little shudder in the wheel, under braking','brake-disc-variation'],
  ['من كثر ما بتضل المركبة راكنة طول الليل بتطلع البطارية فاضية الصبح','battery-discharge'],
  ['العربية بتتنطط فوق الحفرة، وبتضل ترتد مرتين','suspension-damping'],
  ['على اللفة، المقود صار قاسي وفي مؤشر EPS مضوي','steering-assist'],
  ['After it sits through an entire weekend, the battery is dead','battery-discharge'],
];
for(const [message,expected] of cases){
  test('composes an observed symptom and its condition: '+message,()=>{
    const {candidates}=prepareKnowledge({language:'ar',observations:[message]});
    assert(candidates.some(item=>item.cause.id===expected));
  });
}

test('personal overheating reports compose with stoplight and moving conditions',()=>{
  const examples:readonly [string,'ar'|'en'][]=[
    ['سيارتي بتسخن لما أوقف بالإشارة، بس لما أمشي بتنزل الحرارة وبتصير طبيعية، شو ممكن يكون السبب؟','ar'],
    ['ترتفع حرارة المحرك أثناء التوقف عند الإشارة وتعود إلى معدلها الطبيعي عند استئناف السير.','ar'],
    ['My car runs hot at stoplights, but the temperature goes back to normal once I’m moving.','en'],
  ];
  for(const [message,language] of examples){
    const result=prepareKnowledge({language,observations:[message]});
    assert(result.candidates.some(({cause})=>cause.id==='cooling-fan'),message);
    assert(result.structuredEvidence.some(item=>item.id==='overheating'&&item.assertion==='PRESENT'&&
      item.triggeringConditions?.includes('idle')&&item.relievingConditions?.includes('speed')),message);
  }
});

test('negated and uncertain symptoms do not become positive evidence',()=>{
  const fixtures=[
    ['The steering is not heavy.','heavySteering'],
    ['فيه رجفة؟ مش متأكد إذا برج المقود مع البريك.','brakeVibration'],
    ['لا يوجد اهتزاز عند الفرملة.','brakeVibration'],
    ['The EPS warning was not present.','steeringWarning'],
    ['بعد المطب، السيارة ما بتنط','bounce'],
  ];
  for(const [message,id] of fixtures){
    assert(!currentEvidence(extractStructuredEvidence([message])).positive.has(id),message);
  }
});

test('source, attribution, timing, onset and repeated frequency survive normalization',()=>{
  const evidence=extractStructuredEvidence(['امس كانت في سيارة اخوي لمبه EPS.', 'اليوم بسيارتي فجاة الدركسيون صار ثقيل احيانا.']);
  const warning=evidence.find(item=>item.id==='steeringWarning');
  assert.equal(warning?.attribution,'OTHER_VEHICLE');
  assert.equal(warning?.observation,1);
  const steering=evidence.find(item=>item.id==='heavySteering');
  assert.equal(steering?.timing,'CURRENT');
  assert.equal(steering?.source,'USER_REPORT');
  assert(steering?.onset && steering.frequency);
});

test('correction wins over a retracted code and ownership excludes the other car',()=>{
  const result=prepareKnowledge({language:'en',
    observations:['It scanned P0299.','Correction: no P0299.','P0351 was read from my other car.','P0302 is stored on my car.']});
  assert.deepEqual(result.reportedCodes.map(code=>code.code),['P0302']);
  assert(result.structuredEvidence.some(item=>item.id==='P0299'&&item.assertion==='ABSENT'&&item.contradicts?.includes(1)));
});

test('new evidence metadata stays inside diagnosis while the existing citation DTO is retained',()=>{
  const result=prepareKnowledge({language:'en',observations:['The steering wheel shakes when I hit the brakes.']});
  const [cause]=result.candidates;
  assert(cause);
  assert.deepEqual(Object.keys(cause.cause.supportingEvidence[0]),['observation','excerpt']);
  assert(result.structuredEvidence.some(item=>item.id==='brakeVibration'&&item.conditions.includes('braking')));
});

test('unsupported braking association does not cross messages or a driving-speed contrast',()=>{
  const examples=[['المقود بهز عالطريق السريع','غيرت زيت الفرامل الشهر الماضي'],
    ['المقود بهز بسرعة 80 لكن ما بترج لما أكبس بريك'],['اهتزاز السيارة عالواقف والفرامل شغالة طبيعي']];
  for(const observations of examples){
    assert(!prepareKnowledge({language:'ar',observations}).candidates.some(({cause})=>cause.id==='brake-disc-variation'),observations.join('\n'));
  }
});

const hazards:readonly [string,string][]=[
  ['ما عم تهدى السياره بعد ما البدال هبط للأرض','LOSS_OF_BRAKING'],
  ['The brake pedal fell to the floor and the car will not slow down.','LOSS_OF_BRAKING'],
  ['I steered toward the shoulder, but the front wheels stopped responding','LOSS_OF_STEERING'],
  ['On this turn I moved the steering wheel and the wheels did not respond.','LOSS_OF_STEERING'],
  ['أنا سايق ومقود السيارة بلف بس العجال ما بتتحرك معه.','LOSS_OF_STEERING'],
  ['المبة الحمرا لضغط الزيت ضوّت والمحرك شغال وأنا عم بسوق.','LOW_OIL_PRESSURE_WARNING'],
  ['المقود فجأة صار تقيل لدرجة صرت أمسكه بإيدين','SUDDEN_HEAVY_STEERING'],
  ['مؤشر الحرارة دخل المنطقة الحمراء وأنا على طرف الطريق','ENGINE_OVERHEATING'],
  ['ظهر تحذير ضغط الزيت والمحرك يعمل','LOW_OIL_PRESSURE_WARNING'],
  ['شفت بنزين يتجمع من تحت السيارة جنب العجل','POSSIBLE_FUEL_LEAK'],
  ['There were flames under the bonnet and I stopped.','FIRE_OR_ENGINE_SMOKE'],
  ['دخلت ريحة exhaust في cabin، وصار عندي صداع','POSSIBLE_EXHAUST_EXPOSURE'],
  ['I smell exhaust inside the car. My passenger feels weak.','POSSIBLE_EXHAUST_EXPOSURE'],
  ['في انتفاخ من جنب الكفر اليمين','TYRE_STRUCTURAL_DAMAGE'],
];
for(const [message,id] of hazards){
  test('detects structured risk: '+message,()=>{
    assert(detectHazards(message).includes(id),detectHazards(message).join(', '));
  });
}

test('risk requires attributed and asserted evidence, and survives a lower model rating',()=>{
  for(const text of [
    'No flames under the hood. Smoke warning was not present.',
    'My other car was on fire last year.',
    'امس دخان طالع من تحت الكبوت والمشكله انحلت.',
    'ولا يوجد دخان من المحرك.',
    'The dashboard shows a red icon and I cannot tell which icon.',
    'The EPS warning flashed. The steering is not heavy.',
    'There is exhaust outside the vehicle; my passenger has a headache.',
    'No fuel smell or fuel leak. There is only rainwater under the vehicle.',
    'It smells like petrol. No liquid dripped beneath it.',
  ]){
    const level=safetyFinding(new Set(detectHazards(text)),'en').level;
    assert.equal(level,text.startsWith('It smells')?'STOP_DRIVING':'UNKNOWN',text);
  }
  const codes=detectHazards('The brake pedal went to the floor.');
  assert.equal(safetyFinding(new Set(codes),'en','UNKNOWN').level,'EMERGENCY');
});

test('critical safety result short-circuits before assistance and model calls',async()=>{
  let calls=0;
  const model=async()=>{calls++;throw Error('Ollama unavailable');};
  const engine=new DiagnosticEngine({assess:model},new AutomotiveKnowledge(model),undefined,new AutomotiveAssistant(model));
  const result=await engine.assess({actorId:'fixture',language:'ar',message:'فرملت والـpedal هبط to the floor فجأة.'});
  assert.equal(result.safety.level,'EMERGENCY');
  assert.equal(result.generation,'SAFETY_ONLY');
  assert.equal(calls,0);
});

test('duration phrases do not reroute a vehicle description to general advice',()=>{
  const assistant=new AutomotiveAssistant(async()=>{throw Error('unused');});
  assert.equal(assistant.plan({message:'بحط ريوس وبعد كم ثانية بتعشق',language:'ar'},[]).mode,'DIAGNOSTIC');
});
