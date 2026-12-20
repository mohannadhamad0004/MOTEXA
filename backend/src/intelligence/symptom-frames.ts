import type {Cue} from './knowledge-cues.js';

type Requirement = readonly [subject:RegExp, change:RegExp];

const starting=/\b(?:crank\w*|turn(?:s|ed|ing)? over|starter|engine spins?)\b|السلف|المارش|بادئ الحرك[هة]|(?:يدور|تدوير) المحرك/u;
const climate=/\b(?:a\/?c|air condition(?:er|ing)|climate control|vents?|heater|blower)\b|المكيف|التكييف|المدفا[هة]|المنفاخ|الفتحات/u;
const reverse=/\b(?:reverse|shifter|selector|gear(?:box)?)\b|وضع الرجوع|الغيار الخلفي|ناقل الحرك[هة]|القير|الريوس/u;
const electricalWarning=/\b(?:warning|symbol|indicator|icon|lamp|light|lit|illuminat\w*)\b|(?:مؤشر|علام[هة]|اشار[هة]|تحذير|لمب[هة]|اضاء|منور[هة]|مضوي)/u;
const wipers=/\b(?:wipers?|wiper blades?|blades?)\b|(?:ماسحات|المساحات|الماسحات)/u;

export const contextualFrames:Partial<Record<Cue,readonly Requirement[]>>={
  crankNoStart:[[starting,/\b(?:with(?:out)? no (?:start|ignition)|without (?:catching|firing|starting)|(?:never|does not|doesn't|won't|wont|will not) (?:catch|fire|start))\b|(?:دون ان (?:يشتغل|يعمل|يبدا)|بدون ما (?:يشتغل|يلقط)|ما (?:بيلقط|بشتغل|بيشتغل|بدها تشتغل|بتمسك)|لا (?:يشتغل|يعمل|يبدا))/u]],
  hotRestart:[[starting,/\b(?:while|when|after).{0,36}\b(?:hot|warm|warmed up)\b|\b(?:hot|warm) (?:motor|engine|restart)\b|(?:بعد (?:ما |ان )?(?:سخن|توقف)|وهو (?:ساخن|حامي|دافي)|وهي (?:حامي[هة]|ساخن[هة]|دافي[هة]))/u]],
  flatBattery:[[/\bbatter(?:y|ies)\b|بطاري[هة]/u,/\b(?:empty|discharged|keeps losing charge|without charge|completely drained)\b|(?:فارغ[هة]|فاضي[هة]|نفدت شحنتها|خالي[هة] من الشحن|ميت[هة]|بتفضى)/u]],
  chargingWarning:[[electricalWarning,/\bcharg(?:e|ing)(?:[\s-]+system)?\b|\balternator\b|(?:شحن|الشحن|الدينامو)/u]],
  absLamp:[[electricalWarning,/\babs\b|اي بي اس|(?:نظام )?مانع انغلاق المكابح/u]],
  delayedGear:[[reverse,/\b(?:takes? (?:a moment|a few seconds?|a long time)|pause|lag|wait\w*|delay\w*)\b|(?:يتاخر|تاخر|بستن(?:ي|ى)|بتاخر|بعد (?:بضع|كم|عد[هة]) ثوان|تمضي.{0,16}ثوان)/u]],
  gearDisplay:[[reverse,/\b(?:wrong (?:position|gear)|(?:display|indicator) shows? (?:a |the )?wrong)\b|(?:يعرض|يظهر).{0,15}(?:غيار|وضع).{0,9}خاطئ/u]],
  weakAc:[[climate,/\b(?:tepid|lukewarm|room[\s-]*temperature|blow\w* (?:uncooled|warm)|no cold air)\b|(?:دافي|فاتر|دافئ|مش بارد|غير بارد)/u]],
  weakAirflow:[[climate,/\b(?:barely (?:anything|a trickle)|(?:little|hardly any) air|low air volume|weak air flow)\b|(?:قليل جدا|قليل[هة] جدا|ضعف الهوا|هوا.{0,10}خفيف|بالكاد يخرج|شوي[هة] هوا)/u]],
  weakCabinHeat:[[climate,/\b(?:heat takes too long|delay.{0,14}warm air|cabin heat stays weak|heater stays cold)\b|(?:الدفء.{0,14}اضعف|الهوا الدافي بتاخر|المقصوره بتضل بارد[هة])/u]],
  warmsSlowly:[[/\b(?:engine|engine temperature|motor)\b|المحرك|الماتور/u,/\b(?:takes ages to warm up|before.{0,20}can warm up|longer to reach operating temperature|slow to heat up)\b|(?:يطول.{0,13}(?:ليسخن|يسخن)|يتاخر.{0,14}(?:يسخن|حرار[هة] التشغيل))/u]],
  doorWindowIntermittent:[[/\b(?:window|window switch)\b|الشباك|الزجاج/u,/\b(?:cuts? out|fails?|loses? power|stops? working)\b.{0,28}\b(?:halfway|as (?:i|the door)|door|hinge|movement)\b|\b(?:door|hinge)\b.{0,40}\b(?:cuts? out|stops? working)\b|(?:بيفصل|بفصل|يتوقف).{0,26}(?:حرك[هة] الباب|افتح الباب|المفصل)/u]],
  wiperParkAnomaly:[[wipers,/\b(?:park\w* (?:halfway|partway|in the middle)|(?:will not|won't|don't) return to (?:their )?(?:rest|park(?:ed)?)(?: position)?|stop\w* (?:in the middle|midway))\b|(?:ما بترجع|لا تعود).{0,18}(?:مكانها|موضعها)|(?:تتوقف|تعلق|بتعلق).{0,15}(?:منتصف[هه]?|نصف[هه]?|نص)/u]],
};

const topics:ReadonlyArray<readonly [string,RegExp]> = [
  ['cooling',/\b(?:temperature (?:gauge|needle)|coolant|radiator|engine temperature|overheat\w*)\b|حرار[هة] (?:المحرك|الماتور|الموتور|المركب[هة]|السيار[هة])|الرديتر|(?:مؤشر|عداد) الحرار[هة]|سائل التبريد/u],
  ['brakes',/\b(?:brake\w*|abs)\b|المكابح|الفرامل|بريك|(?:^|\s)abs(?=\s|$)/u],
  ['hvac',climate], ['transmission',reverse],
  ['engine',/\b(?:engine|starter|crank\w*|motor|ignition)\b|المحرك|الموتور|الماتور|السلف|المارش/u],
  ['electrical',/\b(?:battery|charging|alternator|electrical|wipers?|dashboard|infotainment)\b|بطاري[هة]|الشحن|شاش[هة]|الدينمو|الماسحات|المساحات|الطبلون/u],
  ['runningGear',/\b(?:steering|suspension|wheels?|tyres?|tires?|shocks?)\b|دركسيون|دركسون|المقود|التعليق|الكفرات|العجلات|الاطارات/u],
  ['fluid',/\b(?:fluid|liquid|oil|fuel|gasoline|petrol|diesel)\b|وقود|بنزين|سائل|الزيت/u],
];

const anomaly=/\b(?:whenever|only (?:when|while|after|at)|keeps? (?:going|getting)|feels?|sounds?|stays?|act(?:s|ing) (?:oddly|strange|up)|behav(?:es|ing) (?:oddly|strangely)|seems? (?:odd|off)|notice\w*|never|refus\w*|delay\w*|takes? (?:long|time|a while)|fail\w*|won't|stops?|empty|weaker|rough\w*|stiff\w*|erratic|at first|not as)\b|(?:بس لما|كل ما|وقت ما|ما (?:بشتغل|بتشتغل|بلف|بيلف|بيرجع|بيبرد|ببرد)|ضلت|بضل|بصير|بتصير|لاحظت|غريب|ضعيف|بتاخر|يتاخر|بالبداي[هة]|بترتج|صوت|طقطق[هة]|قرقع[هة]|صرير|طنين|فارغ[هة]|منور[هة]|بيشتغل شوي|ما بعرف|(?:مش|مو|ليس) (?:مثل|زي|ك) ?(?:العاد[هة]|المعتاد)|(?:مش|مو) طبيعي[هة]?)/u;

export function observedDomains(value:string){
  if(!anomaly.test(value))return [];
  return topics.filter(([,pattern])=>pattern.test(value)).map(([id])=>id);
}
