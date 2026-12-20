import type {DiagnosticResult,ServiceDecision,ServiceMode,VehicleSnapshot} from './contracts.js';
import {assertedMatches,evidenceClauses,fabricatedEvidence} from './evidence-language.js';
import {roadsideIntent} from './automotive-guidance.js';
import {requiresEmergencyResponders} from './automotive-safety.js';

export type ServiceContext = {messages:readonly string[]; priorQuestion?:ServiceDecision['question']; location?:{latitude:number;longitude:number}};
const modes=new Set<ServiceMode>(['WORKSHOP','ON_SITE','ONLINE']);

export function isMechanicMode(value:ServiceDecision['primary']):value is ServiceMode {
  return modes.has(value as ServiceMode);
}

const request={
  ONLINE:/\b(?:want|need|like|book|arrange|prefer|can i|could i)\b.{0,38}\b(?:online (?:mechanic |consultation|advice)|remote consultation|consult a mechanic online|mechanic advice online)\b|(?:بدي|اريد|بحاجه|ممكن|احتاج).{0,24}(?:استشاره (?:اونلاين|عن بعد)|ميكانيكي اونلاين)/u,
  ON_SITE:/\b(?:want|need|like|send|arrange|book|can|could)\b.{0,36}\b(?:mobile mechanic|on site mechanic|mechanic come)\b|(?:بدي|محتاج|ممكن|اريد|ابعث|اطلب).{0,22}(?:ميكانيكي متنقل|ميكانيكي يجي)/u,
  WORKSHOP:/\b(?:want|need|like|arrange|book|schedule)\b.{0,36}\b(?:workshop (?:inspection|visit|appointment)|inspection at a workshop|a workshop|a garage)\b|(?:بدي|اريد|احجز|اطلب).{0,24}(?:زياره ورش[هة]|فحص (?:في|بال)ورشه|موعد في ورشه|ورش[هة])/u,
  PARTS:/\b(?:buy|order|purchase|find|need|source|quote|price for)\b.{0,36}\b(?:parts?|replacement|alternator|compressor|sensor|pump|battery|pads?)\b|\bspare parts\b|(?:بدي|اريد|اطلب|اشتري|احتاج).{0,30}(?:قطع[هة]|قطع غيار|بديل|دينمو|حساس|بطاري[هة])/u,
} as const;
const immobilized=/\b(?:won't|will not|cannot|can't|doesn't|does not) (?:start|move|drive)\b|\b(?:no start|no crank|will not turn over|won't turn over|immobili[sz]ed|unable to move)\b|(?:ما|مش|لا) (?:بتمشي|بتشتغل|بتتحرك|بتدور|بلف|تسير|تتحرك)|(?:بطلت|عاجز[هة] عن) (?:تمشي|تتحرك|الحركه)/u;
const mobileAgain=/\b(?:now (?:runs|starts|moves|drives) normally|(?:starts|moves|drives) normally now|can move again|(?:car|vehicle) is drivable)\b|(?:هسا|الان|رجعت)\s+(?:السياره )?(?:بتمشي|بشتغل|بتشتغل|تمشي) (?:عادي|طبيعي)/u;
const parkedSafe=/\b(?:parked safely|safely parked|parked (?:at home|outside (?:my|our) (?:home|house)|in (?:a|the|my) (?:parking lot|driveway|garage))|safe (?:parking (?:lot|area)|place)|off the (?:road|carriageway))\b|(?:راكن[هة]?|واقف[هة]?|متوقف[هة]?).{0,22}(?:بامان|بمكان امن|بموقف امن|قدام الدار|عند البيت|بموقف السيار[هة])|بعيد عن حركه السير/u;
const roadsideUnsafe=/\b(?:live (?:traffic )?lane|active lane|blocking traffic|motorway shoulder|highway shoulder|unsafe (?:roadside|location|spot))\b|(?:وسط|بنص|في نص) (?:السير|الشارع|الطريق)|(?:مسار|حاره) (?:سير|مفتوح)|عكتف (?:الطريق السريع|الاوتوستراد)/u;
const liveLane=/\b(?:live (?:traffic )?lane|active lane|blocking traffic)\b|(?:وسط|بنص|في نص) (?:السير|الشارع السريع)|(?:مسار|حاره) (?:سير|مفتوح)/u;
const reviewedPart=/\b(?:mechanic|technician|shop)\b.{0,42}\b(?:confirmed|identified|verified)\b.{0,28}\b(?:fault|failed|faulty|exact replacement|required part|part needed|needs replacing|needs (?:a |to be )?replac\w*)\b|(?:الميكانيكي|الفني|الورشه).{0,19}(?:اكد|اكدت|حدد|حددت).{0,24}(?:العطل|القطعه|التبديل|تالف|خربان)/u;
const partIdentifier=/\b(?:have|gave me|provided|supplied|recorded|wrote down)\b.{0,36}\b(?:part number|oem number)\b|\b(?:part number|oem number)\s*(?:is\s+|[:#]\s*)[a-z0-9][a-z0-9-]{2,}\b|(?:معي|عندي|اعطاني|عطاني|كتبلي).{0,24}(?:رقم القطع[هة]|رقمها الاصلي)/u;
const partUnconfirmed=/\b(?:not confirmed|still a guess|did not confirm|hasn.t confirmed|(?:do not|don't) have (?:the |a )?part number|wrong part number)\b|(?:ما اكد|لم يؤكد|مش مؤكد|مجرد تخمين|ما معي رقم القطعه|رقم القطعه غلط)/u;
const intermittentSymptom=/\b(?:intermittent|occasional|comes and goes|every now and then|once in a while)\b.{0,45}\b(?:rattle|squeak|hum|noise|vibration)\b|\b(?:rattle|squeak|hum|noise|vibration)\b.{0,45}\b(?:intermittent|occasional|comes and goes|every now and then|once in a while)\b|(?:صوت|طنين|زنه|صرير|رجه|طقطقه).{0,30}(?:متقطع|بيروح وبيجي|بروح وبرجع|بين فتره وفتره)/u;
const movedLocation=/\b(?:back on the road|moved somewhere else)\b|(?:انتقلت لمكان ثاني|غيرت مكاني|طلعت من الموقف)/u;
const noLongerParked=/\bno longer parked\b/u;
const confirmedLocationAfterMobility=/\b(?:cannot|can't|won't|will not) (?:move|start|drive)(?=\s+(?:in|on|at|beside)\b)|(?:ما|مش) (?:بتتحرك|بتمشي|بتشتغل)(?=\s+(?:في|على|عند|جنب)\s)/u;

function observations(context:ServiceContext){
  const usable=evidenceClauses(context.messages.slice(-8)).filter(clause=>!clause.hypothetical&&
    clause.attribution!=='OTHER_VEHICLE'&&clause.timing!=='HISTORICAL'&&!fabricatedEvidence(clause));
  let selected:keyof typeof request|'TOWING'|undefined;
  let mobile:'IMMOBILIZED'|'MOBILE'|'UNKNOWN'='UNKNOWN';
  let site:'SAFE'|'UNSAFE'|'TRAFFIC'|'UNKNOWN'='UNKNOWN';
  let professionallyIdentified=false, referenceGiven=false;
  for(const clause of usable){
    const has=(pattern:RegExp,intrinsic=false)=>assertedMatches(clause,pattern,intrinsic).length>0;
    const locationClause={...clause,normalized:clause.normalized.replace(confirmedLocationAfterMobility,'')};
    const at=(pattern:RegExp)=>assertedMatches(locationClause,pattern).length>0;
    if(clause.correction&&/\b(?:no longer want|do not want|don't want|no need)\b|(?:ما بدي|مش بدي|لا اريد)/u.test(clause.normalized))selected=undefined;
    for(const [mode,pattern] of Object.entries(request) as [keyof typeof request,RegExp][])if(has(pattern))selected=mode;
    const tow=roadsideIntent(clause.text);
    if(tow.requested)selected='TOWING';
    if(tow.breakdown||has(immobilized,true))mobile='IMMOBILIZED';
    if(has(mobileAgain))mobile='MOBILE';
    if(at(movedLocation))site='UNKNOWN';
    if(at(parkedSafe))site='SAFE';
    else if(site==='SAFE'&&(parkedSafe.test(locationClause.normalized)||assertedMatches(locationClause,noLongerParked,true).length))site='UNKNOWN';
    if(at(roadsideUnsafe))site=at(liveLane)?'TRAFFIC':'UNSAFE';
    if(mobile==='IMMOBILIZED'&&at(/\bin (?:live |moving |active )?traffic\b/u))site='TRAFFIC';
    if(has(reviewedPart))professionallyIdentified=true;
    if(has(partUnconfirmed,true)){
      professionallyIdentified=false;
      referenceGiven=false;
    }else if(has(partIdentifier))referenceGiven=true;
  }
  const latest=usable.at(-1)?.message;
  const intermittent=usable.some(clause=>clause.message===latest&&assertedMatches(clause,intermittentSymptom).length);
  return {selected,mobile,site,professionallyIdentified,referenceGiven,intermittent};
}

export function recommendedSpecialties(report:DiagnosticResult,vehicle?:VehicleSnapshot) {
  const powertrain=vehicle?.fuel.trim().toUpperCase();
  const electric=/^(?:ELECTRIC|EV|BEV|HYBRID|HEV|PHEV)$/u.test(powertrain??'');
  const engine=electric?'ELECTRIC_VEHICLES':powertrain==='DIESEL'?'DIESEL_ENGINES':
    powertrain==='PETROL'||powertrain==='GASOLINE'?'PETROL_ENGINES':undefined;
  const systems=[...new Set((report.knowledge?.differential??[]).map(cause=>cause.system))];
  const bySystem:Record<string,string|undefined>={
    engine,fuel:engine,emissions:engine,cooling:engine,transmission:'TRANSMISSION',drivetrain:'TRANSMISSION',
    'electric-charging':'ELECTRIC_VEHICLES',tires:'SUSPENSION',
    'electric-drive':'ELECTRIC_VEHICLES','electrified-braking':'ELECTRIC_VEHICLES',
    'vehicle-network':'AUTO_ELECTRICAL','driver-assistance':'AUTO_ELECTRICAL',restraints:'AUTO_ELECTRICAL',
    electrical:electric?'ELECTRIC_VEHICLES':'AUTO_ELECTRICAL',battery:electric?'ELECTRIC_VEHICLES':'AUTO_ELECTRICAL',
    steering:'SUSPENSION',suspension:'SUSPENSION',brakes:'SUSPENSION',
  };
  const specialties=[...new Set(systems.map(system=>bySystem[system]).filter((value):value is string=>!!value))];
  return {systems,specialties};
}

export function decideService(report:DiagnosticResult,vehicle:VehicleSnapshot|undefined,context:ServiceContext):ServiceDecision {
  const {selected,mobile,site,professionallyIdentified,referenceGiven,intermittent}=observations(context);
  const ar=report.language==='ar';
  const t=(en:string,arabic:string)=>ar?arabic:en;
  const {systems,specialties}=recommendedSpecialties(report,vehicle);
  const specialtyNote=systems.includes('brakes')?t('Confirm brake experience with the provider. Suspension and chassis is the closest directory category.',
    'تأكّد من خبرة الميكانيكي بالفرامل. التعليق والهيكل أقرب تصنيف متاح بالدليل.'):systems.includes('air-conditioning')?
    t('Confirm HVAC experience with the workshop; the directory has no separate HVAC category.',
    'تأكّد من خبرة الورشة بالمكيّف. الدليل ما فيه تصنيف مستقل للتكييف.'):systems.includes('tires')?
    t('Confirm tire inspection and repair capability with the workshop.','تأكّد من قدرة الورشة على فحص الكفر وإصلاحه.'):undefined;
  const decision=(primary:ServiceDecision['primary'],reason:string,next:ServiceDecision['next']=[]):ServiceDecision=>({
    primary,reason,availability:isMechanicMode(primary)?'UNCHECKED':
      primary==='TOWING'||primary==='PARTS'?'NOT_INTEGRATED':'NOT_APPLICABLE',
    specialties,systems,...(specialtyNote?{specialtyNote}:{}),next,
  });
  const clarify=(id:NonNullable<ServiceDecision['question']>['id'],text:string):ServiceDecision=>{
    const repeated=context.priorQuestion?.id===id;
    const why=repeated?t('Service choice still needs this information. A remote discussion can help if you are somewhere safe.',
      'لسّه اختيار الخدمة بيعتمد على هالمعلومة. الاستشارة عن بعد ممكن تساعد إذا كنت بمكان آمن.'):text;
    return {...decision('CLARIFY',why),...(repeated?{}:{question:{id,text}})};
  };
  if(report.safety.level==='EMERGENCY'||requiresEmergencyResponders(report.safety.codes)||site==='TRAFFIC'&&mobile==='IMMOBILIZED'){
    return decision('EMERGENCY',t('Contact local emergency services first and follow their instructions. Arrange transport after responders address the danger.',
      'اتصل بالطوارئ المحلية أولًا واتبع تعليماتهم. رتّب نقل المركبة بعد معالجة الخطر المباشر.'),
      [{mode:'TOWING',condition:t('After responders clear the scene.','بعد ما تتعامل الطوارئ مع الخطر.')}]);
  }
  const towing=()=>decision('TOWING',t('Arrange professional transport without driving the vehicle. Ask the operator to verify the transport method for its model.',
    'رتّب نقل المركبة مع مختص دون قيادتها، وتأكد معه من طريقة النقل المناسبة لطرازها.'),
    [{mode:'WORKSHOP',condition:t('Inspection after the vehicle is transported.','الفحص بعد نقل المركبة للورشة.')}]);
  if(report.safety.level==='STOP_DRIVING'||site==='UNSAFE'||site==='TRAFFIC'||selected==='TOWING')return towing();
  if(selected==='PARTS'){
    if(professionallyIdentified&&referenceGiven)return decision('PARTS',t('Use the part reference from the inspection and verify fitment with a supplier before ordering.',
      'استخدم رقم القطعة اللي حدده المختص وتأكد من توافقها مع المركبة عند المورّد قبل الطلب.'));
    return clarify('PART_CONFIRMATION',t('Has a mechanic confirmed the fault and provided the correct part number for this vehicle?',
      'هل الميكانيكي أكّد العطل بعد الفحص وعطاك رقم القطعة المناسبة لهاي المركبة؟'));
  }
  if(selected==='ONLINE')return decision('ONLINE',t('A remote mechanic can review what you observed and advise on the next inspection.',
    'الميكانيكي عن بُعد بيقدر يراجع اللي لاحظته ويساعدك تحدد الفحص التالي.'));
  if(mobile==='IMMOBILIZED'||selected==='ON_SITE'){
    if(site!=='SAFE')return clarify('SAFE_LOCATION',t('Is the vehicle parked safely away from moving traffic? For mobile service, you can check coverage in the booking step.',
      'هل السيارة واقفة بمكان آمن بعيد عن حركة السير؟ تقدر تتحقق من تغطية الميكانيكي المتنقل في خطوة الحجز.'));
    return decision('ON_SITE',t('A mechanic can inspect it where it is safely parked. Confirm coverage for that location before requesting a visit.',
      'الميكانيكي بيقدر يفحصها بمكان وقوفها الآمن. تحقق من تغطية الموقع قبل طلب الزيارة.'),
      [{mode:'TOWING',condition:t('If the vehicle cannot be repaired safely on site.','إذا تعذّر إصلاح المركبة بأمان في مكانها.')}]);
  }
  const inspection=report.vehicleNeeds?.some(need=>need.kind==='MECHANIC'&&['REQUIRED','POTENTIALLY_REQUIRED'].includes(need.status));
  if(selected==='WORKSHOP'||inspection)return decision('WORKSHOP',t('Arrange an in-person inspection. Ask the provider how to bring the vehicle in if driving safety is uncertain.',
    'رتّب فحصًا مباشرًا. اسأل الورشة عن طريقة إحضار المركبة إذا سلامة قيادتها غير مؤكدة.'),
    systems.length>1?[{mode:'WORKSHOP',condition:t('Tell the workshop about all symptoms so the relevant systems can be assessed separately.',
      'بلّغ الورشة بكل الأعراض حتى تفحص الأنظمة المعنية بشكل منفصل.')}]:[]);
  if(report.assistant?.intent==='ADVISORY'&&report.assistant.source!=='INSUFFICIENT_EVIDENCE')return decision('INFORMATION',
    t('This is an informational request. No immediate booking is indicated.','الطلب للاستفسار، وما في حاجة ظاهرة لحجز خدمة فورًا.'));
  if(intermittent&&report.safety.level==='UNKNOWN'&&!report.followUpQuestions.length)return decision('ONLINE',
    t('A remote mechanic can review when the intermittent symptom occurs and help decide whether it needs an in-person inspection.',
      'الميكانيكي عن بُعد بيقدر يراجع ظروف ظهور العرض المتقطع ويساعدك تحدد إذا بدّه فحص مباشر.'));
  return decision('CLARIFY',t('More observations are needed before choosing a service.','يلزم توضيح الأعراض قبل اختيار الخدمة.'));
}
