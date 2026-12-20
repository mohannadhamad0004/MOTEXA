import type {DiagnosticLanguage, SafetyFinding, Urgency} from './contracts.js';
import {assertionAt, assertedMatches, evidenceClauses, fabricatedEvidence, type EvidenceClause} from './evidence-language.js';
import {assessContextualHazards} from './safety-context.js';
import {dashboardHazards,normalizeDashboardAbbreviations,type DashboardHazards} from './dashboard-safety.js';

type Advice = readonly [warning: string, ...actions: string[]];
type Rule = {
  code: string;
  level: 'EMERGENCY' | 'STOP_DRIVING';
  matches: (clauses: EvidenceClause[],context:ReturnType<typeof assessContextualHazards>&{cabinReports:EvidenceClause[];dashboard:DashboardHazards}) => boolean;
  en: Advice;
  ar: Advice;
};

function reported(clauses: EvidenceClause[], pattern: RegExp, intrinsic = false) {
  return clauses.some(clause=>assertedMatches(clause,pattern,intrinsic).length);
}

function combined(clauses: EvidenceClause[], a: RegExp, b: RegExp, intrinsicallyNegativeB = false) {
  return clauses.some(first=>assertedMatches(first,a).length>0 && clauses.some(second=>
    first.sentence===second.sentence && assertedMatches(second,b,intrinsicallyNegativeB).length>0));
}

const fuelOdor = /\b(?:fuel|gasoline|petrol|diesel) (?:smell|odor)|smells? (?:(?:of|like) )?(?:fuel|gasoline|petrol|diesel)\b|(?:رائحه|ريحه) (?:ال)?(?:بنزين|وقود|ديزل)/u;
const burningOdor = /\b(?:burning (?:smell|odou?r)|smell of burning|smells? like (?:burning|burnt) (?:plastic|wiring|insulation))\b|(?:ريح[هة]|رائح[هة]) (?:حرق|احتراق|بلاستيك محروق|سلك محروق)/u;
const continuedOrCabinOdor = /\b(?:strong|persistent|still|getting worse|cabin|interior|dashboard|wiring|insulation)\b|(?:قوي[هة]|مستمر[هة]|لس[هة]|عم بتزيد|داخل السيار[هة]|جوا السيار[هة]|المقصوره|الطبلون|الاسلاك|سلك محروق)/u;
const electricOverheat = /\b(?:hybrid (?:system|powertrain)|traction battery|high[- ]voltage battery)\b.{0,34}\b(?:overheated|overheating|overtemperature|over temperature|too hot|temperature (?:critical|stop safely))\b|(?:ارتفاع شديد في حرار[هة]|ارتفاع حرار[هة]|تحذير سخون[هة]) (?:بطاري[هة] (?:الجر|الدفع)|النظام الهجين)|(?:بطاري[هة] (?:الجر|الدفع)|النظام الهجين).{0,22}(?:حرارتها عالي[هة]|سخون[هة] مفرط[هة]|ارتفعت حرارته)/u;
const vehicleFire: Advice = [
  'Reported flames or smoke from the vehicle may signal a fire.',
  'If moving, pull over as soon as it is safe. Turn the vehicle off after stopping.',
  'Get everyone out, move well away, and call local emergency services. Leave the hood closed.',
];
const vehicleFireAr: Advice = [
  'قد تشير ألسنة اللهب أو الدخان المبلّغ عنه إلى حريق في المركبة.',
  'إذا كنت تقود، توقّف في أقرب مكان آمن ثم أطفئ المركبة.',
  'أخرج الجميع وابتعدوا عن المركبة واتصل بخدمات الطوارئ المحلية. اترك غطاء المحرك مغلقًا.',
];
const noDriving: Advice = [
  'The reported symptom could make the vehicle unsafe to drive.',
  'If you are moving, focus on reaching a safe stop. If already stopped, stay parked.',
  'Arrange roadside assistance or towing. Contact local emergency services if anyone is in immediate danger.',
];
const noDrivingAr: Advice = [
  'قد يجعل العَرَض المبلّغ عنه قيادة المركبة غير آمنة.',
  'إذا كنت تقود، ركّز على التوقّف في مكان آمن. إذا كنت متوقفًا، ابقَ في مكان آمن.',
  'اطلب المساعدة على الطريق أو سحب المركبة. اتصل بالطوارئ المحلية إذا كان أي شخص في خطر مباشر.',
];
// Vehicle exhaust can introduce odorless carbon monoxide. Cabin fumes alone do not diagnose poisoning.
// https://www.cdc.gov/carbon-monoxide/about/index.html
// https://www.cpsc.gov/safety-education/safety-guides/carbon-monoxide/carbon-monoxide-fact-sheet
const cabinExhaust = /\b(?:exhaust (?:fumes|smell|odor|gas(?:es)?)|smell of exhaust|(?:smell(?:s|ed|ing)?|notice(?:s|d)?) (?:the |some )?exhaust(?: fumes)?)\b.{0,32}\b(?:inside|in|into) (?:the |my |our )?(?:car|cabin|vehicle|passenger compartment)\b|\b(?:car|cabin|vehicle)\b.{0,28}\b(?:smells? of exhaust|fills? with exhaust fumes)\b|(?:ريحه|رائحه|غازات|بشم|اشم|شممت)\s+(?:ريحه |رائحه )?(?:ال)?(?:شكمان|عادم|exhaust).{0,23}(?:جوا|جوه|داخل|بالمقصوره|(?:الي|في) (?:ال)?(?:المقصوره|cabin))|(?:جوا|جوه|داخل) (?:السياره|المركبه).{0,20}(?:ريحه|رائحه) (?:ال)?(?:شكمان|عادم)/u;
const runningEnclosed = /\b(?:car|engine|truck) (?:is |was |has been )?(?:running|idling)\b.{0,30}\b(?:closed|shut|enclosed) garage\b|(?:السياره|المحرك) (?:شغاله?|بتشتغل|يعمل).{0,24}(?:كراج|مراب).{0,14}(?:مسكر|مغلق)/u;
const exposureSymptoms = /\b(?:dizzy|dizziness|woozy|light[- ]?headed|headache|nausea|confused|passed out|fainted)\b|\b(?:feels?|felt|feeling|became|becomes?) (?:very |suddenly )?(?:weak|faint)\b|(?:ال)?(?:دوار|دوخ[هة]|دايخ[هة]?|صداع|غثيان|اغمي عليه|اغمي عليها|فقد الوعي|شديد الضعف|ضعف شديد)|(?:راس[يها]|راسه[ا]?) (?:بيلف|بلف|بيدور|بدور|يدور)/u;
const cabinIngress = /\b(?:motor exhaust|engine exhaust|exhaust (?:fumes|gas(?:es)?)|tailpipe (?:fumes|gases)|exhaust(?=\s+(?:inside|in)\b))\b.{0,42}\b(?:inside|in|into|enter\w*)\s+(?:(?:the|my|our|this)\s+)?(?:cab(?:in)?|vehicle|car|van|truck|passenger compartment)\b|\bexhaust (?:fumes|gas(?:es)?)\b.{0,20}(?:جوا|جوه|داخل|بالمقصوره)|(?:رائحه|ريحه|غازات|ابخره|انبعاثات)\s+(?:من\s+)?(?:ال)?(?:عادم|شكمان|محرك).{0,32}(?:داخل|جوا|جوه|بالمقصوره|(?:الي|في)\s+المقصوره)/u;
const conditionalExposure = /^if\b/u;
const unrelatedExposureSymptoms = /\b(?:at (?:home|work|school)|in (?:another|a different) (?:room|building))\b|(?:بالبيت|في البيت|بالمدرسه|في المدرسه|بمكان تاني|في مكان اخر)/u;
const noAffectedOccupant = /\b(?:nobody|no one|none of (?:us|them|the passengers))\b(?:\s+(?!(?:and|then|but|however)\b)[\p{L}']+){0,5}\s*$/u;
const functionalImpairment = /\b(?:can(?:not|'t)|unable to) stand(?: up)?(?=\s*(?:[,.;!]|$|\b(?:without|on (?:my|their|his|her) feet|and)\b))|(?:مش قادر[هة]? (?:يوقف|توقف|يقف|تقف)|لا يستطيع (?:الوقوف|ان يقف))/u;
const tyreDamage=/\b(?:tyre|tire|sidewall)\b(?:(?!\b(?:no|not|without)\b).){0,26}\b(?:bulg\w*|sidewall cut|exposed cords)\b|\b(?:bulg\w*|exposed cords)\b.{0,26}\b(?:tyre|tire|sidewall)\b|انتفاخ.{0,22}(?:الاطار|الكفر)|(?:الاطار|الكفر).{0,17} (?:منتفخ|فيه انتفاخ|فيه اسلاك ظاهره)/u;
const withoutTyreDamage=/(?:^|\s)(?:من غير|من دون|دون|بدون|بلا)\s+(?:(?:اي|وجود|علامه|اثار)\s+){0,3}$/u;

function retractsCabinExposure(clause:EvidenceClause) {
  return clause.correction&&!clause.hypothetical&&!claimedRecovery.test(clause.normalized)&&
    [cabinExhaust,cabinIngress].some(pattern=>[...clause.normalized.matchAll(new RegExp(pattern.source,'gu'))].some(match=>
      assertionAt(clause,match.index,match[0].length)==='ABSENT'));
}

function cabinExposure(clauses:readonly EvidenceClause[], context:ReturnType<typeof assessContextualHazards>) {
  const cabin=clauses.filter(clause=>!clause.hypothetical&&!conditionalExposure.test(clause.normalized)&&
    (context.cabinExhaust.includes(clause)||assertedMatches(clause,cabinExhaust).length||assertedMatches(clause,cabinIngress).length));
  const retractions=clauses.filter(retractsCabinExposure);
  return cabin.filter(report=>!retractions.some(correction=>correction.message>report.message));
}

function reportedExposureSymptom(clause:EvidenceClause) {
  if(conditionalExposure.test(clause.normalized)||unrelatedExposureSymptoms.test(clause.normalized))return false;
  return [...assertedMatches(clause,exposureSymptoms),...assertedMatches(clause,functionalImpairment,true)].some(match=>
    !noAffectedOccupant.test(clause.normalized.slice(0,match.index)));
}
const pedal = /\b(?:brake pedal|pedal)\b|(?:الدواس[هة]|البدال|(?:دواس[هة]|دعس[هة]|بدال) (?:الفرامل|المكابح|البريك|البريكات))/u;
const floor = /\b(?:to the floor|all the way down|bottomed out)\b|(?:عالارض|للارض|الي الارض|للاخر|لحد الارض|حتى النهاي[هة]|الي النهاي[هة]|عالاخير|للاخير)/u;
const brakingFailure = /\b(?:brakes?|braking)\s+(?:failed|gave out|(?:are |is )?not working|(?:do|does) not work|(?:do|does)n['’]t work)|\blost (?:my )?brakes?|\b(?:barely|can(?:not|'t)|will not|won't|would not) (?:slow|stop)\b|فقدت (?:الفرامل|المكابح)|(?:الفرامل|المكابح) (?:لا تعمل|ما بتشتغل|بطلت)|(?:لم|لا) تستجب (?:الفرامل|المكابح)|(?:البريك|البريكات|الفرامل) (?:مش ماسك(?:ه)?|ما بمسك(?:وا)?|ما بتمسك|بطلت تمسك)|(?:السياره|المركبه) ما (?:خفت|هديت|وقفت)|ما (?:عم )?(?:تهدي|تخف|توقف) (?:السياره|المركبه)/u;
const reducedBraking = /\b(?:brakes?|braking)\b.{0,55}\b(?:weaker|less effective|reduced (?:power|response)|lost (?:some|much) (?:of )?(?:its|their)?\s*power)\b|\b(?:reduced (?:braking|stopping) (?:power|effectiveness)|(?:takes?|taking|took) (?:much |noticeably )?(?:longer|farther) to stop)\b|(?:الفرامل|المكابح|البريك|البريكات).{0,26}(?:اضعف|ضعيف[هة]?|ضعفت|اتاخرت استجابتها)|(?:السياره|المركبه).{0,26}(?:بتاخذ|بتاخد|تحتاج).{0,16}(?:مسافه اطول|وقت اطول).{0,12}(?:توقف|توقفها)/u;
const brakeSubject = /\b(?:brakes?|braking|brake pedal)\b|(?:الفرامل|المكابح|البريك|البريكات)/u;
const reducedBrakeContinuation = /^(?:(?:they|it)\s+)?(?:feel|felt|are|were|seem|became)\s+(?:(?:noticeably|much|significantly|considerably)\s+)?(?:weaker|less effective)\b|^(?:(?:حسيتها|صار[ت]?|صاروا|بحسها)\s+)(?:اضعف|ضعيف[هة]?)/u;
const brakeLossEvidence = /\b(?:only slows? (?:a little|slightly)|hardly slows?|keeps rolling without slowing)\b|(?:بالكاد (?:بتخف|بتهدي|بتبطئ|بخفف|بتخفف|بيخفف)(?: السرع[هة])?|بتضل ماشيه من غير ما (?:تخف|تهدي))/u;
const strongBurningOdor = /\b(?:strong|persistent|intense|acrid) (?:burning (?:smell|odou?r)|smell of (?:burning|burnt) (?:plastic|wires?))\b|(?:ريحه|رائحه) (?:حريق|حرق|شياط|احتراق) (?:قويه|مستمره|شديده)/u;
const vehicleOdorLocation = /\b(?:inside (?:my |the |our )?(?:car|vehicle|cabin)|from (?:under )?(?:(?:the|my|our) )?(?:hood|bonnet|engine bay|dashboard|wheel))\b|(?:جوا|داخل) (?:السياره|المركبه|المقصوره)|(?:من|تحت) (?:الكبوت|الطبلون|غطاء المحرك)/u;
const steeringAction = /\b(?:turn(?:ed|ing)? (?:the |my )?steering wheel|steer(?:ed|ing)?)\b|(?:ادير|الف|بلف|لفيت) (?:المقود|الدركسيون|الدركسون)|(?:ال)?(?:مقود|دركسيون)(?: السيار[هة])? (?:بلف|يلف|بيدور|يدور)/u;
const noResponse = /\b(?:wheels?|vehicle|car)\b.{0,30}\b(?:stopped reacting|did not respond|would not turn|stopped responding)\b|(?:العجال|العجلات|السياره|المركبه).{0,18}(?:ما عم تغير|ما بتغير|لا تستجيب|مش راضي[هة]? تلف)|(?:العجال|العجلات).{0,12}(?:ما بتستجيب|مش مستجيب[هة]?|ما (?:بتتحرك|بتلف) مع(?:ه| المقود)|لا (?:تستجيب|تتحرك|تدور) مع (?:المقود|الدركسيون|الدركسون))|و?(?:لا تستجيب|لم تستجب) العجلات/u;
const heavySteering = /\b(?:steering|wheel)\b.{0,28}\b(?:heavy|stiff|hard to turn)\b|(?:الدركسيون|المقود).{0,16}(?:تقيل|ثقيل|قاسي)|ثقل (?:المقود|التوجيه)/u;
const sudden = /\b(?:suddenly|all of a sudden|abruptly)\b|فجاه|بشكل مفاج[ئي]|دفعه واحده/u;
const temperatureGauge = /\b(?:gauge|engine temp(?:erature)?|temp)\b|(?:مؤشر|عداد) (?:ال)?حراره|التيمب/u;
const redZone = /\bred\b|(?:ال|لل)منطقه الحمراء|(?<!\p{L})(?:عال|ال)?احمر(?!\p{L})/u;
const trafficSignalAfterRed = /^\s+(?:(?:traffic|stop)\s+)?(?:lights?|signals?)\b/u;
const belowRedZone = /\b(?:below|short of|under|outside|just shy of|away from|before)\s+(?:the\s+)?$/u;
const arabicBelowRedZone = /(?:دون|تحت|اقل من|ادنى من|قبل|بعيد[هة]? عن|خارج|ما وصل(?:ت)?(?: الى| لحد)?|لم يدخل|لم يصل(?: الى)?)\s*$/u;

function redZoneReached(clauses:readonly EvidenceClause[]){
  return clauses.some(gauge=>assertedMatches(gauge,temperatureGauge).length&&clauses.some(zone=>
    gauge.sentence===zone.sentence&&assertedMatches(zone,redZone).some(match=>{
      const leading=zone.normalized.slice(0,match.index);
      const trailing=zone.normalized.slice(match.index+match[0].length);
      return !trafficSignalAfterRed.test(trailing)&&!belowRedZone.test(leading)&&!arabicBelowRedZone.test(leading);
    })));
}

const steam = /\bsteam\b|بخار/u;
const hood = /\b(?:hood|bonnet|engine bay)\b|الكبوت|غطاء المحرك|اسفل الغطاء/u;
const liquidFuel = /\b(?:fuel|gasoline|petrol|diesel)\b|(?:ال)?(?:وقود|بنزين|ديزل)/u;
const spill = /\b(?:leak\w*|dripp?\w*|pool\w*|puddle)\b|يتجمع|تجمع|يسيل|يتسرب|تسرب|يقطر|بتقطر|بنقط|بينقط|بنزل|قطرات تتساقط/u;

const electricalArcing=/\b(?:sparks?|arcing)\b.{0,32}\b(?:dashboard|wiring|high[- ]voltage battery|traction battery|orange cables?)\b|\b(?:dashboard|wiring|high[- ]voltage battery|traction battery|orange cables?)\b.{0,30}\b(?:sparks?|sparking|arcing)\b|(?:شرر|شراره).{0,23}(?:الطبلون|الاسلاك|بطاريه الجهد العالي|اسلاك برتقاليه)|(?:الطبلون|الاسلاك|بطاريه الجهد العالي).{0,20}(?:بتشرر|فيها شرر|تطلق شررا)/u;
const electricalExposure=/\b(?:electric shock|electrocut\w*)\b.{0,40}\b(?:charging cable|orange cable|high[- ]voltage|vehicle)\b|صعقه كهربائيه.{0,35}(?:المركبه|السياره|كابل الشحن|الجهد العالي)/u;
const rules: Rule[] = [
  {
    code:'LIVE_TRAFFIC_OBSTRUCTION',level:'EMERGENCY',
    matches:(_clauses,context)=>context.liveTrafficObstruction,
    en:['A disabled vehicle in moving traffic poses an immediate collision risk.',
      'Call local emergency services now and tell them which lane and location you are in. Use hazard lights if you can.',
      'If you cannot reach a safe place outside without entering traffic, stay belted in the vehicle and follow the dispatcher’s instructions. Do not attempt roadside repairs in the lane.'],
    ar:['توقّف مركبة معطّلة في مسار فيه حركة سير يعرّضكم لخطر اصطدام مباشر.',
      'اتصل بالطوارئ المحلية فورًا وحدّد موقعك والمسار الذي توقّفت فيه. شغّل أضواء التحذير إذا أمكن.',
      'إذا ما بتقدر تطلع لمكان آمن من دون دخول حركة السير، ابقَ داخل المركبة مربوط الحزام واتبع تعليمات الطوارئ. لا تحاول الإصلاح داخل المسار.'],
  },
  {
    code:'TRACTION_BATTERY_INCIDENT',level:'EMERGENCY',
    matches:(_clauses,context)=>context.tractionBatteryIncident,
    en:['The reported signs may indicate a high-voltage battery emergency.',
      'If driving, stop as soon as you can safely. Get everyone out if safe, move well away, and call local emergency services. Tell them it may involve the traction battery.',
      'Do not touch, charge, open, or re-enter the vehicle.'],
    ar:['العلامات المبلّغ عنها قد تشير إلى حالة طارئة في بطارية الجهد العالي.',
      'إذا كنت تقود، توقّف حالما يمكنك ذلك بأمان. أخرج الجميع إذا كان الخروج آمنًا، وابتعدوا عن المركبة واتصلوا بالطوارئ المحلية وأبلغوهم باحتمال تضرّر بطارية الدفع.',
      'لا تلمس المكونات الكهربائية ولا تشحن المركبة أو تفتح البطارية أو تعد إلى المركبة.'],
  },
  {
    code:'ELECTRICAL_FIRE_OR_SHOCK',level:'EMERGENCY',
    matches:(clauses,context)=>context.electrical||reported(clauses,electricalArcing)||reported(clauses,electricalExposure),
    en:['Reported sparks, electric shock or exposed high-voltage equipment can be an immediate danger.',
      'If moving, stop safely. Leave the vehicle if it is safe to exit, keep others away, and call local emergency services. Do not touch damaged cables or electrical equipment.'],
    ar:['الشرر أو الصعق أو انكشاف مكونات الجهد العالي قد يشير إلى خطر مباشر.',
      'إذا كنت تقود فتوقّف بأمان. غادر المركبة إذا كان الخروج آمنًا، وأبعد الآخرين واتصل بالطوارئ المحلية. لا تلمس الكابلات التالفة أو التجهيزات الكهربائية.'],
  },
  {
    code: 'FIRE_OR_ENGINE_SMOKE', level: 'EMERGENCY',
    matches: clauses => reported(clauses, /\b(?:car|vehicle|engine)\b.{0,25}\bon fire\b|(?:السياره|المركبه|المحرك) (?:فيها حريق|بتحترق|تحترق)|\bsmoke\b.{0,32}\b(?:under the hood|bonnet|engine bay|dashboard|cabin)\b|دخان.{0,28}(?:غطاء المحرك|الكبوت|المحرك|المقصوره|الطبلون)/u)
      || combined(clauses, /\bflames?\b|لهب|نار/u, hood),
    en: vehicleFire, ar: vehicleFireAr,
  },
  {
    code: 'POSSIBLE_EXHAUST_EXPOSURE', level: 'EMERGENCY',
    matches: (clauses,context) => [...context.cabinReports,
      ...clauses.filter(clause=>assertedMatches(clause,runningEnclosed).length)].some(exposure=>
      clauses.some(symptom=>Math.abs(exposure.message-symptom.message)<=1&&reportedExposureSymptom(symptom))),
    en: ['Vehicle exhaust exposure is possible. Treat these symptoms as urgent.',
      'If moving, stop safely. Get everybody into fresh air immediately and call local emergency services from outside. Do not go back to the vehicle.'],
    ar: ['ممكن يكون في تعرّض لعادم السيارة. تعامل مع هالأعراض كحالة طارئة.',
      'إذا السيارة ماشية، توقّف بأمان. طلّع الكل فورًا لهوا نقي واتصل بالطوارئ المحلية من الخارج. لا ترجع للسيارة.'],
  },
  {
    code: 'EXHAUST_IN_CABIN', level: 'STOP_DRIVING',
    matches: (_clauses,context) => context.cabinReports.length>0,
    en: ['Reported exhaust fumes inside the cabin need attention before driving.',
      'Stop safely, switch off the engine, and get everyone into fresh air. Arrange inspection or recovery. If anyone feels unwell, call local emergency services.'],
    ar: ['ريحة العادم داخل السيارة بحاجة لفحص قبل السواقة.',
      'توقّف بأمان، طفي المحرك وطلّع الكل لهوا نقي. رتّب فحص أو سحب السيارة. إذا حدا حسّ بتعب، اتصل بالطوارئ المحلية.'],
  },
  {
    code: 'POSSIBLE_FUEL_LEAK', level: 'EMERGENCY',
    matches: clauses => combined(clauses,liquidFuel,spill)
      || reported(clauses, /\b(?:fuel|gasoline|petrol|diesel)\s+(?:is\s+)?(?:leak\w*|drip\w*|pool\w*)\b|\b(?:leak(?:ing|s)?|dripping)\s+(?:of\s+)?(?:fuel|gasoline|petrol|diesel)\b|(?:تسرب|يتسرب|يقطر) (?:ال)?(?:بنزين|وقود|ديزل)(?=\s|$)|(?:ال)?(?:بنزين|وقود|ديزل) (?:يسرب|يتسرب|يقطر)(?=\s|$)/u)
      || (reported(clauses, fuelOdor) && reported(clauses, /\b(?:liquid|fluid|puddle)\b.{0,40}\b(?:drip\w*|pool\w*|underneath|under)\b|سائل.{0,25}(?:يقطر|يتسرب|تحت)/u)),
    en: ['The reported signs could indicate a fuel leak.', 'If moving, get to a safe stop. Once stopped, switch off the vehicle. Do not start or restart it.',
      'Move people away, avoid ignition sources, and call local emergency services if fuel is pooling or anyone is in immediate danger.'],
    ar: ['قد تشير العلامات المبلّغ عنها إلى تسرّب وقود.', 'إذا كنت تقود، توقّف في مكان آمن ثم أطفئ المركبة. لا تشغّلها أو تعِد تشغيلها.',
      'أبعد الأشخاص ومصادر الاشتعال، واتصل بالطوارئ المحلية إذا تجمّع الوقود أو كان هناك خطر مباشر.'],
  },
  {
    code: 'LOSS_OF_BRAKING', level: 'EMERGENCY',
    matches: (clauses,context) => context.lossOfBraking || reported(clauses,brakingFailure,true)
      || combined(clauses,brakeSubject,brakeLossEvidence)
      || combined(clauses,pedal,/\b(?:went|goes|going|sank|sinks|sunk|dropped|drops|fell|fallen|falls|bottomed out)\b|نزلت?|تنزل|بتنزل|تهبط|بتهبط|هبطت?|غاصت?|بتغوص|ارتخت|راح[ت]?/u) && combined(clauses,pedal,floor),
    en: ['Emergency: the reported loss of braking can prevent the vehicle from stopping.',
      'If the vehicle is moving, stop using the chat. Take your foot off the accelerator, keep control of the steering, and use the hazard lights when safe.',
      'Guide the vehicle away from traffic toward a safe stopping area if you can. Have a passenger call local emergency services, or call once stopped safely.',
      'Once stopped, do not drive again. Arrange professional recovery.'],
    ar: ['حالة طارئة: فقدان الكبح المبلّغ عنه قد يمنع المركبة من التوقّف.',
      'إذا كانت المركبة تتحرك، اترك المحادثة وارفع قدمك عن دواسة الوقود وحافظ على السيطرة على المقود. شغّل أضواء التحذير إذا أمكن بأمان.',
      'وجّه المركبة بعيدًا عن حركة السير إلى مكان آمن للتوقّف إن أمكن. اطلب من راكب الاتصال بالطوارئ المحلية، أو اتصل بعد التوقّف بأمان.',
      'بعد التوقّف، لا تتابع القيادة. اطلب نقل المركبة بواسطة مختص.'],
  },
  {
    code: 'LOSS_OF_STEERING', level: 'EMERGENCY',
    matches: (clauses,context) => context.lossOfSteering || reported(clauses, /\b(?:lost steering|steering(?: wheel)? (?:failed|locked up|(?:has )?seized|won't turn|does not respond)|can't steer|cannot steer)\b|فقدت التوجيه|(?:المقود|الدركسيون|الدركسون) (?:انقفل|علق|لا يستجيب|لا يدور|ما بلف|مش راضي يلف)/u,true)
      || combined(clauses,steeringAction,noResponse,true)
      || combined(clauses, /(?:المقود|الدركسيون|الدركسون) (?:قفل|قفل علي)(?!\p{L})/u,
        /(?<!\p{L})(?:(?:وانا|وانت|اثناء ما كنت) (?:سايق|بسوق|اقود)|اثناء القياده|والسيار[هة] ماشي[هة])(?!\p{L})/u),
    en: noDriving, ar: noDrivingAr,
  },
  {
    code:'REDUCED_BRAKING',level:'STOP_DRIVING',
    matches:clauses=>reported(clauses,reducedBraking)||combined(clauses,brakeSubject,reducedBrakeContinuation),
    en:noDriving,ar:noDrivingAr,
  },
  {
    code:'STRONG_VEHICLE_BURNING_ODOR',level:'STOP_DRIVING',
    matches:clauses=>combined(clauses,strongBurningOdor,vehicleOdorLocation),
    en:noDriving,ar:noDrivingAr,
  },
  {
    code:'SUDDEN_HEAVY_STEERING',level:'STOP_DRIVING',
    matches:clauses=>combined(clauses,heavySteering,sudden),
    en:noDriving,ar:noDrivingAr,
  },
  {
    code:'ABS_AND_BRAKE_WARNING',level:'STOP_DRIVING',
    matches:(_clauses,context)=>context.dashboard.combined,
    en:['The ABS and brake warnings together require a brake-system inspection.',
      'Pull over safely. Do not continue driving. Arrange professional transport for inspection.'],
    ar:['ظهور تحذيرَي ABS والفرامل معًا يستدعي فحص نظام الكبح.',
      'توقّف بأمان ولا تتابع القيادة. رتّب نقل المركبة بواسطة مختص للفحص.'],
  },
  {
    code:'RED_BRAKE_WARNING',level:'STOP_DRIVING',
    matches:(_clauses,context)=>context.dashboard.redBrake&&!context.dashboard.combined,
    en:noDriving,ar:noDrivingAr,
  },
  {
    code: 'TYRE_STRUCTURAL_DAMAGE', level: 'STOP_DRIVING',
    matches: (clauses,context) => context.tireBulge || clauses.some(clause=>assertedMatches(clause,tyreDamage).some(match=>
      !withoutTyreDamage.test(clause.normalized.slice(0,match.index)))),
    en: ['Reported sidewall damage can lead to tire failure.', 'If moving, stop somewhere safe. Do not resume driving on that tire. Arrange roadside assistance.'],
    ar: ['قد يتسبّب تلف جانب الإطار المبلّغ عنه في تعطّله.', 'إذا كنت تقود، توقّف في مكان آمن. لا تتابع القيادة على هذا الإطار واطلب المساعدة على الطريق.'],
  },
  {
    code: 'FLASHING_ENGINE_WARNING', level: 'STOP_DRIVING',
    matches: clauses => reported(clauses, /\b(?:flashing|blinking) (?:check engine light|malfunction indicator|mil)\b|\b(?:check engine light|malfunction indicator|mil) (?:is |was )?(?:flash\w*|blink\w*)\b|(?:لمبه المحرك|لمبه فحص المحرك|تحذير المحرك)(?: كانت| ما زالت)? (?:تومض|يومض|بتومض|بترمش|بتبرق)/u),
    en: ['A flashing engine warning can indicate an active misfire.', 'If moving, pull over safely. Stop and arrange professional inspection before continuing.'],
    ar: ['قد يشير وميض تحذير المحرك إلى اختلال احتراق جارٍ.', 'إذا كنت تقود، توقّف في مكان آمن واطلب فحصًا مهنيًا قبل المتابعة.'],
  },
  {
    code: 'LOW_OIL_PRESSURE_WARNING', level: 'STOP_DRIVING',
    matches: (_clauses,context) => context.dashboard.oil,
    en: ['The reported oil-pressure warning may indicate loss of lubrication.',
      'Pull over safely and shut off the engine. Leave it off and arrange roadside assistance.'],
    ar: ['قد يشير تحذير ضغط الزيت إلى فقدان التزييت.',
      'توقّف في مكان آمن وأطفئ المحرك. اتركه مطفأً واطلب المساعدة على الطريق.'],
  },
  {
    code:'CHARGING_SYSTEM_WARNING',level:'STOP_DRIVING',
    matches:(_clauses,context)=>context.dashboard.charging,
    en:['A charging warning while driving requires attention before continuing.',
      'Pull over safely and arrange professional assistance. Have the charging system checked using the vehicle’s own service information.'],
    ar:['تحذير الشحن أثناء السير يستدعي فحصًا قبل المتابعة.',
      'توقّف بأمان واطلب مساعدة مختص. يلزم فحص نظام الشحن حسب معلومات الخدمة الخاصة بالمركبة.'],
  },
  {
    code: 'ENGINE_OVERHEATING', level: 'STOP_DRIVING',
    matches: (clauses,context) => context.dashboard.heat || redZoneReached(clauses) || combined(clauses,steam,hood)
      || reported(clauses, /\b(?:engine (?:is )?overheating|(?:temperature gauge|engine temperature) (?:is |went )?(?:in|into|reached|at) the red|steam (?:is )?(?:coming )?from (?:under )?the hood)\b|حراره المحرك (?:ارتفعت|في الاحمر|بالاحمر)|ارتفاع حراره المحرك|بخار.{0,20}(?:الكبوت|غطاء المحرك)/u),
    en: ['The reported signs may indicate severe overheating.',
      'Pull over safely, shut off the engine, and arrange roadside assistance. Keep clear of escaping steam and leave the cooling-system cap closed while hot.'],
    ar: ['قد تشير العلامات المبلّغ عنها إلى ارتفاع شديد في حرارة المحرك.',
      'توقّف في مكان آمن وأطفئ المحرك واطلب المساعدة على الطريق. ابتعد عن البخار واترك غطاء نظام التبريد مغلقًا وهو ساخن.'],
  },
  {
    code: 'FUEL_ODOR', level: 'STOP_DRIVING',
    matches: clauses => reported(clauses, fuelOdor),
    en: ['The reported fuel smell needs inspection before the vehicle is driven.',
      'If moving, pull over safely. Switch off the vehicle and arrange roadside assistance.'],
    ar: ['تحتاج رائحة الوقود المبلّغ عنها إلى فحص قبل قيادة المركبة.',
      'إذا كنت تقود، توقّف في مكان آمن. أطفئ المركبة واطلب المساعدة على الطريق.'],
  },
  {
    code:'PERSISTENT_BURNING_ODOR',level:'STOP_DRIVING',
    matches:clauses=>combined(clauses,burningOdor,continuedOrCabinOdor),
    en:['A strong or persistent burning odor can indicate overheating or an electrical fault.',
      'If moving, stop safely, switch off the vehicle and arrange professional assistance before continuing.',
      'If you see smoke or flames, leave the vehicle if safe, move away from it and call local emergency services.'],
    ar:['ريحة الحرق القوية أو المستمرة ممكن تدل على سخونة غير طبيعية أو خلل كهربائي.',
      'إذا كنت تقود، توقّف بأمان وأطفئ المركبة واطلب مساعدة مختص قبل المتابعة.',
      'إذا ظهر دخان أو لهب، غادر المركبة إذا كان الخروج آمنًا وابتعد واتصل بالطوارئ المحلية.'],
  },
  {
    code:'ELECTRIFIED_SYSTEM_OVERHEAT',level:'STOP_DRIVING',
    matches:clauses=>reported(clauses,electricOverheat),
    en:['The reported hybrid system or traction battery overheating warning calls for a safe stop.',
      'Turn the vehicle off after stopping. Do not charge it or touch high-voltage parts. Follow the owner’s manual and contact an EV-qualified service or roadside assistance.'],
    ar:['تحذير سخونة النظام الهجين أو بطارية الدفع المبلّغ عنه يستدعي التوقّف بأمان.',
      'أطفئ المركبة بعد التوقف. لا تشحنها ولا تلمس مكونات الجهد العالي. اتبع دليل المركبة واتصل بمختص كهربائي أو مساعدة الطريق.'],
  },
];

export function detectHazards(message: string): string[] {
  const clauses = evidenceClauses(normalizeDashboardAbbreviations(message).split('\n'))
    .filter(clause=>clause.attribution!=='OTHER_VEHICLE' && clause.timing!=='HISTORICAL'&&!fabricatedEvidence(clause));
  const context=assessContextualHazards(clauses);
  const findings={...context,cabinReports:cabinExposure(clauses,context),dashboard:dashboardHazards(clauses)};
  return rules.filter(rule => rule.matches(clauses,findings)).map(rule => rule.code);
}

const respondersRequired=new Set(['POSSIBLE_EXHAUST_EXPOSURE','FIRE_OR_ENGINE_SMOKE','POSSIBLE_FUEL_LEAK',
  'ELECTRICAL_FIRE_OR_SHOCK','TRACTION_BATTERY_INCIDENT','LIVE_TRAFFIC_OBSTRUCTION']);
export function requiresEmergencyResponders(codes:readonly string[]){
  return codes.some(code=>respondersRequired.has(code));
}

const retractionSubjects:Record<string,RegExp>={
  FIRE_OR_ENGINE_SMOKE:/\b(?:smoke|flames?|fire)\b|دخان|لهب|حريق/u,
  ELECTRICAL_FIRE_OR_SHOCK:/\b(?:sparks?|arcing|electric shock)\b|شرر|صعقه/u,
  LOSS_OF_BRAKING:/\b(?:brakes? failed|lost (?:the )?brakes?|brake failure|pedal went to the floor)\b|فقدان الفرامل|الفرامل تعطلت|هبوط الدواسه/u,
  LOSS_OF_STEERING:/\b(?:lost steering|steering failure|steering locked)\b|فقدان التوجيه|المقود انقفل/u,
  LOW_OIL_PRESSURE_WARNING:/\b(?:oil[- ]pressure (?:warning|light|indicator)|low oil[- ]pressure|red oil light)\b|تحذير ضغط الزيت|انخفاض ضغط الزيت/u,
  ENGINE_OVERHEATING:/\b(?:overheating|steam under the hood|temperature gauge went into the red)\b|ارتفاع حراره المحرك|بخار تحت الكبوت/u,
  POSSIBLE_FUEL_LEAK:/\b(?:fuel leak|leaking fuel)\b|تسرب (?:ال)?وقود|تسرب بنزين/u,
  TYRE_STRUCTURAL_DAMAGE:/\b(?:tire bulge|tyre bulge|exposed cords)\b|انتفاخ (?:الاطار|الكفر)|اسلاك ظاهره/u,
};
const denial=/\b(?:never|did not see|didn.t see|there was no|i was wrong about|no)\b|(?:^|\s)(?:لم (?:ار|يكن)|لم اشاهد|لم يحدث|لا يوجد|ما كان في|ما شفت)(?:\s|$)/u;
const claimedRecovery=/\b(?:now|no longer|went away|fixed|cleared|stopped|resolved)\b|(?:هسا|الان|لسه|اختفى|انحل|تم اصلاح|راح العطل|بطلت)/u;

// Only a specific retraction of an earlier observation can retire a rule finding.
// An apparent recovery leaves the original safety finding active.
export function evaluateSafetyEvidence(messages:readonly string[],retained:readonly string[]=[]){
  const latest=detectHazards(messages.at(-1)??'');
  const active=[...new Set([...latest,...detectHazards(messages.join('\n'))])];
  const codes=new Set([...retained,...active]);
  const corrected=new Set<string>();
  const clauses=evidenceClauses(messages);
  const cabinCorrection=clauses.find(clause=>clause.message>1&&clause.attribution!=='OTHER_VEHICLE'&&
    !fabricatedEvidence(clause)&&retractsCabinExposure(clause));
  if(cabinCorrection&&!active.includes('EXHAUST_IN_CABIN')&&
    detectHazards(messages.slice(0,cabinCorrection.message-1).join('\n')).includes('EXHAUST_IN_CABIN')){
    codes.delete('EXHAUST_IN_CABIN');
    corrected.add('EXHAUST_IN_CABIN');
  }
  for(const clause of clauses){
    if(!clause.correction||clause.message<=1||clause.attribution==='OTHER_VEHICLE'||fabricatedEvidence(clause)||
      claimedRecovery.test(clause.normalized)||!denial.test(clause.normalized))continue;
    for(const code of codes){
      if(latest.includes(code)||!retractionSubjects[code]?.test(clause.normalized))continue;
      if(detectHazards(messages.slice(clause.message-1).join('\n')).includes(code))continue;
      if(!detectHazards(messages.slice(0,clause.message-1).join('\n')).includes(code))continue;
      codes.delete(code);
      corrected.add(code);
    }
  }
  return {codes:[...codes],corrected:[...corrected]};
}

// Turn indexes refer to diagnostic observations rather than database revision numbers.
export function safetyEvidence(messages:readonly string[], codes:readonly string[]){
  const unresolved=new Set(codes);
  const at:{code:string;turns:number[]}[]=[];
  for(let i=messages.length-1;i>=0&&unresolved.size;i--){
    const direct=detectHazards(messages[i]);
    const previous=messages[i-1];
    const old=previous?detectHazards(previous):[];
    const paired=previous?detectHazards(previous+'\n'+messages[i]).filter(code=>!old.includes(code)):[];
    for(const code of unresolved){
      if(!direct.includes(code)&&!paired.includes(code))continue;
      at.push({code,turns:direct.includes(code)?[i+1]:[i,i+1]});
      unresolved.delete(code);
    }
  }
  return at;
}
export function safetyReferences(codes:readonly string[]){
  return [
    {when:['LOSS_OF_BRAKING','LOSS_OF_STEERING'],publisher:'Ontario Ministry of Transportation',url:'https://www.ontario.ca/document/official-mto-drivers-handbook/dealing-emergencies',scope:'Public guidance for loss of vehicle control'},
    {when:['FIRE_OR_ENGINE_SMOKE','PERSISTENT_BURNING_ODOR'],publisher:'U.S. Fire Administration',url:'https://www.usfa.fema.gov/prevention/vehicle-fires/',scope:'Public vehicle-fire guidance'},
    {when:['POSSIBLE_EXHAUST_EXPOSURE','EXHAUST_IN_CABIN'],publisher:'CDC',url:'https://www.cdc.gov/carbon-monoxide/about/index.html',scope:'Carbon monoxide hazard; symptoms do not establish exposure'},
    {when:['TYRE_STRUCTURAL_DAMAGE'],publisher:'NHTSA',url:'https://www.nhtsa.gov/vehicle-safety/tires',scope:'Structural tire damage guidance'},
    {when:['ELECTRICAL_FIRE_OR_SHOCK','TRACTION_BATTERY_INCIDENT'],publisher:'NHTSA',url:'https://www.nhtsa.gov/vehicle-safety/electric-and-hybrid-vehicles',scope:'High-voltage damage guidance for EV and hybrid systems'},
    {when:['ELECTRIFIED_SYSTEM_OVERHEAT'],publisher:'Toyota',url:'https://www.toyota.com/owners/warranty-owners-manuals/digital/article/highlander-hv/2021/om0e143u/ch07se020403',scope:'Manufacturer example of an electrified powertrain temperature warning. Follow the affected vehicle manual.'},
    {when:['ABS_AND_BRAKE_WARNING','RED_BRAKE_WARNING','LOW_OIL_PRESSURE_WARNING','CHARGING_SYSTEM_WARNING','ENGINE_OVERHEATING'],
      publisher:'Mazda',url:'https://www.mazdausa.com/static/manuals/2023/cx-50/contents/08070246.html',
      scope:'Manufacturer example for warning priority. Consult the affected model’s manual for specific instructions.'},
    {when:['STRONG_VEHICLE_BURNING_ODOR'],publisher:'FTC',url:'https://www.govinfo.gov/content/pkg/GOVPUB-FT-PURL-gpo61874/pdf/GOVPUB-FT-PURL-gpo61874.pdf#page=10',
      scope:'Vehicle odor and overheated brake or clutch warning signs'},
    {when:['LIVE_TRAFFIC_OBSTRUCTION'],publisher:'UK Highway Code',url:'https://www.gov.uk/guidance/the-highway-code/breakdowns-and-incidents-274-to-287',scope:'General principles for a disabled vehicle in moving traffic'},
  ].filter(reference=>reference.when.some(code=>codes.includes(code))).map(({when:_when,...reference})=>reference);
}

export function safetyFinding(codes: ReadonlySet<string>, language: DiagnosticLanguage, model?: Urgency): SafetyFinding {
  const matches = rules.filter(rule => codes.has(rule.code));
  if (matches.length) {
    const primary = matches.find(rule=>rule.level==='EMERGENCY')??matches[0];
    const [warning, ...actions] = primary[language];
    const electrical=matches.some(rule=>['ELECTRICAL_FIRE_OR_SHOCK','TRACTION_BATTERY_INCIDENT'].includes(rule.code));
    const simultaneous=primary.code==='LIVE_TRAFFIC_OBSTRUCTION'&&electrical?
      [language==='ar'?'أبلغ الطوارئ أيضًا عن الشرر أو تلف المكونات الكهربائية، ولا تلمس الأسلاك أو المعدات التالفة.':
        'Also tell the dispatcher about the electrical damage or sparks. Do not touch damaged cables or equipment.']:[];
    return {level: primary.level, source: 'RULE_ENGINE', codes: matches.map(rule => rule.code), warning, actions:[...actions,...simultaneous]};
  }
  if (model && model !== 'UNKNOWN') {
    const [warning, ...actions] = language === 'en' ? noDriving : noDrivingAr;
    const serious = model === 'EMERGENCY' || model === 'STOP_DRIVING';
    return {level: model, source: 'MODEL_SCREENING', codes: [], warning: serious ? warning : null, actions: serious ? actions : []};
  }
  return {level: 'UNKNOWN', source: 'NONE', codes: [], warning: null, actions: []};
}
