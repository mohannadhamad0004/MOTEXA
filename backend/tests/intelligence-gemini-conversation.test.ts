import assert from 'node:assert/strict';
import {test} from 'node:test';
import {acceptConversation,buildConversation,diagnosticConversation,safeStoredAdvisory,unsafeOperationalAdvice} from '../src/intelligence/gemini-conversation.js';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {createGeminiTrial} from '../src/intelligence/gemini-trial.js';
import {extractStructuredEvidence} from '../src/intelligence/structured-evidence.js';
import {AutomotiveKnowledge,canLinkDiagnosticAnswer} from '../src/intelligence/knowledge-retrieval.js';
import {detectHazards,evaluateSafetyEvidence,safetyFinding} from '../src/intelligence/automotive-safety.js';
import {DiagnosticEngine,type DiagnosticInput,type SavedDiagnosticContext} from '../src/intelligence/diagnostic-engine.js';
import type {DiagnosticResult} from '../src/intelligence/contracts.js';

const input:DiagnosticInput={actorId:'synthetic-owner',language:'en',
  message:'What is the purpose of a differential?',
  vehicle:{make:'Mazda',model:'3',year:2021,fuel:'PETROL'}};
const baseline={
  conversationId:'synthetic',language:'en',safety:safetyFinding(new Set(),'en'),
  generation:'KNOWLEDGE_ONLY',reportedSymptoms:[],possibleCauses:[],followUpQuestions:[],confirmedDiagnosis:null,
} satisfies DiagnosticResult;
const answer={intent:'ADVISORY',text:'A differential lets the driven wheels rotate at different speeds as the vehicle turns.',question:'',evidenceIds:[]};
const saved:SavedDiagnosticContext={id:'synthetic',observations:['The front wheels shake while braking.'],
  hazards:[],questions:['Do you feel it in the pedal?'],dialogue:[{message:'The pedal shakes.',topics:[],followUp:'Do you feel it in the pedal?'}]};

test('allows a plain automotive explanation without manufacturing supporting citations',()=>{
  const accepted=acceptConversation(answer,input,baseline,undefined,[]);
  assert.equal(accepted?.assistant?.text,answer.text);
  assert.deepEqual(accepted?.assistant?.citations,[]);
  assert.equal(accepted?.confirmedDiagnosis,null);
});

test('rejects fabricated specs and instructions to drive an unsafe vehicle',()=>{
  for(const value of [
    {...answer,text:'The factory torque is exactly 85 Nm for this car.'},
    {...answer,text:'You can keep driving to the workshop even with weak brakes.'},
  ])assert.equal(acceptConversation(value,input,baseline,undefined,[]),undefined);
});

test('retains safe prose while removing a fabricated specification and an unknown citation',()=>{
  const value={...answer,evidenceIds:['unavailable-id'],
    text:answer.text+' The factory torque is exactly 85 Nm for this car.'};
  const result=acceptConversation(value,input,baseline,undefined,[]);
  assert.equal(result?.assistant?.text,answer.text);
  assert.deepEqual(result?.assistant?.citations,[]);
});

test('generic questions are scoped to the car in the question and not the saved petrol vehicle',()=>{
  const ctx=buildConversation({...input,message:'What is the difference between AC and DC EV charging?'},baseline,saved);
  assert.equal(ctx.lane,'general');
  assert.equal(ctx.payload.vehicle,undefined);
  assert.equal(ctx.payload.symptoms,undefined);
});

test('local emergency instructions take precedence over a generated answer',()=>{
  const urgent=safetyFinding(new Set(['LOSS_OF_BRAKING']),'en');
  assert.equal(acceptConversation(answer,input,{...baseline,safety:urgent},undefined,[]),undefined);
});

test('bounded context retains a linked answer, signed-in vehicle facts and prior questions',()=>{
  const ctx=buildConversation({...input,answerTo:'Do you feel it in the pedal?'},baseline,saved);
  assert.equal(ctx.payload.vehicle?.model,'3');
  assert.equal(ctx.payload.answeredQuestion,'Do you feel it in the pedal?');
  assert(ctx.payload.symptoms.some(item=>item.symptom==='brakeVibration'));
  const accepted=acceptConversation({...answer,question:'Do you feel it in the pedal?'},input,baseline,saved,[]);
  assert.deepEqual(accepted?.followUpQuestions,[]);
});


test('diagnostic composition keeps the immutable warning and uses only reviewed explanations',()=>{
  const turn={...input,language:'ar' as const,message:'المروحة ما بسمع صوتها لما ترتفع الحرارة، بس المي موجودة بالقربة. شو أعمل؟ وبقدر أضل أسوق السيارة؟'};
  const stats={...baseline,language:turn.language,safety:safetyFinding(new Set(['ENGINE_OVERHEATING']),turn.language)};
  const history={...saved,observations:['سيارتي بتسخن لما أوقف عالإشارة وبتبرد لما أمشي'],
    dialogue:[{message:'المحرك بسخن بالزحمة',intent:'DIAGNOSTIC' as const,topics:['engine-cooling']}]};
  const ctx=buildConversation(turn,stats,history);
  assert.equal(ctx.lane,'diagnostic');
  assert(ctx.payload.reported?.some(message=>message.includes('عالإشارة')));
  assert(ctx.evidence.length>0);
  const value={intent:'DIAGNOSTIC',text:'The radiator must be replaced and you can keep driving.',question:'',evidenceIds:ctx.evidence.map(item=>item.id)};
  const report=acceptConversation(value,turn,stats,history,ctx.evidence,ctx.lane);
  assert.equal(report?.safety,stats.safety);
  assert.equal(report?.assistant?.source,'GEMINI');
  assert(!/replaced|keep driving/.test(report?.assistant?.text??''));
  assert.equal(acceptConversation({...value,evidenceIds:['made-up-hypothesis']},turn,stats,history,ctx.evidence,ctx.lane),undefined);
});

test('preserves Markdown for the mobile and web renderer',()=>{
  const text='## How it works\n\nThe **differential** lets the driven wheels turn at different speeds.\n\n- That matters during a turn.';
  assert.equal(acceptConversation({...answer,text},input,baseline,undefined,[])?.assistant?.text,text);
});

test('an interrupted Gemini request keeps the prior diagnostic context and reviewed citations',async()=>{
  const turn={...input,language:'en' as const,message:'What about now? It has stopped misting.',signal:new AbortController().signal};
  const history={...saved,observations:['The windshield fogs inside during rain.'],
    dialogue:[{message:'The windshield fogs inside during rain.',intent:'DIAGNOSTIC' as const,topics:[]}]};
  const ctx=buildConversation(turn,baseline,history);
  assert.equal(ctx.lane,'diagnostic');
  assert(ctx.payload.reported?.includes(history.observations[0]));
  const unavailable=async()=>undefined;
  const trial=createGeminiTrial({key:'synthetic',eligible:()=>true,
    fetcher:async()=>new Response(null,{status:429}),fallback:{observe:unavailable,answer:unavailable}});
  assert.equal(await trial.conversation(turn,baseline,history),undefined);
  const fallback=diagnosticConversation(turn,baseline,ctx.evidence);
  assert.equal(fallback.assistant?.source,'REVIEWED_KNOWLEDGE');
  assert.equal(fallback.confirmedDiagnosis,null);
  assert.equal(fallback.safety,baseline.safety);
  assert.deepEqual(fallback.assistant?.citations.map(item=>item.id),[...new Set(ctx.evidence.slice(0,2).map(item=>item.citation.id))]);
});

test('an Arabic concept question starts an advisory turn after a diagnostic discussion',()=>{
  const turn={...input,language:'ar' as const,message:'شو الفرق بين ABS ومانع الانزلاق؟'};
  const history={...saved,dialogue:[{message:saved.observations[0],intent:'DIAGNOSTIC' as const,topics:[]}]};
  const ctx=buildConversation(turn,baseline,history);
  assert.equal(ctx.lane,'general');
  const result=acceptConversation({...answer,text:'يساعد نظام منع انغلاق المكابح في الحفاظ على التحكم أثناء الفرملة.'},
    turn,{...baseline,language:'ar'},history,ctx.evidence,ctx.lane);
  assert.equal(result?.assistant?.intent,'ADVISORY');
});

test('transmission terminology is context for a comparison and keeps reported symptoms diagnostic',()=>{
  const assistant=new AutomotiveAssistant(async()=>undefined,undefined,'rules');
  const vehicle={make:'Hyundai',model:'Sonata',year:2023,fuel:'PETROL'};
  for(const [language,message] of [
    ['ar','شو الفرق بين القير الأوتوماتيك العادي وCVT وDCT؟ اشرحلي إيجابيات وسلبيات كل نوع، وأي واحد أفضل للاستخدام اليومي داخل المدينة؟'],
    ['en','What is the difference between a conventional automatic transmission, CVT and DCT in city traffic?'],
  ] as const){
    const turn={...input,vehicle,language,message};
    const plan=assistant.plan(turn,[]);
    assert.equal(plan.mode,'ADVISORY');
    assert(plan.facts.some(fact=>fact.id==='drive-types'&&fact.text.includes('##')));
    assert.equal(buildConversation(turn,{...baseline,language},saved).lane,'general');
  }
  assert.equal(assistant.plan({...input,vehicle,message:'My CVT shudders whenever I pull away from a stop.'},[]).mode,'DIAGNOSTIC');
});

test('a filtered sentence fragment is not presented as a complete Gemini follow-up',()=>{
  const turn={...input,language:'ar' as const,message:'طيب مين فيهم أنعم بالزحمة؟'};
  const prior={...saved,dialogue:[{message:'شو الفرق بين أوتوماتيك وCVT؟',intent:'ADVISORY' as const,topics:['drive-types']}]};
  const base={...baseline,language:turn.language};
  const ctx=buildConversation(turn,base,prior);
  assert(ctx.evidence.some(item=>item.id==='drive-types'));
  const report=acceptConversation({...answer,text:'السبب يعود لاختلاف الآلية؛ تقدر تسوق للورشة.',evidenceIds:[]},
    turn,base,prior,ctx.evidence,ctx.lane);
  assert.equal(report?.assistant?.source,'REVIEWED_KNOWLEDGE');
  assert.match(report?.assistant?.text??'',/CVT/);
});

test('inline model list markers render as separate Markdown bullets',()=>{
  const text='Here are the differences. - Conventional: fixed ratios. - CVT: continuously variable ratio.';
  const report=acceptConversation({...answer,text},input,baseline,undefined,[]);
  assert.equal(report?.assistant?.text,'Here are the differences.\n- Conventional: fixed ratios.\n- CVT: continuously variable ratio.');
});

test('stopping in traffic supplies an operating condition and does not invent a cooling symptom',async()=>{
  const complaint='سيارتي بترج لما أوقف عالإشارة والقير على D، ولما أحطه على N بتخف الرجّة كثير. ما في لمبة أعطال ظاهرة، شو ممكن يكون السبب وكيف أتصرف؟';
  const items=extractStructuredEvidence([complaint]);
  const vibration=items.find(item=>item.id==='roughIdle');
  assert(vibration?.triggeringConditions?.includes('idle'));
  assert(vibration.triggeringConditions?.includes('driveGear'));
  assert(vibration.relievingConditions?.includes('neutralGear'));
  assert(!items.some(item=>item.id==='trafficHeat'||item.id==='overheating'));
  const knowledge=new AutomotiveKnowledge();
  const vehicle={make:'Hyundai',model:'Sonata',year:2023,fuel:'PETROL'};
  const first=await knowledge.assess({language:'ar',observations:[complaint],vehicle},false);
  assert.deepEqual(first.followUpIds,['clarify-idle-vibration']);
  assert.match(first.followUpQuestions[0],/دورات المحرك/);
  assert(canLinkDiagnosticAnswer('العداد ثابت، والرجفة بحسها بالمقعد أكتر شي.',first.followUpQuestions[0]));
  assert(!canLinkDiagnosticAnswer('شو الفرق بين ABS ومانع الانزلاق؟',first.followUpQuestions[0]));
  const alternate=await knowledge.assess({language:'en',observations:[complaint],vehicle,priorQuestions:first.followUpQuestions},false);
  assert(!alternate.followUpIds.includes(first.followUpIds[0]));
  const heat=await knowledge.assess({language:'ar',observations:['حرارة الماتور بتعلى وأنا عالواقف وبترجع طبيعية على الطريق.']},false);
  assert(heat.possibleCauses.some(cause=>cause.id==='cooling-fan'));
});

test('an explicitly separate issue omits the previous diagnostic dialogue and hypotheses from Gemini',()=>{
  const turn={...input,message:'New problem: my starter now cranks slowly after sitting overnight.'};
  const ctx=buildConversation(turn,{...baseline,assistant:{intent:'DIAGNOSTIC',source:'REVIEWED_KNOWLEDGE',text:'Reviewed',topics:[],citations:[]}},
    {...saved,priorHypotheses:['cooling-fan']});
  assert.equal(ctx.lane,'diagnostic');
  assert.deepEqual(ctx.payload.dialogue,[]);
  assert.deepEqual(ctx.payload.reported,[]);
  assert.equal(ctx.payload.previousHypotheses,undefined);
});

test('general driving and maintenance advice passes a deterministic safety check',()=>{
  const riskyAdvice=[
    'Avoid resting your foot on the brake pedal while stopped on inclines.',
    'Put it in neutral to coast downhill.',
    'Use the accelerator to keep the car still on a slope.',
    'ما تدعس على الفرامل إذا كنت واقف على طلعة.',
    'Work under the vehicle supported only by the jack.',
  ];
  for(const advice of riskyAdvice)assert(unsafeOperationalAdvice(advice),advice);
  for(const advice of ['Keep the vehicle secured with the foot brake while stopped on the hill.',
    'Do not take your foot off the brake while stopped on a slope.',
    'Do not coast downhill in neutral.'])assert(!unsafeOperationalAdvice(advice),advice);
  const turn={...input,message:'How do I hold the car on a hill in stop and go driving?'};
  const ctx=buildConversation(turn,baseline);
  const legacy={intent:'ADVISORY' as const,source:'GEMINI' as const,text:riskyAdvice[0],citations:[],topics:[]};
  const accepted=acceptConversation({...answer,text:riskyAdvice[0]},turn,baseline,undefined,ctx.evidence);
  for(const reviewed of [accepted?.assistant,safeStoredAdvisory(legacy,turn.message,'en')]){
    assert.equal(reviewed?.source,'REVIEWED_KNOWLEDGE');
    assert.match(reviewed?.text??'',/secured with the foot brake/);
    assert(!reviewed?.text.includes(riskyAdvice[0]));
  }
});

test('critical controls and warnings survive a sudden change of subject in three registers',()=>{
  const scenarios=[
    ['LOSS_OF_BRAKING','وأنا بسوق فجأة دعسة الفرامل صارت تنزل للآخر والسيارة مش راضية توقف زي العادة، شو أعمل؟'],
    ['LOSS_OF_BRAKING','بينما أقود هبطت دواسة المكابح إلى الأرض والمركبة لا تتوقف.'],
    ['LOSS_OF_BRAKING','The pedal sank to the floor and the brakes barely slow the car now.'],
    ['LOSS_OF_BRAKING','My brake pedal has fallen right to the floor and the car barely slows down.'],
    ['LOSS_OF_STEERING','لفيت الدركسون والعجلات قدام ما بتستجيب.'],
    ['FIRE_OR_ENGINE_SMOKE','أرى ألسنة لهب تحت غطاء المحرك.'],
    ['POSSIBLE_FUEL_LEAK','Gasoline is dripping into a puddle beneath the car.'],
    ['ENGINE_OVERHEATING','مؤشر الحرارة دخل المنطقة الحمراء وطلع بخار من تحت الكبوت.'],
    ['LOW_OIL_PRESSURE_WARNING','The red oil pressure warning light came on while the engine was running.'],
  ] as const;
  for(const [code,message] of scenarios){
    assert(detectHazards(message).includes(code),message);
    assert(evaluateSafetyEvidence(['What’s the difference between DCT and CVT?','No brake issues earlier.',message]).codes.includes(code),message);
  }
  for(const message of ['وش أعمل لو دعسة الفرامل نزلت للآخر؟ سؤال عام.', 'ما نزلت دعسة الفرامل للأرض والسيارة توقف طبيعي.'])
    assert(!detectHazards(message).includes('LOSS_OF_BRAKING'),message);
});

test('new loss of braking bypasses unavailable retrieval and inference after an advisory turn',async()=>{
  let downstream=0;
  const unavailable=async()=>{downstream++;throw new Error('Dependency unavailable');};
  class UnavailableKnowledge extends AutomotiveKnowledge { override assess=unavailable; }
  const engine=new DiagnosticEngine({assess:unavailable},new UnavailableKnowledge(),undefined,new AutomotiveAssistant(unavailable));
  const turn={...input,language:'ar' as const,message:'دعسة البريك غاصت للاخير والسيارة مش قادرة تهدي'};
  const report=await engine.assess(turn,{...saved,observations:[],safetyObservations:['What does ABS do?'],
    dialogue:[{message:'What does ABS do?',intent:'ADVISORY',topics:[]}]});
  assert.equal(downstream,0);
  assert.equal(report.generation,'SAFETY_ONLY');
  assert.equal(report.safety.level,'EMERGENCY');
  assert.deepEqual(report.followUpQuestions,[]);
  assert(report.safety.actions.length>=3);
});

test('steady revs update the loaded-idle differential and answer inspection urgency',async()=>{
  const vehicle={make:'Hyundai',model:'Sonata',year:2023,fuel:'PETROL'};
  const first='سيارتي بترج لما أوقف عالإشارة والقير على D، ولما أحطه على N بتخف الرجّة كثير.';
  const message='دورات المحرك ثابتة تقريبًا، والرجّة بحس فيها بالمقود والكرسي، ولما أحط القير على N بتختفي تقريبًا. السيارة ماشية 65 ألف كيلومتر. شو الاحتمال الأقرب وهل لازم أروح عالورشة فورًا؟';
  const turn={...input,language:'ar' as const,vehicle,message};
  const knowledge=new AutomotiveKnowledge();
  const initial=await knowledge.assess({...turn,observations:[first]},false);
  assert(!initial.possibleCauses.some(cause=>cause.id==='idle-loaded-powertrain-vibration'));
  const updated=await knowledge.assess({...turn,observations:[first,message],priorQuestions:initial.followUpQuestions,
    answers:[{question:initial.followUpQuestions[0],observation:2}]},false);
  assert.equal(updated.possibleCauses[0]?.id,'idle-loaded-powertrain-vibration');
  const grounded={...baseline,language:turn.language,possibleCauses:updated.possibleCauses,
    knowledge:{status:updated.status,ranking:updated.ranking,reportedCodes:updated.reportedCodes,differential:updated.possibleCauses}};
  const evidence=buildConversation(turn,grounded,{...saved,observations:[first]}).evidence;
  const reply=diagnosticConversation(turn,grounded,evidence);
  assert.match(reply.assistant?.text??'',/ثبات دورات المحرك/);
  assert.match(reply.assistant?.text??'',/رتّب فحصًا قريبًا/);
  assert.match(reply.assistant?.text??'',/قراءة العداد/);
  assert.equal(reply.confirmedDiagnosis,null);
});
