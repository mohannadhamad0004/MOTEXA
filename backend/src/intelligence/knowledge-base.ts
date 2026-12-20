import {expansionReferences,extraCodes,extraRecords} from './knowledge-expansion.js';
import {reviewedReferences,supplementalRecords} from './knowledge-engineering.js';
import {coverageCodes,coverageRecords} from './knowledge-coverage.js';
import {vehicleSystemCodes,vehicleSystemRecords,vehicleSystemReferences} from './vehicle-system-knowledge.js';
import {differentialCodes,differentialRecords,differentialSources} from './differential-catalog.js';
import type {Cue} from './knowledge-cues.js';

const text = (en: string, ar: string) => ({en, ar});
type Localized = ReturnType<typeof text>;
export type Citation = {id: string; publisher: string; title: string; url: string; scope: 'generic' | 'terminology-only'};
const source = (id: string, publisher: string, title: string, url: string, scope: Citation['scope'] = 'generic'): Citation =>
  ({id, publisher, title, url, scope});

// Store original factual summaries and references only, never manuals, TSB text, images, or repair procedures.
export const sources = {
  ...Object.fromEntries(Object.values(differentialSources).map(citation=>[citation.id,citation])),
  ...expansionReferences,
  ...vehicleSystemReferences,
  ...Object.fromEntries(Object.values(reviewedReferences).map(({citation})=>[citation.id,citation])),
  idleVibration: source('lexus-nvh-idle','Lexus Technical Training','Noise, Vibration and Harshness: idle vibration',
    'https://stuff.jaygroh.com/prius/Prius%20Info/Official%20Toyota%20Info/References/Technical%20Training/Fundamentals%20of%20Noise%2C%20Vibration%2C%20and%20Harshness.pdf#page=164'),
  airTrim: source('gm-air-trim', 'General Motors', '18-NA-118: airflow and fuel-trim DTC terminology', 'https://static.nhtsa.gov/odi/tsbs/2020/MC-10181671-9999.pdf#page=1', 'terminology-only'),
  intakeLeak: source('gm-intake-leak', 'General Motors', 'P0171/P0174 intake leakage example', 'https://static.nhtsa.gov/odi/tsbs/2023/MC-10231421-0001.pdf#page=1', 'terminology-only'),
  emissions: source('vw-emissions', 'Volkswagen', 'Golf/GTI emissions DTC terminology', 'https://static.nhtsa.gov/odi/tsbs/2014/MC-10073689-2280.pdf#page=14', 'terminology-only'),
  supplyVoltage: source('vw-supply-voltage', 'Volkswagen', 'Passat supply voltage DTC terminology', 'https://static.nhtsa.gov/odi/tsbs/2014/MC-10074004-2280.pdf#page=35', 'terminology-only'),
  tcm: source('gm-tcm-request', 'General Motors', 'PIC4740D: transmission-module warning request terminology', 'https://static.nhtsa.gov/odi/tsbs/2013/SB-10073540-5448.pdf#page=1', 'terminology-only'),
  crank: source('hella-ckp', 'HELLA', 'Crankshaft sensor: function and failure symptoms', 'https://www.hella.com/techworld/uk/technical/sensors-and-actuators/crankshaft-sensor/'),
  fuel: source('delphi-fuel', 'Delphi', 'Hard or non-start problems due to fuel injection', 'https://www.delphiautoparts.com/products-technologies/gasoline-fuel-systems/fuel-management-system/fuel-modules-and-pumps/hard-or-non-start-problems-due-to-fuel-injection-system'),
  start: source('denso-start', 'DENSO', 'Starter troubleshooting', 'https://www.denso-am.eu/news/starter-troubleshooting'),
  charging: source('denso-charge', 'DENSO', 'Diagnosing alternator faults', 'https://www.denso-am.eu/news/denso-techtip-diagnosing-alternator-faults-the-right-way'),
  chargingArchitecture: source('nhtsa-charging-architecture','NHTSA','Electric and hybrid vehicle components','https://www.nhtsa.gov/vehicle-safety/electric-and-hybrid-vehicles'),
  cooling: source('hella-cooling', 'HELLA', 'Cooling system troubleshooting', 'https://www.hella.com/techworld/uk/technical/car-cooling-system/cooling-system-check/'),
  brakes: source('hella-brakes', 'HELLA', 'Diagnosing brake problems', 'https://www.hella.com/techworld/en/technical/brakes/diagnosing-brake-problems/'),
  tyres: source('nhtsa-tires', 'NHTSA', 'TireWise: balance and alignment', 'https://www.nhtsa.gov/vehicle-safety/tires'),
  suspension: source('monroe-damping', 'Monroe', 'Symptoms of worn shocks and struts', 'https://www.monroe.com/technical-resources/shocks-101/symptoms-worn-shock-struts.html'),
  gear: source('gm-21-na-169', 'General Motors', '21-NA-169: transmission evaluation, terminology only', 'https://static.nhtsa.gov/odi/tsbs/2024/MC-11000363-0001.pdf#page=3', 'terminology-only'),
  misfire: source('gm-19-na-233', 'General Motors', '19-NA-233: misfire mechanisms and DTC terminology', 'https://static.nhtsa.gov/odi/tsbs/2019/MC-10168239-9999.pdf#page=1', 'terminology-only'),
  ckpCode: source('scion-0025-12', 'Toyota', 'S-SB-0025-12: P0335 terminology', 'https://static.nhtsa.gov/odi/tsbs/2012/MC-10134008-9999.pdf#page=1', 'terminology-only'),
  warmupCode: source('subaru-09-75-21', 'Subaru', '09-75-21: P0128 terminology', 'https://static.nhtsa.gov/odi/tsbs/2021/MC-10199961-0001.pdf#page=1', 'terminology-only'),
  steering: source('nhtsa-eps', 'NHTSA', '22V-818: steering effort after a loss of assistance', 'https://static.nhtsa.gov/odi/rcl/2022/RCAK-22V818-4620.pdf#page=1', 'terminology-only'),
} as const;

export type CodeEntry = {meaning: Localized; citation: Citation};
export const troubleCodes: Readonly<Record<string, CodeEntry>> = {
  ...extraCodes,
  ...coverageCodes,
  ...vehicleSystemCodes,
  ...differentialCodes,
  P0101: {meaning:text('Airflow measurement range or performance fault.', 'خلل في نطاق أو أداء قياس تدفّق الهواء.'), citation:sources.airTrim},
  P0171: {meaning:text('Lean fuel-trim condition on bank 1.', 'خليط فقير في صف الأسطوانات 1.'), citation:sources.airTrim},
  P0172: {meaning:text('Rich fuel-trim condition on bank 1.', 'خليط غني في صف الأسطوانات 1.'), citation:sources.airTrim},
  P0174: {meaning:text('Lean fuel-trim condition on bank 2.', 'خليط فقير في صف الأسطوانات 2.'), citation:sources.intakeLeak},
  P0420: {meaning:text('Catalyst monitor efficiency below threshold on bank 1.', 'كفاءة منظومة المحفّز دون الحدّ في صف الأسطوانات 1.'), citation:sources.emissions},
  P0441: {meaning:text('Fuel-vapor purge flow outside the expected range.', 'تدفّق تطهير أبخرة الوقود خارج النطاق المتوقع.'), citation:sources.emissions},
  P0442: {meaning:text('The fuel-vapor monitor detected a small leak.', 'رصد نظام أبخرة الوقود تسرّبًا صغيرًا.'), citation:sources.emissions},
  P0455: {meaning:text('The fuel-vapor monitor detected a large leak or no purge flow.', 'رصد نظام أبخرة الوقود تسرّبًا كبيرًا أو غياب تدفّق التطهير.'), citation:sources.emissions},
  P0456: {meaning:text('The fuel-vapor monitor detected a very small leak.', 'رصد نظام أبخرة الوقود تسرّبًا صغيرًا جدًا.'), citation:sources.emissions},
  P0562: {meaning:text('A module detected low system voltage.', 'رصدت وحدة تحكم انخفاض جهد النظام.'), citation:sources.supplyVoltage},
  P0700: {meaning:text('The transmission controller requested the malfunction warning.', 'طلبت وحدة تحكم ناقل الحركة إضاءة لمبة الأعطال.'), citation:sources.tcm},
  P0300: {meaning:text('Misfire detected across random or multiple cylinders.', 'رُصد اختلال احتراق عشوائي أو في عدة أسطوانات.'), citation:sources.misfire},
  P0301: {meaning:text('Misfire detected in cylinder 1.', 'رُصد اختلال احتراق في الأسطوانة 1.'), citation:sources.misfire},
  P0302: {meaning:text('Misfire detected in cylinder 2.', 'رُصد اختلال احتراق في الأسطوانة 2.'), citation:sources.misfire},
  P0303: {meaning:text('Misfire detected in cylinder 3.', 'رُصد اختلال احتراق في الأسطوانة 3.'), citation:sources.misfire},
  P0304: {meaning:text('Misfire detected in cylinder 4.', 'رُصد اختلال احتراق في الأسطوانة 4.'), citation:sources.misfire},
  P0335: {meaning:text('Fault in the crankshaft position signal circuit.', 'خلل في دائرة إشارة موضع عمود المرفق.'), citation:sources.ckpCode},
  P0128: {meaning:text('Coolant temperature below the expected thermostat regulation range.', 'حرارة سائل التبريد دون نطاق التنظيم المتوقع لمنظّم الحرارة.'), citation:sources.warmupCode},
};

export type Question = {id: string; prompt: Localized; answeredBy: Cue[]; driverObservation?: boolean; confirmsCue?:Cue};
const question = (id: string, en: string, ar: string, ...answeredBy: Cue[]): Question => ({id, prompt: text(en, ar), answeredBy});
const questions = {
  crank: question('crank-speed', 'During the failed start, did the engine turn at normal speed, turn slowly, or fail to turn?', 'أثناء محاولة التشغيل الفاشلة، هل دار المحرك بسرعته المعتادة أم ببطء أم لم يدر؟', 'normalCrank', 'slowCrank', 'noCrank'),
  warm: question('temperature-pattern', 'Did the failed start happen only after stopping a warm engine, and did it start again after cooling?', 'هل حدث عطل التشغيل بعد إطفاء المحرك وهو ساخن، وهل عاد إلى العمل بعد أن برد؟', 'coldRecovery'),
  power: question('power-loss-pattern','Before this issue, did you notice it stall or lose power under load?', 'قبل هالمشكلة، هل لاحظت إن المحرك بطّل يشتغل أو ضعف عزمه تحت الحمل؟', 'fuelStarve'),
  idle: question('idle-change', 'Was the vibration limited to idle while the vehicle was stationary?', 'هل اقتصر الاهتزاز على دوران المحرك عند الخمول والسيارة متوقفة؟', 'roughIdle'),
  fan: question('recorded-fan', 'Did you already notice whether the cooling fan was running when the temperature rose?', 'هل لاحظت سابقًا ما إذا كانت مروحة التبريد تعمل حين ارتفعت الحرارة؟', 'fanInactive'),
  heat: question('cabin-heat', 'Did cabin heat also become weaker as the engine took longer to warm up?', 'هل ضعفت أيضًا تدفئة المقصورة خلال تأخّر وصول المحرك لحرارة التشغيل؟', 'weakCabinHeat', 'normalCabinHeat'),
  brake: question('brake-only', 'Was the vibration limited to braking, or did it also happen at a steady speed without braking?', 'هل اقتصر الاهتزاز على الفرملة، أم حدث أيضًا عند سرعة ثابتة دون فرملة؟', 'noBrakeVibration', 'roadVibration'),
  gear: question('parking-pattern', 'Was the delay only on the first shift after the vehicle had been parked for several hours?', 'هل اقتصر التأخّر على أول تعشيق بعد وقوف المركبة لساعات؟', 'afterParking'),
  steering: question('steering-warning', 'Did an existing steering warning appear at the same time as the steering effort changed?', 'هل ظهر تحذير التوجيه في الوقت نفسه الذي تغيّر فيه ثقل المقود؟', 'steeringWarning'),
  tyres: question('tyre-work', 'Was there recent tire or wheel work before the vibration began?', 'هل تمّ العمل على الإطارات أو العجلات قبل ظهور الاهتزاز؟', 'newTyres'),
};

// Only reviewed, single-observation questions can translate a short yes/no response into a cue.
export function answerCue(question: string, affirmative: boolean): Cue | undefined {
  const matches = (record: Question) => Object.values(record.prompt).includes(question);
  if (matches(questions.heat)) return affirmative ? 'weakCabinHeat' : 'normalCabinHeat';
  if (affirmative && matches(questions.idle)) return 'roughIdle';
}

export type KnowledgeRecord = {
  id: string; system: string; applicability: 'all' | 'combustion'; name: Localized; explanation: Localized;
  cues: Partial<Record<Cue, number>>; required?: Cue[][]; conflicts?: Cue[]; codes?: string[]; requiresCode?: boolean;
  references: Citation[]; questions: Question[];
  evidenceScope?: 'same-door';
  requiresKnownFuel?: boolean;
  vehicle?: {makes?: string[]; models?: string[]; fromYear?: number; throughYear?: number; fuels?: string[];
    engines?: string[]; drivetrains?: string[]; engineTypes?:string[]; transmissions?:string[]};
  coReported?:boolean;
};
export const knowledgeRecords: readonly KnowledgeRecord[] = [
  {
    id:'idle-loaded-powertrain-vibration',system:'engine',applicability:'combustion',
    name:text('Vibration transmitted through the powertrain mounts under load','انتقال الاهتزاز عبر قواعد مجموعة الدفع تحت الحمل'),
    explanation:text('Steady engine speed and vibration that eases in neutral support checking how vibration passes through the engine and transmission mounts. An engine running irregularity under load is still possible, and the observations alone do not prove a bad mount or transmission.',
      'ثبات دورات المحرك وخفوت الرجّة على وضع الحياد يدعمان فحص انتقال الاهتزاز عبر قواعد المحرك والقير. يظل اضطراب عمل المحرك تحت الحمل احتمالًا، وهذه الملاحظات وحدها لا تثبت تلف قاعدة أو خللًا في ناقل الحركة.'),
    required:[['idleDriveVibration'],['steadyIdleSpeed']],cues:{idleDriveVibration:6,steadyIdleSpeed:4},
    references:[sources.idleVibration],
    questions:[],
  },
  {
    id:'intake-air-metering', system:'engine', applicability:'combustion',
    name:text('Air metering or an intake air leak', 'خلل في قياس الهواء أو تسرّب في مسار السحب'),
    explanation:text('An airflow fault with lean fuel-trim codes can support checking the air path. A lean code alone can also reflect fuel delivery and does not identify a failed sensor.',
      'قد يشير خلل تدفّق الهواء مع رموز الخليط الفقير إلى مسار السحب. قد يرتبط رمز الخليط الفقير أيضًا بإمداد الوقود، ولا يحدّد حساسًا تالفًا وحده.'),
    cues:{roughIdle:3},requiresCode:true,codes:['P0101','P0171','P0174'],references:[sources.airTrim,sources.intakeLeak],questions:[questions.idle,questions.power],
  },
  {
    id:'evap-monitor', system:'emissions', applicability:'combustion',
    name:text('Evaporative emissions (EVAP) containment or purge-flow issue', 'خلل في احتواء أبخرة الوقود أو تطهيرها في نظام الانبعاثات التبخرية (EVAP)'),
    explanation:text('A vapor-monitor result identifies a monitored system. Leak and purge findings do not identify a particular cap, valve, or hose and are separate from visible liquid fuel.',
      'تحدّد نتيجة مراقبة الأبخرة النظام المعني. لا تحدّد نتيجة التسرب أو التطهير غطاءً أو صمامًا أو خرطومًا بعينه، وهي مختلفة عن تسرّب وقود سائل ظاهر.'),
    cues:{},requiresCode:true,codes:['P0441','P0442','P0455','P0456'],references:[sources.emissions],questions:[],
  },
  {
    id:'low-system-voltage', system:'electrical', applicability:'all',
    name:text('Low electrical supply voltage or a supply-path issue', 'انخفاض جهد التغذية الكهربائية أو خلل في مسارها'),
    explanation:text('A low-voltage code with slow cranking or a charging warning supports an electrical supply concern. The code cannot distinguish battery, connections, or the charging source.',
      'يدعم رمز انخفاض الجهد مع بطء الدوران أو تحذير الشحن الاشتباه في التغذية الكهربائية. لا يميّز الرمز بين البطارية أو التوصيلات أو مصدر الشحن.'),
    cues:{slowCrank:2,chargingWarning:4},requiresCode:true,codes:['P0562'],references:[sources.supplyVoltage,sources.charging],questions:[questions.crank],
  },
  {
    id:'crank-signal', system:'engine', applicability:'combustion',
    name:text('Intermittent crankshaft position signal or its circuit', 'انقطاع متقطّع في إشارة عمود المرفق أو دائرتها'),
    explanation:text('Losing engine speed or position feedback can prevent the controller from timing ignition or injection. A sensor, wiring and its signal target remain separate possibilities.', 'قد يمنع فقد إشارة سرعة المحرك أو موضعه وحدة التحكم من ضبط توقيت الإشعال أو الحقن. يبقى الحساس وأسلاكه والجزء الذي يولّد الإشارة احتمالات منفصلة.'),
    cues:{crankNoStart:3,normalCrank:1,hotRestart:2,coldRecovery:2,zeroRpm:6},
    required:[['crankNoStart','zeroRpm']],conflicts:['noCrank','rpmPresent'],codes:['P0335'],
    references:[sources.crank],questions:[questions.warm,questions.crank],
  },
  {
    id:'fuel-delivery',system:'fuel',applicability:'combustion',
    name:text('Abnormal fuel delivery or pressure during restart', 'اضطراب إمداد الوقود أو ضغطه عند إعادة التشغيل'),
    explanation:text('An engine can turn normally without starting if fuel is not delivered at the required pressure. Restart timing alone cannot identify which part of the fuel system is involved.', 'قد يدور المحرك دون أن يعمل إذا لم يصل الوقود بالضغط اللازم. توقيت عطل التشغيل وحده لا يحدّد الجزء المتأثر من نظام الوقود.'),
    cues:{crankNoStart:3,extendedCrank:4,hotRestart:3,coldRecovery:1,fuelPressure:4},
    required:[['crankNoStart','extendedCrank','fuelPressure']],conflicts:['noCrank','fuelPressureNormal'],
    references:[sources.fuel],questions:[questions.power,questions.warm,questions.crank],
  },
  {
    id:'starting-supply',system:'battery',applicability:'combustion',
    name:text('Weak battery or resistance in the starter supply', 'ضعف البطارية أو مقاومة في تغذية محرك التشغيل'),
    explanation:text('Slow or absent cranking can follow from insufficient electrical supply or excessive resistance in the starting circuit. Normal cranking weakens this explanation.', 'قد ينتج دوران المحرك البطيء أو غيابه عن ضعف التغذية الكهربائية أو مقاومة زائدة في دائرة التشغيل. دورانه بسرعته المعتادة يُضعف هذا الاحتمال.'),
    cues:{slowCrank:6,noCrank:6,flatBattery:3},required:[['slowCrank','noCrank']],conflicts:['normalCrank'],
    references:[sources.start],questions:[questions.crank],
  },
  {
    id:'charging-circuit',system:'electrical',applicability:'all',
    name:text('Low-voltage charging or supply issue', 'خلل محتمل في الشحن أو التغذية منخفضة الجهد'),
    explanation:text('A charging warning or repeated discharge warrants checking the low-voltage supply. A technician needs the vehicle’s service information to identify the charging architecture and test the correct circuit.', 'تحذير الشحن أو تكرار تفريغ البطارية يستدعي فحص التغذية منخفضة الجهد. يلزم الرجوع لمعلومات خدمة المركبة لتحديد بنية الشحن وفحص الدائرة المناسبة.'),
    cues:{chargingWarning:7,flatBattery:4},references:[sources.chargingArchitecture],questions:[questions.crank],
  },
  {
    id:'misfire-injector-compression',system:'engine',applicability:'combustion',
    name:text('Cylinder-specific fuel, electrical or compression problem', 'خلل في الوقود أو الكهرباء أو ضغط الانضغاط في أسطوانة معيّنة'),
    explanation:text('A persistent cylinder misfire can arise from fuel metering, electrical faults or loss of compression. A code that stays on the same cylinder after a swap weakens the case for the swapped part.', 'قد ينجم اختلال الاحتراق المستمر في أسطوانة عن خلل في الوقود أو الكهرباء أو فقدان الانضغاط. بقاء الرمز في الأسطوانة نفسها بعد تبديل قطعة يُضعف الاشتباه في تلك القطعة.'),
    cues:{misfire:5,roughIdle:3,coilUnchanged:6},required:[['misfire','coilUnchanged']],codes:['P0300','P0301','P0302','P0303','P0304','P0305','P0306'],
    references:[sources.misfire],questions:[questions.idle],
  },
  {
    id:'cooling-fan',system:'cooling',applicability:'combustion',
    name:text('Insufficient cooling airflow at low speed', 'ضعف تدفّق هواء التبريد عند السرعات المنخفضة'),
    explanation:text('Reduced airflow across the radiator can raise coolant temperature at low road speed. A fan, its control circuit or an airflow obstruction are distinct possibilities.', 'قد يرفع ضعف مرور الهواء عبر المشعّ حرارة سائل التبريد عند السرعات المنخفضة. تبقى المروحة ودائرة التحكم بها وانسداد مسار الهواء احتمالات منفصلة.'),
    cues:{overheating:4,trafficHeat:3,fanInactive:6},required:[['overheating'],['trafficHeat','fanInactive']],
    conflicts:['warmsSlowly'],references:[sources.cooling],questions:[questions.fan],
  },
  {
    id:'coolant-circulation',system:'cooling',applicability:'combustion',
    name:text('Reduced coolant circulation or heat rejection', 'ضعف دوران سائل التبريد أو طرح الحرارة'),
    explanation:text('A restriction, thermostat fault or pump problem can reduce cooling. The temperature report alone does not isolate which part is responsible.', 'قد يضعف التبريد بسبب انسداد أو خلل في منظّم الحرارة أو المضخّة. لا تكفي قراءة الحرارة وحدها لتحديد الجزء المسؤول.'),
    cues:{overheating:5},conflicts:['warmsSlowly'],references:[sources.cooling],questions:[questions.fan],
  },
  {
    id:'thermostat-open',system:'cooling',applicability:'combustion',
    name:text('Thermostat staying open or a temperature-reading discrepancy', 'بقاء منظّم الحرارة مفتوحًا أو اختلاف قراءة الحرارة'),
    explanation:text('A thermostat that stays open can delay warm-up. A misleading temperature reading is another possibility, so the code alone cannot identify a failed part.', 'قد يتأخّر تسخين المحرك إذا بقي منظّم الحرارة مفتوحًا. وقد تكون قراءة الحرارة غير دقيقة، لذا لا يكفي الرمز وحده لتحديد الجزء المتعطّل.'),
    cues:{warmsSlowly:7,weakCabinHeat:3},conflicts:['overheating'],codes:['P0128'],
    references:[sources.cooling],questions:[questions.heat],
  },
  {
    id:'brake-disc-variation',system:'brakes',applicability:'all',
    name:text('Brake-disc thickness variation or disc/hub runout', 'تفاوت سماكة قرص الفرامل أو انحراف القرص أو الصرّة'),
    explanation:text('Variation at the disc or its mounting surface can produce a recurring pulse under braking. Other brake and chassis causes remain possible.', 'قد ينتج نبض متكرّر أثناء الفرملة عن تفاوت في القرص أو سطح تثبيته. تبقى أسباب أخرى في الفرامل أو منظومة الهيكل ممكنة.'),
    cues:{brakeVibration:8},conflicts:['noBrakeVibration'],references:[sources.brakes],questions:[questions.brake],
  },
  {
    id:'wheel-balance',system:'steering',applicability:'all',
    name:text('Wheel or tire balance problem', 'خلل في اتزان العجلة أو الإطار'),
    explanation:text('A wheel or tire imbalance can cause vibration as the wheel turns. A speed-related pattern after tire work favors checking that system rather than assuming a brake fault.', 'قد يتسبّب عدم اتزان العجلة أو الإطار في اهتزاز أثناء دورانها. ظهور الاهتزاز عند سرعة محدّدة بعد أعمال الإطارات يرجّح هذا المسار دون افتراض خلل في الفرامل.'),
    cues:{roadVibration:6,newTyres:4,noBrakeVibration:2},required:[['roadVibration','newTyres']],
    conflicts:['roughIdle'],references:[sources.tyres],questions:[questions.tyres,questions.brake],
  },
  {
    id:'steering-assist',system:'steering',applicability:'all',
    name:text('Reduced steering assistance', 'انخفاض مساعدة التوجيه'),
    explanation:text('Loss of assistance can increase steering effort. The symptom does not establish the type of steering system or identify the failed component.', 'قد يزيد انخفاض المساعدة الجهد اللازم لتوجيه المركبة. لا يحدّد هذا العرض نوع نظام التوجيه أو المكوّن المتعطّل.'),
    cues:{heavySteering:7,steeringWarning:5},references:[sources.steering],questions:[questions.steering],
  },
  {
    id:'suspension-damping',system:'suspension',applicability:'all',
    name:text('Reduced suspension damping', 'ضعف تخميد نظام التعليق'),
    explanation:text('Repeated rebound or scalloped tread can justify checking damping. Uneven tread together with rough-road vibration also warrants comparing the tires, wheels and suspension. Neither pattern isolates a damper.',
      'يستدعي الارتداد المتكرّر أو التآكل المتعرّج فحص التخميد. واجتماع التآكل غير المنتظم مع الرجفة على طريق وعر يستدعي مقارنة الإطارات والعجلات والتعليق. لا يكفي أي نمط لتحديد ماص صدمات تالف.'),
    cues:{bounce:7,cupping:5,unevenTread:2,roughRoadVibration:2},
    references:[reviewedReferences.damping.citation,reviewedReferences.tread.citation],questions:[questions.tyres],
  },
  {
    id:'transmission-engagement',system:'transmission',applicability:'all',
    name:text('Transmission engagement or hydraulic-pressure problem', 'خلل في تعشيق ناقل الحركة أو ضغطه الهيدروليكي'),
    explanation:text('For an automatic transmission, delayed engagement can have several causes, including fluid supply, pressure or control behavior. The available evidence does not identify a particular transmission design.', 'قد يتأخّر التعشيق في ناقل حركة أوتوماتيكي بسبب التغذية بالسائل أو الضغط أو التحكم. الأدلة المتاحة لا تحدّد تصميم ناقل الحركة في هذه المركبة.'),
    cues:{delayedGear:8,afterParking:2},required:[['delayedGear']],conflicts:['fastEngagement'],
    references:[sources.gear],questions:[questions.gear],
  },
  ...extraRecords,
  ...supplementalRecords,
  ...coverageRecords,
  ...vehicleSystemRecords,
  ...differentialRecords,
];
