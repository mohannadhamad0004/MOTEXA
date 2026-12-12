import type {DiagnosticLanguage, SafetyFinding, Urgency} from './contracts.js';

type Advice = readonly [warning: string, ...actions: string[]];
type Rule = {
  code: string;
  level: 'EMERGENCY' | 'STOP_DRIVING';
  matches: (clauses: string[]) => boolean;
  en: Advice;
  ar: Advice;
};

function normalize(message: string) {
  return message.toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
}

function reported(clauses: string[], pattern: RegExp) {
  return clauses.some(clause => {
    const match = pattern.exec(clause);
    if (!match) return false;
    const prefix = clause.slice(0, match.index);
    const suffix = clause.slice(match.index + match[0].length);
    // Positive phrases such as “brakes are not working” include the negation in the pattern.
    return !/(?:\b(?:no|never|without|not|no longer)\b|(?:^|\s)و?(?:لا|لم|بدون|ليس|ليست|ما في|مفيش|مش)(?=\s|$))(?:\s+[^\s]+){0,4}\s*$/u.test(prefix)
      && !/^\s+(?:(?:is|was|were|has)\s+)?(?:not|never)\s+(?:on|present|seen|happening|occurred)\b/u.test(suffix);
  });
}

const fuelOdor = /\b(?:fuel|gasoline|petrol|diesel) (?:smell|odor)|smell (?:of )?(?:fuel|gasoline|petrol|diesel)\b|(?:رائحه|ريحه) (?:ال)?(?:بنزين|وقود|ديزل)/u;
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
const cabinExhaust = /\b(?:exhaust (?:fumes|smell|odor|gas(?:es)?)|smell of exhaust|(?:smell(?:s|ed|ing)?|notice(?:s|d)?) (?:the |some )?exhaust(?: fumes)?)\b.{0,32}\b(?:inside|in|into) (?:the |my |our )?(?:car|cabin|vehicle|passenger compartment)\b|\b(?:car|cabin|vehicle)\b.{0,28}\b(?:smells? of exhaust|fills? with exhaust fumes)\b|(?:ريحه|رائحه|غازات) (?:ال)?(?:شكمان|عادم).{0,20}(?:جوا|جوه|داخل|بالمقصوره)|(?:جوا|جوه|داخل) (?:السياره|المركبه).{0,20}(?:ريحه|رائحه) (?:ال)?(?:شكمان|عادم)/u;
const runningEnclosed = /\b(?:car|engine|truck) (?:is |was |has been )?(?:running|idling)\b.{0,30}\b(?:closed|shut|enclosed) garage\b|(?:السياره|المحرك) (?:شغاله?|بتشتغل|يعمل).{0,24}(?:كراج|مراب).{0,14}(?:مسكر|مغلق)/u;
const exposureSymptoms = /\b(?:dizzy|dizziness|lightheaded|headache|nausea|confused|passed out|fainted)\b|(?:دوخه|دايخ|دايخه|صداع|غثيان|اغمي عليه|اغمي عليها|فقد الوعي)/u;

const rules: Rule[] = [
  {
    code: 'FIRE_OR_ENGINE_SMOKE', level: 'EMERGENCY',
    matches: clauses => reported(clauses, /\b(?:flames?|on fire)\b|\bsmoke\b.{0,32}\b(?:under the hood|bonnet|engine bay|dashboard|cabin)\b|حريق|لهب|دخان.{0,28}(?:غطاء المحرك|الكبوت|المحرك|المقصوره|الطبلون)/u),
    en: vehicleFire, ar: vehicleFireAr,
  },
  {
    code: 'POSSIBLE_EXHAUST_EXPOSURE', level: 'EMERGENCY',
    matches: clauses => (reported(clauses, cabinExhaust) || reported(clauses, runningEnclosed)) && reported(clauses, exposureSymptoms),
    en: ['Vehicle exhaust exposure is possible. Treat these symptoms as urgent.',
      'If moving, stop safely. Get everybody into fresh air immediately and call local emergency services from outside. Do not go back to the vehicle.'],
    ar: ['ممكن يكون في تعرّض لعادم السيارة. تعامل مع هالأعراض كحالة طارئة.',
      'إذا السيارة ماشية، توقّف بأمان. طلّع الكل فورًا لهوا نقي واتصل بالطوارئ المحلية من الخارج. لا ترجع للسيارة.'],
  },
  {
    code: 'EXHAUST_IN_CABIN', level: 'STOP_DRIVING',
    matches: clauses => reported(clauses, cabinExhaust),
    en: ['Reported exhaust fumes inside the cabin need attention before driving.',
      'Stop safely, switch off the engine, and get everyone into fresh air. Arrange inspection or recovery. If anyone feels unwell, call local emergency services.'],
    ar: ['ريحة العادم داخل السيارة بحاجة لفحص قبل السواقة.',
      'توقّف بأمان، طفي المحرك وطلّع الكل لهوا نقي. رتّب فحص أو سحب السيارة. إذا حدا حسّ بتعب، اتصل بالطوارئ المحلية.'],
  },
  {
    code: 'POSSIBLE_FUEL_LEAK', level: 'EMERGENCY',
    matches: clauses => reported(clauses, /\b(?:fuel|gasoline|petrol|diesel)\s+(?:is\s+)?(?:leak\w*|drip\w*|pool\w*)\b|\b(?:leak(?:ing|s)?|dripping)\s+(?:of\s+)?(?:fuel|gasoline|petrol|diesel)\b|(?:تسرب|يتسرب|يقطر) (?:ال)?(?:بنزين|وقود|ديزل)(?=\s|$)|(?:ال)?(?:بنزين|وقود|ديزل) (?:يسرب|يتسرب|يقطر)(?=\s|$)/u)
      || (reported(clauses, fuelOdor) && reported(clauses, /\b(?:liquid|fluid|puddle)\b.{0,40}\b(?:drip\w*|pool\w*|underneath|under)\b|سائل.{0,25}(?:يقطر|يتسرب|تحت)/u)),
    en: ['The reported signs could indicate a fuel leak.', 'If moving, get to a safe stop. Once stopped, switch off the vehicle. Do not start or restart it.',
      'Move people away, avoid ignition sources, and call local emergency services if fuel is pooling or anyone is in immediate danger.'],
    ar: ['قد تشير العلامات المبلّغ عنها إلى تسرّب وقود.', 'إذا كنت تقود، توقّف في مكان آمن ثم أطفئ المركبة. لا تشغّلها أو تعِد تشغيلها.',
      'أبعد الأشخاص ومصادر الاشتعال، واتصل بالطوارئ المحلية إذا تجمّع الوقود أو كان هناك خطر مباشر.'],
  },
  {
    code: 'LOSS_OF_BRAKING', level: 'EMERGENCY',
    matches: clauses => reported(clauses, /\b(?:brakes? (?:failed|gave out|(?:are |is )?not working|(?:do|does) not work|(?:do|does)n’t work)|lost (?:my )?brakes?|(?:brake )?pedal (?:went|goes|sank|sinks) (?:all the way )?to the floor|(?:barely|can(?:not|'t)) (?:slow|stop))\b|فقدت (?:الفرامل|المكابح)|(?:الفرامل|المكابح) (?:لا تعمل|ما بتشتغل|بطلت)|(?:البريك|البريكات|الفرامل) (?:مش ماسك(?:ه)?|ما بمسك(?:وا)?|ما بتمسك|بطلت تمسك)|دواسه (?:الفرامل|المكابح|البريك).{0,22}(?:الارض|للاخر)/u),
    en: noDriving, ar: noDrivingAr,
  },
  {
    code: 'LOSS_OF_STEERING', level: 'EMERGENCY',
    matches: clauses => reported(clauses, /\b(?:lost steering|steering (?:failed|locked up|won't turn|does not respond)|can't steer|cannot steer)\b|فقدت التوجيه|(?:المقود|الدركسيون) (?:انقفل|علق|لا يستجيب|لا يدور|ما بلف|مش راضي يلف)/u),
    en: noDriving, ar: noDrivingAr,
  },
  {
    code:'RED_BRAKE_WARNING',level:'STOP_DRIVING',
    matches:clauses=>reported(clauses,/\bred brake (?:warning|light)\b.{0,45}(?:parking brake (?:is )?(?:off|released)|handbrake (?:is )?(?:off|released))|(?:لمبه|تحذير) الفرامل الاحمر.{0,40}(?:الهاند بريك نازل|فرامل اليد محرره)/u),
    en:noDriving,ar:noDrivingAr,
  },
  {
    code: 'TYRE_STRUCTURAL_DAMAGE', level: 'STOP_DRIVING',
    matches: clauses => reported(clauses, /\b(?:tyre|tire|sidewall)\b(?:(?!\b(?:no|not|without)\b).){0,26}\b(?:bulg\w*|sidewall cut|exposed cords)\b|\b(?:bulg\w*|exposed cords)\b.{0,26}\b(?:tyre|tire|sidewall)\b|انتفاخ.{0,22}(?:الاطار|الكفر)|(?:الاطار|الكفر).{0,17} (?:منتفخ|فيه انتفاخ|فيه اسلاك ظاهره)/u),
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
    matches: clauses => reported(clauses, /\b(?:low (?:engine )?oil pressure|oil pressure (?:warning|light|is low)|red oil light)\b|انخفاض ضغط الزيت|لمبه الزيت الحمراء|تحذير ضغط الزيت|ضغط الزيت منخفض/u),
    en: ['The reported oil-pressure warning may indicate loss of lubrication.',
      'Pull over safely and shut off the engine. Leave it off and arrange roadside assistance.'],
    ar: ['قد يشير تحذير ضغط الزيت إلى فقدان التزييت.',
      'توقّف في مكان آمن وأطفئ المحرك. اتركه مطفأً واطلب المساعدة على الطريق.'],
  },
  {
    code: 'ENGINE_OVERHEATING', level: 'STOP_DRIVING',
    matches: clauses => reported(clauses, /\b(?:engine (?:is )?overheating|(?:temperature gauge|engine temperature) (?:is |went )?(?:in|into|reached|at) the red|steam (?:is )?(?:coming )?from (?:under )?the hood)\b|حراره المحرك (?:ارتفعت|في الاحمر|بالاحمر)|ارتفاع حراره المحرك|مؤشر الحراره.{0,15}الاحمر|بخار.{0,20}(?:الكبوت|غطاء المحرك)|عداد الحراره.{0,16}(?:دخل الاحمر|وصل عالاحمر)/u),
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
];

export function detectHazards(message: string): string[] {
  const clauses = normalize(message).split(/[.!?;،؛؟\n]|\b(?:but|however)\b|(?:و)?لكن/u);
  return rules.filter(rule => rule.matches(clauses)).map(rule => rule.code);
}

export function safetyFinding(codes: ReadonlySet<string>, language: DiagnosticLanguage, model?: Urgency): SafetyFinding {
  const matches = rules.filter(rule => codes.has(rule.code));
  if (matches.length) {
    const primary = matches.find(rule=>rule.level==='EMERGENCY')??matches[0];
    const [warning, ...actions] = primary[language];
    return {level: primary.level, source: 'RULE_ENGINE', codes: matches.map(rule => rule.code), warning, actions};
  }
  if (model && model !== 'UNKNOWN') {
    const [warning, ...actions] = language === 'en' ? noDriving : noDrivingAr;
    const serious = model === 'EMERGENCY' || model === 'STOP_DRIVING';
    return {level: model, source: 'MODEL_SCREENING', codes: [], warning: serious ? warning : null, actions: serious ? actions : []};
  }
  return {level: 'UNKNOWN', source: 'NONE', codes: [], warning: null, actions: []};
}
