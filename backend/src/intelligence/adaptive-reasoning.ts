
import type {VehicleSnapshot} from './contracts.js';
import {assertionAt,evidenceClauses} from './evidence-language.js';
import type {Question} from './knowledge-base.js';
import {normalizeSignal, type Cue} from './knowledge-cues.js';
import type {StructuredEvidence} from './structured-evidence.js';
import {linkedOperatingContext} from './semantic-observations.js';

type Effect = readonly [Cue, 'PRESENT' | 'ABSENT'];
type Choice = {id: string; match: RegExp; effects?: readonly Effect[]; condition?: string; relief?:string};
type Semantics = {yes?: Effect; no?: Effect; choices?: readonly Choice[]; observationOnly?: boolean};
export type AnswerIntent = 'YES' | 'NO' | 'CHOICE' | 'UNKNOWN' | 'CONDITIONAL' | 'CORRECTION' | 'PARTIAL' | 'FREE_TEXT';
export type QuestionLink = {question: string; observation: number};
export type InterpretedAnswer = {questionId: string; observation: number; intent: AnswerIntent; choice?: string;
  conditions: string[]; evidence: StructuredEvidence[]};

const present = (cue:Cue): Effect => [cue,'PRESENT'];
const absent = (cue:Cue): Effect => [cue,'ABSENT'];
const binary = (cue:Cue): Semantics => ({yes:present(cue),no:absent(cue)});
export const adaptiveClarifications:Readonly<Record<string,Question>>={
  cooling:{id:'clarify-cooling',prompt:{
    en:'How does the temperature gauge change when you stop or start moving?',
    ar:'كيف بيتغيّر عدّاد الحرارة لما توقف أو ترجع تمشي؟',
  },answeredBy:[]},
  hvac:{id:'clarify-hvac',prompt:{
    en:'What changed at the vents: the airflow or how cold the air feels?',
    ar:'شو تغيّر بالفتحات: قوّة الهوا ولا برودته؟',
  },answeredBy:[]},
  engine:{id:'clarify-engine',prompt:{
    en:'Does it happen while trying to start, or while the engine is already running?',
    ar:'بتصير وأنت بتحاول تشغّل السيارة، ولا والمحرّك شغّال؟',
  },answeredBy:[]},
  idleVibration:{id:'clarify-idle-vibration',prompt:{
    en:'From what you already noticed during the shake, was the engine speed steady or did it fluctuate?',
    ar:'من اللي لاحظته وقت الرجّة، هل كانت دورات المحرك ثابتة ولا كانت تعلى وتنزل؟',
  },answeredBy:[],driverObservation:true},
  turning:{id:'clarify-turning-noise',prompt:{
    en:'From what you already noticed, did the noise come from a particular side, and was it only on left turns, right turns, or both?',
    ar:'من اللي لاحظته، الصوت جاي من جهة معيّنة؟ وبيطلع باللفة عالشمال، عاليمين، ولا بالجهتين؟',
  },answeredBy:[]},
  observation:{id:'clarify-observation',prompt:{
    en:'What did you notice first: a sound, a warning light, or trouble starting?',
    ar:'شو أول إشي لاحظته: صوت، لمبة تحذير، ولا صعوبة بالتشغيل؟',
  },answeredBy:[]},
};

export function personalUnclearReport(value:string,hasVehicle=false){
  if(hasVehicle&&/^(?:something (?:feels? off|seems? wrong)|(?:حاسس |حاسه )?(?:في )?(?:اشي|شي) غريب|(?:بتعمل |بصير )حرك[هة] غريب[هة]|كل (?:كم|عد[هة]) يوم.{0,20}(?:غريب[هة]?|مش طبيعي[هة]?)(?:.{0,20}(?:عادي|طبيعي))?)[.!؟ ]*$/u.test(value))return true;
  return /\b(?:my|our|this) (?:car|vehicle|van|truck)\b/u.test(value)&&
    /\b(?:feels? off|seems? off|acting (?:up|oddly|strange)|something (?:feels? |seems? |is )?(?:off|wrong)|doesn.t feel right)\b/u.test(value)||
    /سيارتي|مركبتي|سيارتنا|السيار[هة] عندي/u.test(value)&&
    /(?:اشي|شي) (?:غريب|غلط|مش طبيعي)|مش طبيعي[هة]?|بتتصرف بغراب[هة]/u.test(value);
}

export const brakeEffortQuestion:Question={id:'brake-effort-context',prompt:{
  en:'From what you already noticed, did the pedal pulse with light braking too, or only during a hard stop?',
  ar:'من اللي لاحظته، الدواسة بتنبض كمان مع فرملة خفيفة، ولا بس مع وقفة قوية؟',
},answeredBy:[]};

const clarificationReasons:Readonly<Record<string,readonly [string,string]>>={
  'brake-effort-context':['That helps distinguish a recurring pedal pulse in ordinary braking from one tied to hard stops.',
    'هالتفصيل بيساعد نفرّق بين نبض متكرر مع الفرملة العادية ونبض مرتبط بالوقفات القوية.'],
  'clarify-hvac':['Airflow and outlet temperature are separate clues.',
    'قوّة الهوا وحرارته علامتين مختلفتين بيساعدوا نحدد شو لازم ينفحص.'],
  'p4-load-behavior':['Stumbling and a smooth loss of pull call for different checks.',
    'التقطيع وضعف السحب مع دوران سلس بيحتاجوا فحوصات مختلفة.'],
  'load-engine-transfer':['A rise in revs without speed points to a different inspection than engine hesitation.',
    'ارتفاع اللفات بدون زيادة بالسرعة بيوجّه لفحص مختلف عن تردّد المحرك.'],
};
export function clarificationReason(id:string|undefined,language:'en'|'ar'){
  return id?clarificationReasons[id]?.[language==='ar'?1:0]:undefined;
}

const semantics: Record<string,Semantics> = {
  'load-engine-transfer':{observationOnly:true,choices:[
    {id:'rpm-without-speed',match:/^(?:revs? (?:go up|rise) but speed (?:does not|doesn t)|rpm rises without speed|اللفات بتعلى والسرعه ما بتزيد|بعلى صوت المحرك بدون سرعه)$/u,
      effects:[present('drivelineSlip')],condition:'acceleration'},
    {id:'stumbles',match:/^(?:stumbles?|it stumbles|engine stumbles|it hesitates|بيقطع|بتقطع|المحرك بيقطع|بيتردد)$/u,
      effects:[present('loadStumble')],condition:'acceleration'},
  ]},
  'transfer-gear-type':{observationOnly:true,choices:[
    {id:'manual',match:/^(?:manual|manual gearbox|manual transmission|يدوي|قير يدوي|القير يدوي|قير عادي)$/u,
      effects:[present('transmissionManual'),absent('transmissionAutomatic')]},
    {id:'automatic',match:/^(?:automatic|automatic gearbox|automatic transmission|cvt|اوتوماتيك|اتوماتيك|القير اوتوماتيك)$/u,
      effects:[present('transmissionAutomatic'),absent('transmissionManual')]},
  ]},
  'plug-charge-mode':{observationOnly:true,choices:[
    {id:'ac-works',match:/^(?:ac (?:works|charges)|(?:i )?can charge on ac|شحن ac شغال|ac شغال)$/u,effects:[present('evAcChargeWorks')]},
    {id:'dc-works',match:/^(?:dc (?:works|charges)|(?:i )?can charge on dc|شحن dc شغال|dc شغال|الشحن السريع شغال)$/u,effects:[present('evDcChargeWorks')]},
  ]},
  'brake-effort-context':{observationOnly:true,choices:[
    {id:'light-braking',match:/^(?:also with light braking|even with light braking|كمان مع فرمله خفيفه|حتي مع فرمله خفيفه)$/u,condition:'gentleBraking'},
    {id:'hard-stop',match:/^(?:only (?:on|during) hard stops?|بس مع وقفه قويه|فقط عند الفرمله القويه)$/u,condition:'hardBraking'},
  ]},
  'p4-load-behavior':{observationOnly:true,choices:[
    {id:'stumbles',match:/^(?:stumbles?|it stumbles|the engine stumbles|بيقطع|يقطع|المحرك بيقطع)$/u,
      effects:[present('ignitionFault')],condition:'acceleration'},
    {id:'smooth',match:/^(?:smooth|runs smoothly|it runs smoothly|شغال بسلاسه|بيضل شغال بسلاسه|دون تقطيع)$/u,
      effects:[absent('ignitionFault')],condition:'acceleration'},
  ]},
  'p4-ignition-moisture':{choices:[
    {id:'damp-only',match:/^(?:only (?:in )?damp weather|only when damp|بس مع الرطوبه|فقط في الرطوبه)$/u,
      effects:[present('ignitionMoisture')],condition:'damp'},
    {id:'also-dry-load',match:/^(?:also in dry weather under load|also when accelerating in dry weather|كمان مع التسارع بالجو الجاف|ايضا مع التسارع في الجو الجاف)$/u,
      effects:[present('ignitionFault')],condition:'acceleration'},
  ]},
  'clarify-cooling':{choices:[
    {id:'stop-rise',match:/^(?:(?:it )?(?:rises|goes up) (?:while |when )?(?:i am |i m )?(?:stopped|idling)(?: and| then)? (?:drops|falls|goes down) (?:when |while )?(?:i start |i am |i m )?(?:moving|driving)|(?:بتعل[اي]|بتطلع) (?:عالواقف|وانا واقف|لما اوقف) (?:وبتنزل|وبترجع) (?:لما |بس )?(?:امشي|بمشي))$/u,
      effects:[present('overheating'),present('trafficHeat')],condition:'idle',relief:'speed'},
    {id:'moving-rise',match:/^(?:(?:it )?(?:rises|goes up) (?:even )?(?:while |when )?(?:i am |i m )?(?:moving|driving)|(?:بتعل[اي]|بتطلع) (?:حتي )?(?:وانا ماشي|لما امشي|وانا بسوق))$/u,
      effects:[present('overheating')],condition:'speed'},
    {id:'usual-range',match:/^(?:stays? (?:in its usual range|normal)|بضل (?:ضمن )?(?:المدي الطبيعي|طبيعي)|ما بتطلع عن الطبيعي)$/u,
      effects:[absent('overheating'),absent('trafficHeat')]},
  ]},
  'clarify-hvac':{choices:[
    {id:'weak-flow',match:/^(?:weaker airflow|weak airflow|the airflow is weaker|هوا اضعف|تدفق الهوا اضعف|الهوا ضعيف)$/u,effects:[present('weakAirflow')]},
    {id:'warm-air',match:/^(?:air is warm|the air is warm|warm air|الهوا دافي|الهوا مش بارد)$/u,effects:[present('weakAc')]},
  ]},
  'clarify-idle-vibration':{observationOnly:true,choices:[
    {id:'steady',effects:[present('steadyIdleSpeed')],condition:'steadyIdleSpeed',match:/^(?:steady|stable|(?:the )?(?:rpm|engine speed|tachometer) (?:stays? |was |is )?(?:steady|stable))\b|^(?:(?:عداد (?:الدورات|المحرك)|العداد|دورات المحرك|الار بي ام) )?(?:كان |ضل |ظل )?(?:ثابت[هة]?|مستقر[هة]?)(?=\s|$)/u},
    {id:'fluctuating',condition:'fluctuatingIdleSpeed',match:/^(?:fluctuat\w*|(?:the )?(?:rpm|engine speed|tachometer) (?:jumps?|fluctuat\w*|goes up and down))\b|^(?:(?:عداد (?:الدورات|المحرك)|العداد|دورات المحرك) )?(?:بتعلى وتنزل|بطلع وبنزل|يتذبذب|بتذبذب|بتطلع وبتنزل)(?=\s|$)/u},
  ]},
  'clarify-engine':{choices:[
    {id:'starting',match:/^(?:while trying to start|on startup|وقت التشغيل|وانا بحاول اشغلها)$/u,condition:'starting'},
    {id:'running',match:/^(?:while the engine is running|engine already running|والمحرك شغال|وهو شغال)$/u,condition:'running'},
  ]},
  'clarify-observation':{choices:[
    {id:'sound',match:/^(?:a sound|a noise|صوت|صوت غريب)$/u,effects:[present('unusualNoise')]},
    {id:'warning',match:/^(?:a warning light|warning light|لمب[هة] تحذير)$/u},
    {id:'starting',match:/^(?:trouble starting|صعوب[هة] بالتشغيل)$/u,condition:'starting'},
  ]},
  'crank-speed':{choices:[
    {id:'no-rotation',match:/^(?:none|no crank|did not turn|doesn.t turn|does not turn|ما دار|ما بلف|ما لف|لا يدور|لم يدر|ولا لفه)$/u,effects:[present('noCrank')]},
    {id:'slow',match:/^(?:slow(?:ly)?|sluggish(?:ly)?|ببطء|بطيء|بطيئه|بطي|على مهله|بالراحه)$/u,effects:[present('slowCrank')]},
    {id:'normal',match:/^(?:normal(?:ly)?|usual speed|عادي[هة]?|طبيعي[هة]?|سرعته المعتاده)$/u,effects:[present('normalCrank')]},
  ]},
  'brake-only':{choices:[
    {id:'steady-speed',match:/^(?:(?:also |even )?(?:at (?:a )?steady speed|without braking|off the brakes)|(?:كمان )?(?:على سرعه ثابته|بدون فرمله|من غير فرامل|من غير ما افرمل))$/u,effects:[present('roadVibration')]},
    {id:'braking-only',match:/^(?:only (?:when braking|under braking)|(?:بس|فقط) (?:مع الفرمله|لما افرمل|وقت الفرمله|عند الفرمله|عالفرامل))$/u,effects:[present('brakeVibration'),absent('roadVibration')]},
  ]},
  'p4-suspension-contrast':{choices:[
    {id:'rebound',match:/^(?:after (?:the |a )?bumps?|(?:بس )?بعد (?:ال)?مطب|بعد المطبات)$/u,effects:[present('bounce')]},
    {id:'steady-speed',match:/^(?:on smooth roads?|at (?:a )?(?:steady|certain) speed|عالطريق المستوي|على سرعه ثابته)$/u,effects:[present('roadVibration')]},
  ]},
  'temperature-pattern':{choices:[
    {id:'cold-only',match:/^(?:only (?:when cold|in the morning)|(?:بس|فقط) (?:الصبح|صباحا|وهي بارده|وهو بارد|عالبارد))$/u,effects:[absent('hotRestart')],condition:'cold-start-or-morning'},
    {id:'after-warm-stop',match:/^(?:after (?:a )?warm stop|بعد ما اطفيه وهو حامي|بعد ما اطفيها وهي ساخنه)$/u,effects:[present('hotRestart')],condition:'hot-restart'},
  ]},
  'cabin-heat':{yes:present('weakCabinHeat'),no:present('normalCabinHeat')},
  'idle-change':{yes:present('roughIdle')},
  'steering-warning':binary('steeringWarning'),
  'tyre-work':binary('newTyres'),
  'p4-battery-event':binary('chargingWarning'),
  'power-loss-pattern':binary('fuelStarve'),
  'parking-pattern':binary('afterParking'),
  'p5-long-crank':binary('extendedCrank'),
  'p4-wiper-sweep':{yes:present('wiperSweepNormal')},
  // Confirmation for a second door function still needs the Phase 4 same-message/same-door gate.
  'p4-door-shared':{observationOnly:true,choices:[
    {id:'window-only',match:/^(?:only the window|just the window|الشباك لحاله|بس الشباك|الزجاج فقط)$/u},
    {id:'two-functions',match:/^(?:both|both functions|الثنتين|الاثنين|الوظيفتين)$/u},
  ]},
  'p4-door-ajar':{observationOnly:true,choices:[
    {id:'physical-latch',match:/^(?:wouldn.t latch|doesn.t latch|won.t close|الباب ما بسكر|ما بسكر|الاغلاق)$/u},
    {id:'signal-only',match:/^(?:only the warning|just the warning|التحذير بس|بس التحذير|التنبيه فقط)$/u},
  ]},
  'p4-display-reset':{observationOnly:true,choices:[
    {id:'one-phone',match:/^(?:only my phone|just one phone|هاتف واحد|بس تلفوني|بس مع تلفوني)$/u},
    {id:'without-phone',match:/^(?:even without (?:a )?phone|without (?:a )?phone|بدون تلفون|بدون هاتف|حتى بدون هاتف)$/u},
  ]},
  'p5-fuel-pressure-conflict':{observationOnly:true},
};

export const longCrankQuestion:Question={id:'p5-long-crank',
  prompt:{en:'When the engine did start, did the starter have to turn it longer than usual?',
    ar:'عندما اشتغل المحرك فعلًا، هل احتاج المارش إلى تدويره مدة أطول من المعتاد؟'},answeredBy:['extendedCrank']};

export const fuelPressureConflict:Question = {
  id:'p5-fuel-pressure-conflict',
  prompt:{en:'Did the normal fuel-pressure reading refer to the same visit and starting condition as the reported low reading?',
    ar:'هل كانت قراءة ضغط الوقود الطبيعية من الزيارة نفسها وفي ظروف التشغيل نفسها التي ذُكرت فيها القراءة المنخفضة؟'},
  answeredBy:[],
};

export const questionKey = (value:string) => normalizeSignal(value).replace(/[^\p{L}\p{N}]/gu,'');
const unknown = /^(?:i (?:do not|don.t) know|(?:i am |i m )?not sure|unsure|unknown|no idea|can.t tell|ما بعرف|مش عارف[هة]?|ما ادري|لا اعرف|مش متاكد[هة]?|لست متاكد[اةه]?|غير متاكد|ما انتبهت)\b/u;
const unknownArabic = /^(?:ما بعرف|مش عارف[هة]?|ما ادري|لا اعرف|مش متاكد[هة]?|لست متاكدا|غير متاكد|ما انتبهت)(?:\s|$)/u;
const yes = /^(?:yes|yeah|yep|correct|نعم|اجل|ايو[ها]|اي|اه)(?:\s|$)/u;
const no = /^(?:no|nope|لا|لاا|كلا)(?:\s|$)/u;
const correction = /^(?:actually|correction|i meant|تصحيح|قصدي|بالاحري|لا قصدي)(?:\s|$)/u;
const conditionPatterns: Record<string,RegExp> = {
  intermittent:/\b(?:sometimes|occasionally|not always|intermittent)\b|(?:احيانا|مرات|مش دايما|مش دائماً|مش دائما|مو دايما)/u,
  morning:/\b(?:morning)\b|الصبح|صباحا/u,
  cold:/\bcold\b|بارد[هة]?|عالبارد/u,
  acceleration:/\b(?:accelerat\w*|under load)\b|لم[ا] ادعس|لما بدعس|التسارع|تحت الحمل/u,
  restricted:/\b(?:only|except|unless)\b|(?:^|\s)(?:بس|فقط)(?:\s|$)/u,
};
const conditionOnly = /^(?:sometimes|not always|occasionally|(?:only )?(?:when accelerating|in the morning|when cold)|(?:بس )?(?:الصبح|وهي بارده|وهو بارد|لما ادعس|لما بدعس)|احيانا|مش دايما|مش دائما|مرات)$/u;
const otherCar = /\b(?:other car|another (?:vehicle|car)|previous car)\b|سيار[هة] ثاني[هة]|السيار[هة] الثاني[هة]|السيار[هة] التاني[هة]/u;

const scopedDenial=/^(?:not|never|no|مش|مو|لا|ولا|ابدا)(?=\s)\s+/u;
const exclusiveCondition=/^(?:only|just|بس|فقط)(?=\s)/u;

function answerConditions(value:string){
  const denial=scopedDenial.exec(value);
  return {denied:!!denial,conditions:linkedOperatingContext(denial?value.slice(denial[0].length):value)};
}

function brakeAnswerScopes(excerpt:string){
  return evidenceClauses([excerpt]).map((clause,index,clauses)=>{
    const text=clause.normalized.replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/gu,' ').trim();
    const prefix=correction.exec(text);
    const value=prefix?text.slice(prefix[0].length):text;
    const separator=excerpt.slice(clauses[index-1]?.end??0,clause.start);
    const hasRestriction=/(?:^|[\s,،])بس\s*$/u.test(separator)&&clause.boundary==='contrast';
    return {...answerConditions(value),exclusive:hasRestriction||exclusiveCondition.test(value)};
  });
}

const ventAnswerIds=new Set(['clarify-hvac','hvac-airflow-clarification']);
const airflowSubject=/\b(?:air[ -]?flow|flow|air from the vents|air volume)\b|تدفق|دفع الهوا|قوه الهوا/u;
const normalFlow=/\b(?:normal|strong|plenty|usual)\b|(?:طبيعي|عادي|قوي|منيح)/u;
const lowFlow=/\b(?:weak|low|reduced|barely)\b|(?:ضعيف|خفيف|اضعف|بالكاد)/u;
const warmVent=/\b(?:warm|lukewarm|tepid|not cold|isn.t cold)\b|(?:دافي|دافئ|فاتر|مش بارد|مو بارد)/u;
const coldVent=/\b(?:cold|cool)\b|(?:بارد|ساقع)/u;

function ventAnswerEffects(excerpt:string):Effect[]{
  const effects=new Map<Cue,Effect>();
  for(const clause of evidenceClauses([excerpt])){
    if(clause.hypothetical||clause.attribution==='OTHER_VEHICLE'||clause.timing==='HISTORICAL')continue;
    const value=clause.normalized;
    const flow=airflowSubject.test(value);
    if(!flow&&/\b(?:engine|coolant|radiator|heater|outdoor|weather)\b|(?:المحرك|الماتور|الرديتر|الدفايه|برا السياره|الطقس)/u.test(value))continue;
    const warm=warmVent.exec(value);
    const cold=!warm&&coldVent.exec(value);
    const low=lowFlow.exec(value),normal=normalFlow.exec(value);
    const accept=(match:RegExpExecArray)=>assertionAt(clause,match.index,match[0].length,
      /^(?:not|isn.t|مش|مو) /u.test(match[0]))==='PRESENT';
    if(flow&&low&&accept(low))effects.set('weakAirflow',present('weakAirflow'));
    if(flow&&normal&&accept(normal))effects.set('weakAirflow',absent('weakAirflow'));
    if(warm&&accept(warm))effects.set('weakAc',present('weakAc'));
    if(cold&&accept(cold))effects.set('weakAc',absent('weakAc'));
  }
  return [...effects.values()];
}

export function canLinkAnswer(message:string,questionId?:string|null) {
  const clean=normalizeSignal(message).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/gu,' ').trim();
  if(!clean||otherCar.test(clean))return false;
  if(clean.split(' ').length>12&&questionId!=='clarify-idle-vibration')return false;
  const prefix=correction.exec(clean);
  const value=prefix?clean.slice(prefix[0].length):clean;
  const recipes=questionId===undefined?Object.values(semantics):questionId&&semantics[questionId]?[semantics[questionId]]:[];
  return unknown.test(value)||unknownArabic.test(value)||conditionOnly.test(value)||answerConditions(value).conditions.length>0||
    questionId==='brake-only'&&brakeAnswerScopes(message).some(scope=>scope.conditions.length>0)||
    !!questionId&&ventAnswerIds.has(questionId)&&ventAnswerEffects(message).length>0||
    /^(?:yes|yeah|yep|no|nope|نعم|اجل|ايو[ها]|اه|ل[اأ]|كلا)$/u.test(value)||
    recipes.some(rule=>rule.choices?.some(choice=>choice.match.test(value)));
}

export function interpretAnswer(link:QuestionLink, excerpt:string, question:Question):InterpretedAnswer {
  const cleaned=normalizeSignal(excerpt).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/gu,' ').trim();
  const correctionPrefix=correction.exec(cleaned);
  const value=correctionPrefix?cleaned.slice(correctionPrefix[0].length):cleaned;
  const conditions=Object.entries(conditionPatterns).filter(([,pattern])=>pattern.test(value)).map(([key])=>key);
  const qualified=answerConditions(value);
  for(const condition of qualified.conditions)if(!conditions.includes(condition))conditions.push(condition);
  const recipe=question.confirmsCue?binary(question.confirmsCue):semantics[question.id];
  const unknownValue=unknown.test(value)||unknownArabic.test(value);
  const foreign=otherCar.test(value)||evidenceClauses([excerpt]).some(clause=>clause.attribution==='OTHER_VEHICLE');
  const option=unknownValue||foreign?undefined:recipe?.choices?.find(entry=>entry.match.test(value));
  if(option?.condition)conditions.push(option.condition);
  const yesMatch=yes.exec(value);
  const noMatch=no.exec(value);
  const bare=!!(yesMatch?.[0].trim()===value||noMatch?.[0].trim()===value);
  const scopes=question.id==='brake-only'?brakeAnswerScopes(excerpt):[];
  const ventEffects=ventAnswerIds.has(question.id)?ventAnswerEffects(excerpt):[];
  const brakeFacts=new Map<Cue,{effect:Effect;conditions:string[]}>();
  for(const scope of scopes){
    const {conditions:local,denied,exclusive}=scope;
    const onBrake=local.includes('braking')&&!local.includes('coasting');
    const offBrake=local.includes('coasting')||local.includes('speed')&&!onBrake;
    if(denied&&onBrake)brakeFacts.set('brakeVibration',{effect:absent('brakeVibration'),conditions:local});
    if(denied&&offBrake)brakeFacts.set('roadVibration',{effect:absent('roadVibration'),conditions:local});
    if(!denied&&exclusive&&onBrake){
      brakeFacts.set('brakeVibration',{effect:present('brakeVibration'),conditions:local});
      if(!brakeFacts.has('roadVibration'))brakeFacts.set('roadVibration',{effect:absent('roadVibration'),conditions:['coasting']});
    }
    for(const condition of local)if(!conditions.includes(condition))conditions.push(condition);
  }
  // The question identifies which earlier symptom the driver is narrowing.
  // A condition on its own does not imply a fault or an unrelated cue.
  const contextualEffects:Effect[]=ventEffects.length?ventEffects:scopes.length?[...brakeFacts.values()].map(fact=>fact.effect):
    question.id==='parking-pattern'&&conditions.includes('parked')&&!qualified.denied?[present('afterParking')]:[];
  const intent:AnswerIntent=foreign?'FREE_TEXT':unknownValue?'UNKNOWN':correctionPrefix?'CORRECTION':option||ventEffects.length?'CHOICE':
    conditions.length?'CONDITIONAL':bare?(yesMatch?'YES':'NO'):yesMatch||noMatch?'PARTIAL':'FREE_TEXT';
  // A qualifier can materially change the question. Only an explicit catalog choice
  // or a bare response to a reviewed observation can write symptom evidence.
  const effects=foreign||unknownValue?[]:option?.effects??(bare&&recipe?
    [yesMatch?recipe.yes:recipe.no].filter((item):item is Effect=>!!item):contextualEffects);
  return {
    questionId:question.id,observation:link.observation,intent,conditions:foreign?[]:conditions,...(option?{choice:option.id}:{}),
    evidence:effects.map(([id,assertion])=>({id,kind:'SYMPTOM',system:'vehicle',assertion,excerpt,
      observation:link.observation,question:link.question,attribution:'UNSPECIFIED',timing:'UNSPECIFIED',
      conditions:option?conditions:brakeFacts.get(id)?.conditions??conditions,
      ...(option?.relief?{triggeringConditions:conditions,relievingConditions:[option.relief]}:{}),
      correction:!!correctionPrefix,source:'LINKED_ANSWER'})),
  };
}

export function questionTargets(question:Question):Cue[] {
  const rule=semantics[question.id];
  return [...new Set([...question.answeredBy,...[rule?.yes,rule?.no,...(rule?.choices?.flatMap(choice=>choice.effects??[])??[])]
    .filter((effect):effect is Effect=>!!effect).map(([cue])=>cue)])];
}

export function observationOnly(question:Question) {
  return !!semantics[question.id]?.observationOnly;
}

export type DiagnosticState = {
  currentSymptoms:string[]; confirmedEvidence:StructuredEvidence[]; negatedEvidence:StructuredEvidence[];
  uncertainEvidence:StructuredEvidence[]; contradictoryEvidence:StructuredEvidence[];
  vehicle?:VehicleSnapshot; temporalContext:string[]; operatingConditions:string[];
  activeHypotheses:string[]; weakenedHypotheses:string[]; missingInformation:string[];
  askedQuestionIds:string[]; answeredQuestionIds:string[]; answers:InterpretedAnswer[];
  progress:'CLARIFY'|'PRELIMINARY'|'ABSTAIN';
};

