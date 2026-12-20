import {assertionAt, evidenceClauses, fabricatedEvidence, type Assertion, type Attribution, type EvidenceClause, type Timing} from './evidence-language.js';
import {cues, normalizeSignal, type Cue} from './knowledge-cues.js';
import {coverageObservations} from './coverage-observations.js';
import {symptomAliases} from './symptom-aliases.js';
import {normalizeObservation} from './observation-language.js';
import {contextualFrames} from './symptom-frames.js';
import {interpretSymptoms,scopedResolution,vehicleVibration} from './semantic-observations.js';
import {dtcPattern} from './dtc-format.js';

type Source = 'USER_REPORT' | 'REPORTED_DTC' | 'LINKED_ANSWER' | 'SERVICE_HISTORY' | 'DERIVED' | 'MODEL_OBSERVATION';
export type StructuredEvidence = {
  id: Cue | string;
  kind: 'SYMPTOM' | 'DTC';
  system: string;
  assertion: Assertion;
  excerpt: string;
  observation: number;
  attribution: Attribution;
  timing: Timing;
  onset?: string;
  frequency?: string;
  triggeringConditions?: string[];
  relievingConditions?: string[];
  duration?: string;
  severity?: 'mild' | 'severe';
  span?: {start:number;end:number};
  conditions: string[];
  warning?: string;
  correction: boolean;
  source: Source;
  contradicts?: number[];
  question?: string;
};

type Relation = readonly [RegExp, RegExp];
const shake = vehicleVibration;
const braking = /\b(?:(?:when|while|under|during) (?:(?:i|we|you) )?brak(?:e|es|ing)|brake pedal|(?:press|squeeze) (?:the |my )?pedal to brake|(?:hit|press|squeeze|feather|apply|use)(?:es|ing)? (?:the |my )?brakes?|\bpedal\b.{0,25}\bslow(?:s|ing)?\b)\b|(?:(?:عند|اثناء|وقت|مع) (?:استخدام |الضغط على )?(?:دواس[هة] )?(?:ال)?(?:فرمل[هة]|فرامل|مكابح|بريك)|(?:اكبس|بكبس|كبس|ادعس|بدعس|المس|بلمس|اضغط|يضغط) (?:ال|عال)?(?:بريك|فرامل|مكابح)|اضغط على دواس[هة] المكابح|افرمل)/u;
const idle = /\b(?:idle|idling|standstill|stationary|standing still|(?:car|vehicle|traffic) (?:is |has )?(?:stopped|not moving)|stop(?:ped)? at (?:the |a )?(?:traffic )?(?:lights?|signals?)|(?:at|waiting at) (?:the |a )?(?:stoplights?|red lights?|traffic lights?)|(?:waiting|sitting|stuck|queued|queuing) (?:in|at|with)|(?:in|during) (?:slow |heavy |city )?traffic)\b|(?:خمول|سلانسيه|واقف[هة]?|الوقوف|وقوف|عالواقف|عالاشار[هة]|مصف[وفه]*(?: عالاشار[هة])?|بالازم[هة]|(?:في |بال)(?:ال)?(?:زحام|ازدحام)|لما (?:اوقف|اتوقف|توقف)|بس اوقف|(?:بال|عال|عند ال)اشار[هة])/u;
const battery = /\b(?:battery)\b|(?:بطاري[هة])/u;
const dead = /\b(?:flat|dead|drain(?:s|ed)?|discharg\w*)\b|(?:بتفضي|تفضي|فاضي[هة]|تفرغ|تفريغ|بتنام|نايم[هة]|بتخلص)/u;
const crank = /\b(?:crank\w*|starter|turns? over|spin(?:s|ning)? over|engine turns?)\b|(?:السلف|المارش|بادئ الحرك[هة]|يدور المحرك|دوران المحرك|دوران)/u;
const speed = /\b(?:highway|freeway|road speed|speed|mph|miles per hour|kilomet(?:er|re)s per hour|km\/h|km\/s)\b|(?:سرع[هة] ثابت[هة]|(?:علي |عال)سرع[هة]|كم\/س|(?:علي |عال)(?:طريق|شارع) السريع|عالتسعين|عالثمانين)/u;
const steering = /\b(?:steering|eps)\b|(?:الدركسيون|الدركسون|المقود|التوجيه)/u;
const warning = /\b(?:light|warning|indicator)\b|(?:لمب[هة]|تحذير|منور|مضوي)/u;
const air = /\b(?:air(?:flow)?|vents?|fan|blower)\b|(?:هوا[ءه]?|تدفق|نفس|فتحات|المروح[هة])/u;
const cooling = /\b(?:a\/?c|air conditioning)\b|(?:المكيف|التكييف|مكيف)/u;
const engineHeat = /\b(?:temperature|temp|gauge|thermometer|needle|engine|motor|coolant|car|vehicle)\b|حرار[هة]|العداد|محرك|الماتور|الموتور|(?:ال)?سيار(?:[هة]|تي|تنا|تك)|مركب(?:[هة]|تي|تنا|تك)/u;
const heatIncreases = /\b(?:creeps? (?:higher|up)|edg(?:es|ing) up(?:ward)?|climb\w*|ris(?:e|es|ing)|increas\w*|go(?:es|ing)? up|gets? (?:hotter|warmer)|runs? hot|overheat\w*|red)\b|بتطلع|بطلع|ترتفع|ترتفع درجه|ترتفع حرار[هة]|بتزيد|تزيد|تزداد|يزداد|بعلي|بعلى|يطلع|يصعد|بتحم[ايي]|بتسخن|يسخن|تسخن|المنطقه الحمراء/u;
const temperatureReading = /\b(?:engine(?:'s)? temp(?:erature)?|(?:temperature|coolant) (?:gauge|reading)|(?:temperature|temp|gauge|thermometer))\b|\bneedle\b(?=.{0,65}\b(?:traffic|hot|cold|coolant|red|temperature)\b)|حرار[هة] (?:المحرك|الماتور|الموتور|السيار[هة]|سائل التبريد)|عداد الحرار[هة]|مؤشر الحرار[هة]/u;
const thermalPredicate = /\b(?:gets? (?:hotter|warmer)|runs? hot|overheat\w*)\b|بتحم[ايي]|بتسخن|يسخن|تسخن/u;
const relief = /\b(?:return\w* to normal|(?:go(?:es|ing)?|went|come[sd]?|came) back to (?:normal|its usual)|(?:drops?|falls?|settles?|goes down|cools?) (?:back|off|down|again)|cools? (?:as|when|on|while)|(?:drops?|falls?|settles?) (?:as|when|once|on|while|at)|(?:fades?|disappears?|stops?|clears?|improves?) (?:as|when|once|on|while|at|after)|no longer|smooth (?:at|with|once)|until)\b|(?:بترجع|ترجع|يعود|تعود|برجع|يرجع).{0,25}(?:طبيع|عادي|المعتاد|مكان|مطرح)|(?:بتنزل|بنزل|تنزل|يهبط|بتبرد|تبرد|تختفي|بتختفي|بتهدا|بروق|بتروح|تزول|بتخف)/u;
const coldVentAir=/\b(?:the )?air\s+(?:is|feels?|gets?|comes? out)\s+(?:quite |still )?(?:cold|cool)\b|(?:ال)?هوا[ءه]?\s+(?:(?:طالع|بيطلع)\s+)?(?:بارد|ساقع)/u;
const inactiveChargingWarning=/\b(?:charging(?: system)?|battery) (?:lights?|lamps?|indicators?)\s+(?:(?:stays?|remains?|is|was)\s+off|never (?:lights? up|comes? on)|doesn.t (?:light up|come on))\b|(?:لمب[هة]|اشار[هة]|تحذير) (?:الشحن|البطاري[هة])\s+(?:ما بتضوي|ما بتنور|ما ضوت|لم تضئ|غير مضاء[هة])/u;
const parking = /\b(?:overnight|over the weekend|while parked|after parking|after sitting|after (?:the (?:car|vehicle)|it) (?:sits|sat|was (?:left sitting|parked))|had been parked)\b|(?:طول الليل|طوال الليل|طول ليله|بعد ما (?:بات[ت]?|تبيت)|بعد مبيت|اثناء الوقوف|بعد الوقوف|(?:صفها|ركنها|تركها).{0,15}(?:ساعات|يومين|الليل)|بعد.{0,15}(?:وقوف|ركن).{0,15}(?:ساعات|طول الليل))/u;
const conditionRules: Record<string,RegExp> = {
  braking, idle,
  driveGear:/\b(?:in|into|on|select(?:ed)?)\s+(?:drive|d)\b|(?:عل[ىي]|عال|في وضع|مع)\s*d\b/u,
  neutralGear:/\b(?:in|into|on|select(?:ed)?)\s+(?:neutral|n)\b|(?:عل[ىي]|عال|في وضع|مع)\s*(?:n\b|الحياد|النيوترال)/u,
  speed:/\b(?:moving|rolling|starts? (?:to move|moving)|drive on|driv(?:e|ing) (?:again|on|away)|pick up speed|traffic moves|open road\w*|road clears|cruising|motorway)\b|(?:تمشي|امشي|يمشي|بمشي|مشيت|السير|استئناف الحرك[هة]|بعد ما اتحرك|فك الشارع)|\b(?:highway|freeway|road speed|speed|mph|km\/h|km\/s)\b/u,
  parked:parking, acceleration:/\b(?:accelerat\w*|under load|on (?:a |the )?(?:hill|incline)|uphill)\b|التسارع|تحت الحمل|مع الدعسه|مع الدعس|اطلع طلع[هة]|بطلع طلع[هة]/u,
  hot:/\b(?:warm|hot|warmed)\b|(?:سخن[هة]?|حامي[هة]?|ساخن[هة]?)/u,
  cold:/\bcold\b|(?:بارد[هة]?|عالبارد|تبرد)/u,
  traffic:/\btraffic\b|(?:ازم[هة]|زحام)/u,
};
const relations: Partial<Record<Cue,readonly Relation[]>> = {
  brakeVibration:[[shake,braking],[/بنبض|بينبض|نبض|pulsat\w*/u,braking]],
  roughIdle:[[shake,idle],[/\brough\b|غير منتظم|تقطيع/u,idle]],
  roadVibration:[[shake,speed]],
  bounce:[[/\b(?:bounc\w*|rebound\w*|up and down|rocking|rises? and (?:drops?|falls?) repeatedly)\b|(?:تنط|بتنط|ترتد|ارتداد|تارجح|بتنطط|(?:بطلع|يطلع|بيرتفع) (?:و)?(?:بنزل|بينزل|ينزل))/u,/\b(?:bumps?|potholes?|dip|ridge|raised (?:crossing|hump|table))\b|(?:مطب|حفره|نتوء|حدب[هة])/u]],
  heavySteering:[[steering,/\b(?:heavy|heavier|stiff|hard to turn|harder to turn|increased effort)\b|(?:تقيل|ثقيل|قاسي|ثقل|بجهد اكتر|جهد اكبر)/u]],
  steeringWarning:[[steering,warning]],
  flatBattery:[[battery,dead]],
  chargingWarning:[[/\bcharging\b|الشحن|البطاري[هة]/u,warning]],
  slowCrank:[[crank,/\b(?:slow\w*|barely crank\w*)\b|(?:ببطء|بيلف بالراحه|بلف بالراحه|لفه بطي[ئء][هة]?)/u]],
  normalCrank:[[crank,/\b(?:usual speed|normally|normal speed|strong)\b|(?:عادي|طبيعي|المعتاد[هة])/u]],
  overheating:[[temperatureReading,heatIncreases],[engineHeat,thermalPredicate]],
  delayedGear:[[/\b(?:reverse|gear|engag\w*)\b|(?:القير|تعشيق|يعشق|الريوس|للريوس|يشبك)|\b[rd]\b/u,/\b(?:delay\w*|takes (?:a while|several seconds)|wait(?:ing)?)\b|(?:تاخر|بتاخر|بستني|استني|استنيت|كم ثاني[هة])/u]],
  weakAc:[[cooling,/\b(?:warmer|warm|hot) (?:air|with the a\/?c)\b|\bair\b.{0,23}\b(?:warm|hot)\b|\bblows? warm\b|(?:هوا[ءه]?.{0,14}(?:سخن|دافي|دافئ)|(?:لا يبرد|ما ببرد))/u]],
  weakAirflow:[[air,/\b(?:very little|barely|weak|too little|almost nothing)\b|(?:بالكاد|خفيف|ضعيف|ما بطلع)/u]],
  brakeNoise:[[braking,/\b(?:grind\w*|scrap\w*|squeal\w*|squeak\w*)\b|(?:حك|احتكاك|صرير|صفير)/u]],
  newTyres:[[/\b(?:tyres?|tires?|wheels?)\b|(?:كفرين|كفر|كفرات|اطارات|عجلات)/u,/\b(?:new|chang(?:e|ed)|replac(?:e|ed))\b|(?:بدلت|ابدل|غيرت|اغير|تغيير|جديد[هة]?)/u]],
  ignitionFault:[[/\b(?:misfir\w*|stutter\w*|jerk\w*|hesitat\w*)\b|تقطيع|بتقطع|بقطع|بتنتع|نتعه/u,conditionRules.acceleration]],
  unevenTread:[[/\b(?:tire|tyre|tread)\b|(?:الاطار|الكفر|المداس|الكوشوك)/u,
    /\b(?:stepped|feathered|sawtooth|uneven wear|irregular tread)\b|(?:سنون|اسنان).{0,13}متدرج|تاكل.{0,8}غير منتظم/u]],
  roughRoadVibration:[[shake,/\b(?:rough roads?|rough pavement|broken asphalt|uneven roads?)\b|(?:ال)?(?:زفت|شارع|طريق) (?:ال)?(?:مكسر|وعر|غير مستوي)/u]],
  wiperParkAnomaly:[[/\bwipers?\b|(?:الماسحات|المساحات|ماسحات الزجاج)/u,
    /\b(?:stops? (?:halfway|mid-screen|in the middle)|wrong park position)\b|(?:تتوقف|بتوقف|بتعلق).{0,15}(?:منتصف|نص|وسط) (?:الزجاج|القزاز)/u]],
};

const extra: Partial<Record<Cue,RegExp>> = {
  afterParking: parking,
  fanInactive: /\b(?:fan|cooling fan)\b.{0,15}\bnever came on\b|(?:المروح[هة]|مروح[هة] التبريد).{0,8}(?:ما بتدور|ما اشتغلت|ما بتشتغل|ما كانت (?:تشتغل|تدور)|مش شغال[هة])/u,
  noFiring: /\b(?:won't fire|never fires?|never catches|doesn't catch|does not catch)\b|(?:ما بمسك|ما مسك|لا يبدا الاحتراق)/u,
  zeroRpm: /\bzero (?:engine|crankshaft) speed\b|\b(?:engine|crankshaft) speed (?:was |read |is )?zero\b/u,
  hotRestart: /\b(?:after a (?:short|warm|lunch) stop)\b|(?:ما بمسك|ما بتشتغل).{0,15}(?:حامي[هة]?|سخن[هة]?)/u,
  coldRecovery: /(?:يبرد|بردت).{0,18}(?:بشتغل|بتشتغل|يشتغل)/u,
  misfire: /\b(?:misfire|engine stutter\w*)\b|(?:تقطيع|بتقطع|بقطع|اختلال الاحتراق)/u,
  extendedCrank:/\b(?:starter|engine)\b.{0,20}\b(?:takes (?:a while|longer) to (?:start|catch)|keeps turning over)\b|(?:بتطول|يطول|يتاخر).{0,14}(?:لتدور|ليدور|لتشتغل|التشغيل)/u,
  fuelOdor:/\b(?:smell|notice|detect)(?:s|ed)?\s+(?:any |some |the |of |like )?(?:fuel|gasoline|petrol|diesel)\b|(?:ريح[هة]|رائح[هة])\s+(?:ال)?(?:بنزين|وقود|ديزل)/u,
  fuelStarve:/\b(?:loses? power|lacks? power|power drops?|power fades?|won't pull)\b.{0,38}\b(?:accelerat\w*|load|uphill|hill)\b|(?:ما بتسحب|بضعف عزمها|بتفقد العزم|ضعف العزم).{0,26}(?:الطلع[هة]|التسارع|الدعس)/u,
  delayedGear:/\b(?:pause|lag|hesitat\w*)\b.{0,25}\b(?:reverse|drive|gear)\b|(?:ريوس|القير).{0,26}(?:بتاخر|بستا?ني|بستنا|ليشبك|بعد كم ثاني[هة])/u,
  brakeNoise:/\bbrakes?\b.{0,12}\b(?:squeal\w*|squeak\w*|grind\w*|scrap\w*)\b/u,
  crankNoStart:/\b(?:crank\w*|turns? over|starter turns?)\b.{0,38}\b(?:without (?:starting|firing)|never fires|wont (?:start|fire))\b|(?:السلف|المارش).{0,15}(?:بدور|بيلف).{0,19}(?:ما بتلقط|ما بلقط|ما بتشتغل|ما بمسك|ما تمسك)/u,
  infotainmentReset:/(?:الشاشه|المسجل).{0,24}(?:تعيد التشغيل|يعيد التشغيل|بتعيد التشغيل|بتطفي وبتشتغل)/u,
};
const intrinsic = new Set<Cue>(['noCrank','noFiring','crankNoStart','fanInactive','zeroRpm','warmsSlowly',
  'weakCabinHeat','weakAc','weakAirflow','noBrakeVibration','coilUnchanged','wiperParkAnomaly','chargingComplaint']);
const systems: Record<string,Cue[]> = {
  engine:['normalCrank','crankNoStart','noFiring','roughIdle','idleDriveVibration','steadyIdleSpeed','misfire','hotRestart','coldRecovery','zeroRpm','rpmPresent','ignitionFault','ignitionMoisture','coilUnchanged','slowCrank','noCrank','extendedCrank','coldDiesel','loadStumble','powerLoss','throttleStumble','coldRoughRunning'],
  fuel:['fuelPressure','fuelPressureNormal','fuelOdor','fuelStarve','boostLoss','fuelFilterWork'],
  cooling:['overheating','trafficHeat','fanInactive','warmsSlowly','coolantReading','engineTempNormal','risesWithAc','fallsWithMotion','coolantLoss'],
  hvac:['normalCabinHeat','weakCabinHeat','weakAc','weakAirflow','ventModeMismatch'],
  braking:['brakeVibration','noBrakeVibration','brakeNoise','absLamp'],
  steering:['heavySteering','steeringWarning','steeringOffCenter'],
  suspension:['bounce','roughRoadVibration'],
  wheels:['cupping','unevenTread','newTyres','roadVibration','tirePressureLoss'],
  electrical:['flatBattery','chargingWarning','wiperParkAnomaly','wiperSweepNormal','doorWindowIntermittent','doorElectricalCompanion','doorAjarIndicator','infotainmentReset'],
  transmission:['delayedGear','gearDisplay','fastEngagement','drivelineSlip','transmissionManual','transmissionAutomatic','turningAxleClick','shiftJolt','takeoffShudder','reverseEngagement'],
  'electric-charging':['evAcChargeFailure','evDcChargeFailure','evAcChargeWorks','evDcChargeWorks','chargingMultipleSites','plugStops','chargeDerate','chargingComplaint'],
};
const automotiveSystem = new Map(Object.entries(systems).flatMap(([system,ids])=>ids.map(id=>[id,system] as const)));
const warnings = new Set<Cue>(['chargingWarning','steeringWarning','absLamp']);
const supportsNegatedRelation = new Set<Cue>(['chargingWarning','steeringWarning','newTyres']);
const tokens = (text:string)=>[...text.matchAll(/[\p{L}\p{N}]+/gu)];
const compiled=(pattern:RegExp)=>new RegExp(pattern.source,pattern.flags+'g');
const cuePatterns=Object.entries(cues).map(([id,pattern])=>
  ({id:id as Cue,patterns:[compiled(pattern),...(extra[id as Cue]?[compiled(extra[id as Cue]!)]:[])]}));
const relationPatterns=(Object.keys(cues) as Cue[]).flatMap(id=>
  [...(relations[id]??[]),...(contextualFrames[id]??[])]
    .map(([domain,symptom])=>({id,domain:compiled(domain),symptom:compiled(symptom)})));
const aliases = Object.entries(symptomAliases).flatMap(([id,phrases])=>
  phrases.map(phrase=>({id:id as Cue, words:tokens(normalizeSignal(phrase)).map(word=>word[0])})));

function oneEdit(left:string,right:string) {
  if (left===right || Math.min(left.length,right.length)<5 || Math.abs(left.length-right.length)>1) return false;
  const a=left.length<=right.length?left:right, b=left.length<=right.length?right:left;
  let index=0;
  while(index<a.length&&a[index]===b[index]) index++;
  return a.slice(index+(a.length===b.length?1:0))===b.slice(index+1);
}

function conditionsFor(value:string){
  const conditions=Object.entries(conditionRules).filter(([,pattern])=>pattern.test(value)).map(([condition])=>condition);
  if(!conditions.includes('idle')&&/\b(?:waiting|queu\w*|standstill|stopped (?:with|at))\b.{0,45}\b(?:engine|motor|running)\b|\b(?:engine|motor|running)\b.{0,45}\b(?:waiting|standstill|stopped)\b|انتظر.{0,28}(?:ثابت|المحرك (?:شغال|يعمل))|السيار[هة] (?:ساكن[هة]|متوقف[هة])/u.test(value)){
    conditions.push('idle');
  }
  return conditions;
}

function contextFor(clause:EvidenceClause,next?:EvidenceClause,
  semantic=interpretSymptoms(clause),following?:ReturnType<typeof interpretSymptoms>){
  const signal=clause.normalized;
  const inline=relief.exec(signal);
  const marker=/\b(?:and then|then|but|until|once)\b|(?:و?بس|وبعدها|ثم|وبعدين)\s/gu;
  const transition=inline?[...signal.slice(0,inline.index).matchAll(marker)].at(-1):undefined;
  const split=Math.min(transition?.index??inline?.index??signal.length,semantic.releaseFrom);
  const reliefCompanion=next&&next.message===clause.message&&
    (next.attribution===clause.attribution||next.attribution==='UNSPECIFIED'&&clause.attribution==='CURRENT_VEHICLE')&&
    (next.timing!=='HISTORICAL'||clause.timing==='HISTORICAL')&&
    (next.sentence===clause.sentence||/^(?:it|the (?:reading|temperature|gauge)|then|بعدها|وبس|بس|ولما)\b|^(?:بعدها|وبس|بس|ولما)(?=\s)/u.test(next.normalized))&&
    (!following?.events.length||following.events.every(event=>semantic.events.some(active=>active.id===event.id)))&&
    (relief.test(next.normalized)||following?.recovery)?next.normalized:'';
  const triggeringConditions=[...new Set([...conditionsFor(signal.slice(0,split)),...semantic.trigger])];
  const relievingConditions=[...new Set([...conditionsFor(signal.slice(split)+' '+reliefCompanion),...semantic.relieved,
    ...(reliefCompanion&&following?[...following.observed,...following.relieved]:[])])];
  return {triggeringConditions,relievingConditions,split};
}

function record(clause:EvidenceClause, id:string, kind:StructuredEvidence['kind'], assertion:Assertion, source:Source,
  context:ReturnType<typeof contextFor>, other?:EvidenceClause):StructuredEvidence {
  const signal=clause.normalized;
  const excerpt=other?clause.text+' '+other.text:clause.text;
  const onset=/(?:\b(?:suddenly|gradually|since yesterday|this morning)\b|فجاه|تدريجيا|فجائي|من الصبح|من مبارح)/u.exec(signal)?.[0];
  const frequency=/(?:\b(?:occasionally|sometimes|every time|twice|repeatedly|intermittently)\b|احيانا|مرتين|كل مره|اكتر من مره|باستمرار)/u.exec(signal)?.[0];
  const duration=/\b(?:for|after)\s+(?:\d+(?:\.\d+)?|a few|several|a couple of)\s+(?:seconds?|minutes?|hours?|days?)\b|(?:لمد[هة]|بعد)\s+(?:\d+(?:\.\d+)?|كم|عد[هة])\s+(?:ثواني|دقائق|دقايق|ساعات|ا?يام)/u.exec(signal)?.[0];
  const severity=/\b(?:severe|violent|very loud)\b|شديد|قوي جدا/u.test(signal)?'severe':
    /\b(?:slight|mild|a little)\b|خفيف|شوي/u.test(signal)?'mild':undefined;
  const triggeringConditions=other?[...new Set([...context.triggeringConditions,...contextFor(other).triggeringConditions])]:context.triggeringConditions;
  return {id,kind,system:kind==='DTC'?'diagnostic-code':automotiveSystem.get(id as Cue)??'vehicle',
    assertion,excerpt,observation:clause.message,attribution:clause.attribution,timing:clause.timing,
    ...(onset?{onset}:{}),...(frequency?{frequency}:{}),
    ...(duration?{duration}:{}),...(severity?{severity}:{}),span:{start:Math.min(clause.start,other?.start??clause.start),end:Math.max(clause.end,other?.end??clause.end)},
    conditions:triggeringConditions,triggeringConditions,relievingConditions:context.relievingConditions,
    ...(kind==='SYMPTOM'&&warnings.has(id as Cue)?{warning:id}:{}),correction:clause.correction,source};
}

export type ObservationAnalysis = {
  evidence:StructuredEvidence[];
  latest:{clauses:EvidenceClause[]; evidence:StructuredEvidence[]};
};

export function analyzeObservations(messages:readonly string[], source:'USER_REPORT'|'SERVICE_HISTORY'='USER_REPORT'):ObservationAnalysis {
  const clauses=evidenceClauses(messages.map(message=>message.replace(/[\r\n]/g,' '))).filter(clause=>!fabricatedEvidence(clause))
    .map(clause=>({...clause,normalized:normalizeObservation(clause.text)}));
  const meanings=clauses.map(interpretSymptoms);
  const contexts=new Map(clauses.map((clause,index)=>[clause,contextFor(clause,clauses[index+1],meanings[index],meanings[index+1])]));
  const evidence:StructuredEvidence[]=[];
  const byClause=new Map<EvidenceClause,StructuredEvidence[]>();
  function add(clause:EvidenceClause,id:string,kind:StructuredEvidence['kind'],assertion:Assertion,anchor?:EvidenceClause){
    const context=contexts.get(clause)!;
    if(id==='roadVibration'&&context.triggeringConditions.includes('braking')&&!context.triggeringConditions.includes('coasting'))return;
    const polarity=id==='chargingWarning'&&assertion==='PRESENT'&&inactiveChargingWarning.test(clause.normalized)?'ABSENT':assertion;
    const item=record(clause,id,kind,polarity,kind==='DTC'&&source==='USER_REPORT'?'REPORTED_DTC':source,context,anchor);
    item.excerpt=messages[clause.message-1].slice(item.span!.start,item.span!.end);
    evidence.push(item);
    const local=byClause.get(clause)??[];
    local.push(item);
    byClause.set(clause,local);
  }
  for (const [i,clause] of clauses.entries()){
    const text=clause.normalized;
    const previous=clauses[i-1];
    const conditionLead=previous&&clause.boundary==='pause'&&previous.sentence===clause.sentence&&
      previous.message===clause.message&&previous.attribution===clause.attribution&&
      previous.timing===clause.timing&&!previous.hypothetical&&
      /^(?:after|while|when|once)\b|^(?:بعد|لما|وقت|اثناء)(?=\s)/u.test(previous.normalized)&&
      !meanings[i-1].events.length&&meanings[i-1].trigger.length>0?previous:undefined;
    for(const event of meanings[i].events)add(clause,event.id,'SYMPTOM',event.assertion,conditionLead);
    for(const finding of coverageObservations(clause,previous))add(clause,finding.cue,'SYMPTOM',finding.assertion,finding.anchor);
    const priorMeaning=meanings[i-1];
    if(previous&&previous.message===clause.message&&previous.attribution===clause.attribution&&
      previous.timing===clause.timing&&!previous.hypothetical&&!clause.hypothetical&&
      priorMeaning?.coolingOutlet&&meanings[i].ventWarmth&&!meanings[i].contradictoryVentSubject&&
      (previous.sentence===clause.sentence||previous.sentence===clause.sentence-1&&/^(?:it |the air |الهوا|الهواء)/u.test(text))){
      add(clause,'weakAc','SYMPTOM','PRESENT',previous);
    }
    for (const {id,patterns} of cuePatterns){
      for (const pattern of patterns){
        for (const match of text.matchAll(pattern)){
          add(clause,id,'SYMPTOM',assertionAt(clause,match.index!,match[0].length,intrinsic.has(id)));
        }
      }
    }
    const words=tokens(text);
    for (const {id,words:phrase} of aliases){
      for(let start=0;start<=words.length-phrase.length;start++){
        let edits=0;
        if(!phrase.every((term,offset)=>term===words[start+offset][0]||
          (phrase.length>=3&&edits++===0&&oneEdit(term,words[start+offset][0]))))continue;
        const first=words[start].index!;
        const last=words[start+phrase.length-1];
        add(clause,id,'SYMPTOM',assertionAt(clause,first,last.index!+last[0].length-first,intrinsic.has(id)));
      }
    }
    for (const match of text.matchAll(dtcPattern)){
      add(clause,match[0].toUpperCase(),'DTC',assertionAt(clause,match.index!,match[0].length));
    }
    // Coordinate observations can span a soft pause; a sentence, vehicle or timing change ends the relation.
    const next=clauses[i+1];
    const pair=next&&next.boundary==='pause'&&next.sentence===clause.sentence&&next.attribution===clause.attribution&&next.timing===clause.timing?[clause,next]:[clause];
    for(const {id,domain,symptom} of relationPatterns){
        const anchors=pair.flatMap(part=>[...part.normalized.matchAll(domain)].map(match=>({part,match})));
        const signals=pair.flatMap(part=>[...part.normalized.matchAll(symptom)].map(match=>({part,match})));
        const anchor=anchors.find(({part,match})=>part&&(
          assertionAt(part,match.index!,match[0].length)==='PRESENT'||
          supportsNegatedRelation.has(id)&&part===clause));
        const signal=signals.find(({part,match})=>anchor&&(part!==anchor.part?pair.every(value=>tokens(value.normalized).length<=18):
          Math.abs(match.index!-anchor.match.index!)<=70)&&
          (!(id==='roughIdle'||id==='roadVibration'||id==='overheating')||anchor.match.index!<contexts.get(anchor.part)!.split));
        if(!anchor||!signal)continue;
        const {part,match}=signal;
        const state=assertionAt(part,match.index!,match[0].length,intrinsic.has(id));
        add(part,id,'SYMPTOM',state,part===anchor.part?undefined:anchor.part);
    }
  }
  const airflowCorrections=new Set(evidence.filter(item=>item.id==='weakAirflow'&&item.assertion==='PRESENT'&&item.correction)
    .map(item=>item.observation));
  for(const clause of clauses){
    if(!clause.correction||clause.hypothetical||!airflowCorrections.has(clause.message))continue;
    const cold=coldVentAir.exec(clause.normalized);
    if(cold&&assertionAt(clause,cold.index,cold[0].length)==='PRESENT')add(clause,'weakAc','SYMPTOM','ABSENT');
  }
  // A contrast can join affirmative rotation to a later failure to catch.
  for(const [i,clause] of clauses.entries()){
    const previous=clauses[i-1];
    if(!previous||clause.boundary!=='contrast'||previous.sentence!==clause.sentence||
      previous.attribution!==clause.attribution||previous.timing==='HISTORICAL')continue;
    const nonStart=byClause.get(clause)?.find(item=>item.id==='noFiring'&&item.assertion==='PRESENT');
    const rotation=crank.exec(previous.normalized);
    if(nonStart&&rotation&&assertionAt(previous,rotation.index,rotation[0].length)==='PRESENT'){
      add(clause,'crankNoStart','SYMPTOM','PRESENT',previous);
    }
  }
  // A conditional disappearance refers to the sole preceding symptom. Keeping it
  // as scoped negative evidence preserves both observations without a contradiction.
  const contextualOnly=new Set(['trafficHeat','hotRestart','noFiring','normalCrank','afterParking','newTyres','fastEngagement']);
  for(const [i,clause] of clauses.entries()){
    if(clause.hypothetical||clause.attribution==='OTHER_VEHICLE'||clause.timing==='HISTORICAL')continue;
    const local=byClause.get(clause)??[];
    const prior=clauses[i-1];
    const context=contexts.get(clause)!;
    const inline=context.split<clause.normalized.length&&local.some(item=>item.kind==='SYMPTOM'&&item.assertion==='PRESENT');
    if(!inline&&(!prior||clause.message-prior.message>1||prior.attribution==='OTHER_VEHICLE'||prior.timing==='HISTORICAL'))continue;
    const tail=inline?clause.normalized.slice(context.split):clause.normalized;
    const alternative=scopedResolution(clause,tail);
    if(!alternative.length)continue;
    let preceding=byClause.get(prior)??[];
    if(!inline&&prior.message<clause.message){
      preceding=[];
      for(let j=i-1;j>=0&&clauses[j].message===prior.message;j--)preceding.push(...(byClause.get(clauses[j])??[]));
    }
    const antecedents=(inline?local:preceding).filter(item=>
      item.kind==='SYMPTOM'&&item.assertion==='PRESENT'&&!contextualOnly.has(item.id));
    if(new Set(antecedents.map(item=>item.id)).size!==1)continue;
    const anchor=antecedents[0];
    if(!inline&&local.some(item=>item.kind==='SYMPTOM'&&item.id!==anchor.id))continue;
    const scoped={...context,triggeringConditions:alternative,relievingConditions:[]};
    const denial=record(clause,anchor.id,'SYMPTOM','ABSENT','DERIVED',scoped);
    if(!separateOperatingContexts(anchor,denial))continue;
    if(local.some(item=>item.id===anchor.id&&item.assertion==='ABSENT'&&
      !separateOperatingContexts(item,denial)))continue;
    denial.excerpt=messages[clause.message-1].slice(denial.span!.start,denial.span!.end);
    for(const item of antecedents)item.relievingConditions=[...new Set([...(item.relievingConditions??[]),...alternative])];
    evidence.push(denial);
  }
  for(const item of evidence.slice()){
    if(item.id==='roughIdle'&&item.assertion==='PRESENT'&&item.triggeringConditions?.includes('driveGear')){
      const following=clauses.find(clause=>clause.message===item.observation&&clause.start>=(item.span?.end??0)&&
        clause.start-(item.span?.end??0)<55&&conditionRules.neutralGear.test(clause.normalized)&&relief.test(clause.normalized));
      if(following)item.relievingConditions=[...new Set([...(item.relievingConditions??[]),'neutralGear'])];
      if(item.triggeringConditions.includes('idle')&&item.relievingConditions?.includes('neutralGear')){
        evidence.push({...item,id:'idleDriveVibration',source:'DERIVED',
          excerpt:following?item.excerpt+'، '+following.text:item.excerpt});
      }
    }
    if(item.id==='overheating'&&item.assertion==='PRESENT'&&item.triggeringConditions?.some(condition=>condition==='idle'||condition==='traffic')){
      evidence.push({...item,id:'trafficHeat',source:'DERIVED'});
    }
    if(item.id==='flatBattery'&&item.assertion==='PRESENT'&&item.triggeringConditions?.includes('parked')){
      evidence.push({...item,id:'afterParking',source:'DERIVED'});
    }
  }
  const corrections=new Set(clauses.filter(clause=>clause.correction&&clause.attribution==='OTHER_VEHICLE'&&
    /\b(?:that|it) (?:was|happened (?:in|to))\b|(?:هذا|هادا|هدا|هاد|هيك) كان|كنت احكي عن/u.test(clause.normalized))
    .map(clause=>clause.message-1));
  const attributed=evidence.map(item=>corrections.has(item.observation)?{...item,attribution:'OTHER_VEHICLE' as const}:item);
  const distinct=[...new Map(attributed.map(item=>[[item.kind,item.id,item.observation,item.excerpt,item.assertion,item.attribution].join('\u0000'),item])).values()];
  const resolved=distinct.map(item=>{
    const prior=distinct.filter(previous=>previous.id===item.id&&previous.kind===item.kind&&
      previous.observation<=item.observation&&previous.assertion!==item.assertion&&
      previous.assertion!=='UNCERTAIN'&&item.assertion!=='UNCERTAIN'&&
      previous.attribution!=='OTHER_VEHICLE'&&item.attribution!=='OTHER_VEHICLE'&&
      !separateOperatingContexts(previous,item)).map(match=>match.observation);
    return prior.length?{...item,contradicts:[...new Set(prior)]}:item;
  });
  const last=messages.length;
  return {evidence:resolved,latest:{clauses:clauses.filter(clause=>clause.message===last),
    evidence:resolved.filter(item=>item.observation===last)}};
}

export function extractStructuredEvidence(messages:readonly string[], source:'USER_REPORT'|'SERVICE_HISTORY'='USER_REPORT'){
  return analyzeObservations(messages,source).evidence;
}

export function separateOperatingContexts(left:StructuredEvidence,right:StructuredEvidence){
  const first=left.triggeringConditions??left.conditions,second=right.triggeringConditions??right.conditions;
  return [['idle','speed'],['hot','cold'],['braking','coasting']].some(([a,b])=>
    first.includes(a)!==first.includes(b)&&second.includes(a)!==second.includes(b)&&first.includes(a)!==second.includes(a));
}

export function currentEvidence(evidence: readonly StructuredEvidence[]){
  const positive=new Map<string,StructuredEvidence>();
  const negative=new Map<string,StructuredEvidence>();
  const usable=evidence.filter(item=>item.attribution!=='OTHER_VEHICLE'&&item.timing!=='HISTORICAL'&&item.assertion!=='UNCERTAIN');
  const revisions=new Map<string,StructuredEvidence[]>();
  for(const item of usable)if(item.correction){
    const entries=revisions.get(item.id)??[];
    entries.push(item);
    revisions.set(item.id,entries);
  }
  const eligible=usable.filter(item=>!revisions.get(item.id)?.some(correction=>
    correction.observation>item.observation&&correction.assertion!==item.assertion&&!separateOperatingContexts(item,correction)))
    .sort((a,b)=>a.observation-b.observation);
  const denials=new Map<string,StructuredEvidence[]>();
  for(const item of eligible)if(item.assertion==='ABSENT'){
    const scoped=denials.get(item.id)??[];
    scoped.push(item);
    denials.set(item.id,scoped);
  }
  // Match the denial to the same operating scope, even when a different denial
  // for this symptom was recorded more recently under a separate condition.
  for(const item of eligible)if(item.assertion==='PRESENT'){
    const blocked=denials.get(item.id)?.some(denial=>denial.observation===item.observation&&
      !separateOperatingContexts(denial,item));
    const prior=positive.get(item.id);
    // An answer that only restates the observed condition does not replace its original evidence.
    const corroborates=prior&&item.source==='LINKED_ANSWER'&&!item.correction&&
      (item.triggeringConditions??item.conditions).every(condition=>
        condition==='restricted'||(prior.triggeringConditions??prior.conditions).includes(condition));
    if(!blocked&&!corroborates)positive.set(item.id,item);
  }
  for(const [id,scoped] of denials){
    const active=positive.get(id);
    const overlapping=active?scoped.filter(item=>!separateOperatingContexts(active,item)):[];
    const selected=overlapping.at(-1)??scoped.at(-1);
    if(selected)negative.set(id,selected);
  }
  const noFiring=positive.get('noFiring');
  if(noFiring&&positive.has('normalCrank')&&!positive.has('crankNoStart')&&!negative.has('crankNoStart')){
    positive.set('crankNoStart',{...noFiring,id:'crankNoStart',source:'DERIVED'});
  }
  const noBrake=negative.get('brakeVibration');
  if(noBrake&&!(noBrake.triggeringConditions??noBrake.conditions).includes('coasting')&&
    !positive.has('brakeVibration')&&!positive.has('noBrakeVibration')){
    positive.set('noBrakeVibration',{...noBrake,id:'noBrakeVibration',assertion:'PRESENT',source:'DERIVED'});
  }
  return {positive,negative};
}
