import type {Citation, KnowledgeRecord, Question} from './knowledge-base.js';
import type {Cue} from './knowledge-cues.js';
import {coverageProfiles,coverageReferences} from './knowledge-coverage.js';

export const knowledgeVersion = '4.0.0';
type Localized = {en:string;ar:string};
export type ReviewedReference = {
  citation:Citation;
  locator:string;
  supportedClaim:string;
  applicability:string;
  scope:'general-engineering'|'vehicle-specific-example';
  checkedOn:string;
  reviewStatus:'document checked; professional review pending';
};
export type DiagnosticProfile = {
  alternatives: readonly string[];
  operatingConditions: readonly string[];
  temporalConditions?: readonly string[];
  professionalInspection: Localized;
  safety: Localized;
  reviewedSources: readonly string[];
  reviewStatus:'document checked; professional review pending';
  version: typeof knowledgeVersion;
};
const text=(en:string,ar:string):Localized=>({en,ar});
function reference(id:string,publisher:string,title:string,url:string,locator:string,supportedClaim:string,applicability:string,scope:ReviewedReference['scope']='general-engineering'):ReviewedReference {
  return {citation:{id,publisher,title,url,scope:scope==='vehicle-specific-example'?'terminology-only':'generic'},
    locator,supportedClaim,applicability,scope,checkedOn:'2026-12-14',reviewStatus:'document checked; professional review pending'};
}
export const reviewedReferences = {
  ...Object.fromEntries(Object.values(coverageReferences).map(reference=>[reference.citation.id,reference])),
  charging:reference('p4-denso-charging','DENSO Auto Parts','Charging System Diagnosis','https://www.densoautoparts.com/charging-system-diagnosis/',
    'Before troubleshooting; Battery test; Charging system troubleshooting','Battery condition, connections and charging-path faults must be distinguished; a charging indicator alone does not identify an alternator.',
    'Conventional alternator charging systems. Use model-specific service information for limits and architecture.'),
  parked:reference('p4-mazda-discharge','Mazda via NHTSA','SA-031/24: Discharged lead-acid battery service information','https://static.nhtsa.gov/odi/tsbs/2024/MC-11009655-0001.pdf#page=7',
    'Page 7: possible root causes and discharged lead-acid battery troubleshooting','A parked discharge can arise from excessive consumption, weak battery or inadequate charging.',
    'Applicable Mazda models and low-voltage lead-acid batteries listed in the bulletin. Mechanism example only.','vehicle-specific-example'),
  ignition:reference('p4-hella-ignition','HELLA Tech World','Ignition coil testing and diagnosis','https://www.hella.com/techworld/uk/technical/car-electronics-and-electrics/check-ignition-coil/',
    'Possible causes of failure: contact fault; Symptoms','Moisture can contribute to contact resistance in ignition wiring; misfiring has multiple possible causes.',
    'Spark-ignition engines and their ignition wiring; no vehicle-specific specifications inferred.'),
  fuel:reference('p4-hella-mixture','HELLA Tech World','Fuel system: design and troubleshooting','https://www.hella.com/techworld/us/technical/car-electronics-and-electrics/mixture-formation/',
    'Fault patterns and fuel pressure sensing','Fuel delivery or pressure problems can contribute to misfire or poor running, so hesitation alone does not identify ignition.',
    'Fuel-injected combustion engines. System types and test specifications vary by vehicle.'),
  brake:reference('p4-audi-pulsation','Audi via NHTSA','46 23 50 / 2022584/12: Brake pulsation diagnostic guidelines','https://static.nhtsa.gov/odi/tsbs/2023/MC-10242946-0001.pdf#page=2',
    'Diagnostic guidelines and other common causes','Brake pulsation and vibration require comparison with wheel, tire and chassis factors before attributing a part.',
    'Audi vehicles within the bulletin. Differential example only, no assumed fitment.','vehicle-specific-example'),
  cooling:reference('p4-hella-cooling','HELLA Tech World','Cooling system check','https://www.hella.com/techworld/uk/technical/car-cooling-system/cooling-system-check/',
    'Troubleshooting: engine does not warm up; vehicle heating does not warm up; engine overheats',
    'Actual engine temperature and coolant circulation must be separated from cabin-heater flow, valve or air blending problems.',
    'Liquid-cooled engines and coolant-fed cabin heaters. Other heating architectures require matching service information.'),
  ac:reference('p4-hella-air-conditioning','HELLA Tech World','Car air-conditioning','https://www.hella.com/techworld/uk/technical/car-air-conditioning/car-air-conditioning/',
    'Checking the air conditioning system; outlet temperature and blower/air path',
    'Airflow at the vents and outlet temperature are different observations; measure against model-specific conditions during professional checks.',
    'Automotive A/C systems. Refrigerant, quantities and service procedures depend on the vehicle.'),
  damping:reference('p4-monroe-inspection','Monroe','How to Conduct a Shock or Strut Inspection','https://www.monroe.com/technical-resources/tech-tips/how-to-conduct-a-shock-strut-inspection.html',
    'Assessing the vehicle; tire wear and visible condition','Cupping and uneven tread wear warrant examining ride-control parts along with the tires. They are not proof of a failed damper.',
    'Passenger-vehicle ride control; wear patterns have multiple causes.'),
  tread:reference('p4-monroe-tread','Monroe','Why Do Tires Wear Unevenly?','https://www.monroe.com/technical-resources/shocks-101/why-do-tires-wear-unevenly.html',
    'Tire pressure, alignment and shock/strut wear','Uneven wear has tire pressure, alignment and ride-control explanations. The pattern and operating conditions narrow the differential.',
    'General tire and suspension inspection; do not infer exact wear type from a colloquial description.'),
  tires:reference('p4-nhtsa-tirewise','NHTSA','TireWise: Tires','https://www.nhtsa.gov/vehicle-safety/tires',
    'Tire maintenance: pressure, balance and alignment','Pressure, balance and alignment affect tire condition and vehicle handling. Pressure targets are vehicle-specific.',
    'Passenger vehicles covered by vehicle tire information labels; no pressure values assumed.'),
  steering:reference('p4-nhtsa-assist','Tesla via NHTSA','Recall 22V-818: Loss of Power Steering Assist','https://static.nhtsa.gov/odi/rcl/2022/RCAK-22V818-4620.pdf#page=1',
    'Problem description and consequence','Loss of assist can increase steering effort, especially at lower speeds.',
    'Certain 2017–2021 Tesla Model S/X only. Illustrates effort change, not an applicable recall for other vehicles.','vehicle-specific-example'),
  emissions:reference('p4-gm-diesel-differential','GM via NHTSA','15-NA-084: Diesel drivability diagnostic tips','https://static.nhtsa.gov/odi/tsbs/2015/SB-10074312-0699.pdf#page=1',
    'Vehicle applicability and condition','Poor acceleration overlaps intake, boost and particulate-filter-related findings. DTC families distinguish monitored conditions, not failed parts.',
    '2014–2015 Chevrolet Cruze 2.0 L LUZ. The repair and vehicle-specific diagnosis are not generalized.','vehicle-specific-example'),
  transmission:reference('p4-gm-engagement','GM via NHTSA','16-NA-014: Delayed engagement after sitting','https://static.nhtsa.gov/odi/tsbs/2016/MC-10137951-9999.pdf#page=2',
    'Condition; first engagement after the vehicle has been parked','First engagement after sitting and recurring delayed engagement are useful distinctions for inspection.',
    'Vehicles and transmission families specified in the bulletin; timing pattern example only.','vehicle-specific-example'),
  door:reference('p4-stellantis-window-observation','Stellantis via NHTSA','STAR case S2108000186: Power windows do not operate','https://static.nhtsa.gov/odi/tsbs/2021/MC-10219932-9999.pdf#page=1',
    'Symptom and technician observation','Window operation can be investigated along the controller and involved harness; a reported symptom alone does not identify the connector or module.',
    'Prior case communication with its own application. No model applicability or warranty action inferred.','vehicle-specific-example'),
  ajar:reference('p4-ford-door-ajar','Ford via NHTSA','SSM 51318: Door ajar warning lamp or high door closing efforts','https://static.nhtsa.gov/odi/tsbs/2023/MC-10230954-0001.pdf#page=1',
    'Conditions and verification','An ajar indication calls for verifying physical closure as well as the signal before isolating a part.',
    '2020–2022 Escape/Corsair only. This is a distinction for intake questions, not a generalized repair.','vehicle-specific-example'),
  wiper:reference('p4-nhtsa-wiper-park','NHTSA ODI','EA17-001: Windshield wiper motor failure','https://static.nhtsa.gov/odi/inv/2017/INCLA-EA17001-3206.PDF#page=3',
    'Page 3: park feedback and abnormal stopping position','Parking-position behavior can be investigated separately from the commanded sweep; incorrect position can have more than one cause.',
    '2015–2016 Freightliner Cascadia investigation. Pattern used as an example, not a universal component diagnosis.','vehicle-specific-example'),
  infotainment:reference('p4-nissan-av-triage','Nissan via NHTSA','NTB23-018C: Software update for infotainment issues','https://static.nhtsa.gov/odi/tsbs/2023/MC-10235775-0001.pdf#page=1',
    'Page 1: service information and IMPORTANT distinction','A stability problem can require distinguishing software and hardware before choosing a service procedure.',
    'Nissan vehicles and version tables listed in the bulletin only. No generalized firmware or power-supply diagnosis.','vehicle-specific-example'),
};

const refs=reviewedReferences;
const q=(id:string,en:string,ar:string,...answeredBy:Cue[]):Question=>({id,prompt:text(en,ar),answeredBy});
const bath=q('p4-battery-event','Did a charging warning also appear with the engine running?','هل ظهر أيضًا تحذير الشحن أثناء عمل المحرك؟','chargingWarning');
const suspension=q('p4-suspension-contrast','From what you already noticed, does the car keep bouncing after a bump, or does it shake at a certain speed on smooth roads?','مما لاحظته سابقًا، هل تستمر المركبة في الارتداد بعد المطب، أم تظهر الرجفة عند سرعة معينة على طريق مستوٍ؟','bounce','roadVibration');
const ignition=q('p4-ignition-moisture','From what you already noticed, does the hesitation occur only in damp weather, or also when dry under load?','من ملاحظاتك السابقة، هل يحدث التقطيع في الجو الرطب فقط، أم يحدث أيضًا مع التسارع في الجو الجاف؟','ignitionFault');
const loadBehavior=q('p4-load-behavior','When power drops under load, does the engine stumble or keep running smoothly?',
  'لما يضعف العزم تحت الحمل، هل المحرك بيقطّع ولا بيضل شغّال بسلاسة؟','ignitionFault');
const wiper=q('p4-wiper-sweep','From what you already observed, did the wipers move normally at the selected speeds and only stop in the wrong place when switched off?','مما لاحظته سابقًا، هل كانت الماسحات تتحرك طبيعيًا على السرعات المختارة وتتوقف في موضع خاطئ فقط بعد إطفائها؟','wiperSweepNormal');
const door=q('p4-door-shared','Did another electrical function on the same door also cut out as the door moved, or was it only the window?','هل لاحظت أن وظيفة كهربائية ثانية في الباب نفسه تنقطع مع حركة الباب، أم كان الانقطاع في الشباك وحده؟','doorElectricalCompanion');
const ajar=q('p4-door-ajar','Was the observed problem a door that could not physically latch, or a warning that persisted after the door was securely closed?','هل تعذّر إقفال الباب فعليًا، أم استمر التحذير بعد إغلاقه بإحكام؟');
const infotainment=q('p4-display-reset','From what you already observed, does the display restart only with a particular phone or connection, or also with no phone connected?','مما لاحظته سابقًا، هل تعيد الشاشة التشغيل مع هاتف أو اتصال معين فقط، أم يحدث ذلك أيضًا دون اتصال هاتف؟');

export const observationQuestions:readonly {cue:Cue;question:Question;source:ReviewedReference}[]=[
  {cue:'fuelStarve',question:loadBehavior,source:refs.fuel},
  {cue:'doorAjarIndicator',question:ajar,source:refs.ajar},
  {cue:'wiperParkAnomaly',question:wiper,source:refs.wiper},
  {cue:'doorWindowIntermittent',question:door,source:refs.door},
  {cue:'infotainmentReset',question:infotainment,source:refs.infotainment},
];

const professional=(alternatives:readonly string[],operatingConditions:readonly string[],sources:readonly ReviewedReference[],en:string,ar:string,
  safety:Localized=text('Existing safety triage has priority. Professional confirmation is needed.','فرز السلامة القائم له الأولوية. يلزم تأكيد مهني.'),temporalConditions?:readonly string[]):DiagnosticProfile=>({
    alternatives,operatingConditions,temporalConditions,professionalInspection:text(en,ar),safety,
    reviewedSources:sources.map(ref=>ref.citation.id),version:knowledgeVersion,reviewStatus:'document checked; professional review pending',
  });
export const diagnosticProfiles:Readonly<Record<string,DiagnosticProfile>>={
  ...coverageProfiles,
  'battery-discharge':professional(['charging-circuit','starting-supply'],['parked versus running'],[refs.parked,refs.charging],
    'Ask a technician to distinguish battery health, parked electrical draw and recharge capability.','اطلب من الفني التمييز بين صحة البطارية واستهلاك التيار أثناء الوقوف وقدرة الشحن.',undefined,['after sitting versus during use']),
  'charging-circuit':professional(['battery-discharge','low-system-voltage'],['charging indication while running'],[],
    'Have the technician check supply and ground paths, battery condition and the vehicle charging architecture.','يفحص الفني مسارات التغذية والأرضي وحالة البطارية وبنية نظام الشحن.'),
  'ignition-circuit':professional(['fuel-delivery','ignition-load-pattern','misfire-injector-compression'],['spark ignition; under load versus at idle'],[refs.ignition,refs.fuel],
    'Compare cylinder-specific ignition and fuel evidence before identifying a component.','قارن لدى الفني أدلة الإشعال والوقود للأسطوانة قبل تحديد مكوّن.'),
  'fuel-delivery':professional(['crank-signal','ignition-circuit'],['cranking versus running; pressure evidence versus speed-signal evidence'],[refs.fuel],
    'Have a technician correlate prior pressure findings, engine-speed signal and symptom timing.','يربط الفني قياس الضغط السابق وإشارة سرعة المحرك بتوقيت ظهور العَرَض.'),
  'crank-signal':professional(['fuel-delivery','starting-supply'],['cranking; engine-speed evidence'],[refs.fuel],
    'Compare documented engine-speed and fuel-pressure evidence from the failed attempt.','يقارن الفني أدلة سرعة المحرك وضغط الوقود من المحاولة الفاشلة.'),
  'brake-disc-variation':professional(['wheel-balance','suspension-damping'],['braking versus steady road speed'],[refs.brake],
    'Have brakes, wheel mounting and chassis checked before attributing pulsation to a disc.','يفحص الفني الفرامل وتثبيت العجلات وأجزاء الهيكل قبل نسبة الرجفة إلى قرص.'),
  'wheel-balance':professional(['brake-disc-variation','suspension-damping'],['speed-specific vibration on smooth road'],[refs.tires,refs.tread],
    'Have the tire/wheel condition, balance and wear pattern inspected alongside suspension when appropriate.','يفحص الفني وضع الإطار والعجلة والاتزان ونمط التآكل مع التعليق عند اللزوم.'),
  'suspension-damping':professional(['wheel-balance','brake-disc-variation'],['repeated rebound after impact versus vibration at steady speed'],[refs.damping,refs.tread],
    'Compare the tread wear pattern and wheel state with shock, strut and mounting condition.','يقارن الفني شكل تآكل المداس وحالة العجلة بحالة المساعدات ونقاط تثبيتها.'),
  'cooling-fan':professional(['coolant-circulation','thermostat-open'],['stationary, low-speed and moving temperature trends'],[refs.cooling],
    'Check the low-speed cooling airflow and verify the coolant temperature indication.','يفحص الفني تدفق هواء التبريد عند السرعات المنخفضة ويتحقق من قراءة حرارة السائل.'),
  'coolant-circulation':professional(['cooling-fan','thermostat-open'],['engine thermal trend versus cabin heater output'],[refs.cooling],
    'Have the indicated temperature and coolant circulation evaluated with the vehicle procedure.','يتحقق الفني من قراءة الحرارة ودوران سائل التبريد وفق إجراء المركبة.'),
  'thermostat-open':professional(['cooling-fan','cabin-heat-output'],['slow engine warm-up versus normal coolant temperature'],[refs.cooling],
    'Distinguish true slow warm-up from a temperature-reading error or a cabin-only heat complaint.','يميّز الفني تأخر سخونة المحرك عن خطأ القراءة أو مشكلة تدفئة المقصورة وحدها.'),
  'steering-assist':professional(['wheel-balance','suspension-damping'],['effort versus vibration; steering-system indicator versus tire evidence'],[refs.steering,refs.tires],
    'Check assist and its warning history, and compare tire pressure and condition to vehicle specifications.','يفحص الفني المؤازرة وسجل تحذيرها وحالة الإطارات وضغطها وفق مواصفات المركبة.'),
  'ac-cooling':professional(['hvac-airflow','cabin-heat-output'],['normal airflow with warm outlet temperature'],[refs.ac],
    'Compare vent volume and temperature; diagnose refrigerant circuit and air blending only as applicable.','يقارن الفني تدفق الهواء بحرارة خروجه، ويفحص دورة التبريد وخلط الهواء بحسب التجهيز.'),
  'hvac-airflow':professional(['ac-cooling','cabin-heat-output'],['weak volume versus normal volume and wrong temperature'],[refs.ac],
    'Inspect blower operation and air path when vent volume is low.','يفحص الفني تشغيل المروحة ومسار الهواء عند ضعف تدفق الفتحات.'),
  'transmission-engagement':professional(['gear-range','transmission-speed-signal'],['direction and first versus subsequent gear engagement'],[refs.transmission],
    'Document the affected direction and duration after parking; have the actual transmission system identified.','وثّق الاتجاه والمدة بعد الوقوف، وليحدد الفني منظومة الناقل الفعلية.'),
  'boost-underperformance':professional(['egr-flow','dpf-efficiency','fuel-delivery'],['poor acceleration and recorded monitored condition'],[refs.emissions],
    'Correlate boost, intake and aftertreatment evidence on the actual vehicle.','يربط الفني أدلة ضغط الشحن والسحب ومعالجة العادم على المركبة المعنية.'),
  'dpf-efficiency':professional(['egr-flow','boost-underperformance'],['confirmed diesel applicability; code alone is system evidence'],[refs.emissions],
    'Verify recorded aftertreatment data and applicable diesel configuration.','يتحقق الفني من بيانات معالجة العادم المسجلة وتجهيز الديزل.'),
  'egr-flow':professional(['dpf-efficiency','boost-underperformance'],['flow code with or without change in power'],[refs.emissions],
    'Determine whether the code applies to flow, sensing, intake or an associated system.','يحدد الفني إن كانت القراءة مرتبطة بالتدفق أو القياس أو السحب أو منظومة مرتبطة.'),
  'ignition-load-pattern':professional(['fuel-delivery','ignition-circuit'],['spark ignition; load and damp-weather association'],[refs.ignition,refs.fuel],
    'Have a technician compare the insulation and connector condition with fuel and cylinder evidence.','يفحص الفني العزل والوصلات ويقارنها بأدلة الوقود والأسطوانة.'),
  'cabin-heat-output':professional(['thermostat-open','hvac-airflow'],['normal engine temperature and weak cabin heat'],[refs.cooling],
    'Check heater flow and temperature blending where applicable to the installed HVAC system.','يفحص الفني تدفق دائرة التدفئة وخلط الهواء بحسب تجهيز المركبة.'),
  'wiper-return-control':professional([],['normal sweep at selected speeds; return-to-park issue'],[refs.wiper],
    'Have park position feedback, linkage and controller command evaluated for the vehicle.','يفحص الفني إشارة موضع التوقف والوصلات وأمر وحدة التحكم وفق المركبة.',
    text('Never ask the driver to reproduce a visibility problem while driving.','لا تطلب من السائق إعادة إظهار مشكلة الرؤية أثناء القيادة.')),
  'door-shared-circuit':professional([],['multiple accessories on the same moving door'],[refs.door],
    'Have a technician compare the shared supplies and connections with the individual circuits.','يقارن الفني التغذية والوصلات المشتركة بالدوائر المنفردة لكل وظيفة.'),
};

export const supplementalRecords:readonly KnowledgeRecord[]=[
  {
    id:'ignition-load-pattern',system:'engine',applicability:'combustion',
    name:text('Intermittent spark-ignition path in damp weather or under load','تقطّع محتمل في مسار الإشعال مع الرطوبة أو تحت الحمل'),
    explanation:text('Repeatable engine hesitation in damp weather or misfire under load can justify checking ignition insulation and connectors. Neither pattern isolates a failed coil. Fuel and other cylinder faults remain possible.',
      'قد يبرّر تكرار التقطيع في الرطوبة أو تحت الحمل فحص عزل الإشعال ووصلاته. لا يحدّد أي من النمطين ملفًا تالفًا. تبقى أسباب الوقود والأسطوانة محتملة.'),
    cues:{ignitionFault:5,ignitionMoisture:4},required:[['ignitionFault','ignitionMoisture']],
    conflicts:['coilUnchanged'],vehicle:{fuels:['PETROL','GASOLINE','HYBRID','PHEV']},requiresKnownFuel:true,references:[refs.ignition.citation,refs.fuel.citation],
    questions:[ignition],
  },
  {
    id:'cabin-heat-output',system:'air-conditioning',applicability:'combustion',
    name:text('Cabin heater heat delivery or air-mix control','خلل محتمل في نقل حرارة المدفأة أو خلط الهواء'),
    explanation:text('Weak cabin heat despite a normal engine temperature can involve heater flow or air blending. The pattern does not identify a heater core or actuator.',
      'قد يرتبط ضعف تدفئة المقصورة رغم حرارة المحرك المعتادة بتدفق المدفأة أو خلط الهواء. لا يحدد هذا النمط المبادل الحراري أو المشغّل.'),
    cues:{weakCabinHeat:5,engineTempNormal:5},required:[['weakCabinHeat'],['engineTempNormal']],conflicts:['warmsSlowly','weakAirflow'],
    references:[refs.cooling.citation],questions:[q('p4-cabin-volume','Is vent airflow normal, or has its volume also fallen?','هل تدفق الهواء من الفتحات طبيعي، أم إن كميته انخفضت أيضًا؟','weakAirflow')],
  },
  {
    id:'wiper-return-control',system:'electrical',applicability:'all',
    name:text('Wiper return-to-park control or position problem','خلل محتمل في تحكم الماسحات أو موضع توقفها'),
    explanation:text('Normal powered sweep with an abnormal stop after switch-off narrows inspection to park feedback, linkage or control. The motor itself is not confirmed faulty.',
      'الحركة الطبيعية على السرعات مع توقف في مكان خاطئ بعد الإطفاء تضيق الفحص إلى إشارة الموضع أو الوصلات أو التحكم. لا تحدد أن المحرك تالف.'),
    cues:{wiperParkAnomaly:6,wiperSweepNormal:4},required:[['wiperParkAnomaly'],['wiperSweepNormal']],
    references:[refs.wiper.citation],questions:[wiper],
  },
  {
    id:'door-shared-circuit',system:'electrical',applicability:'all',
    name:text('Intermittent shared door electrical path','انقطاع متقطع محتمل في مسار كهرباء مشترك للباب'),
    explanation:text('When the window and another electrical accessory on the same door both cut out as the door moves, a shared connector, supply or return path warrants inspection alongside the module and individual circuits.',
      'إذا انقطع الشباك وملحق كهربائي آخر في الباب نفسه أثناء حركته، يستحق الموصل أو مسار التغذية أو الرجوع المشترك الفحص مع الوحدة والدوائر المنفردة.'),
    cues:{doorWindowIntermittent:5,doorElectricalCompanion:5},required:[['doorWindowIntermittent'],['doorElectricalCompanion']],
    evidenceScope:'same-door',
    references:[refs.door.citation],questions:[door],
  },
];

export function reviewedQuestions(record:KnowledgeRecord):readonly Question[] {
  switch(record.id){
    case 'battery-discharge': return [bath,...record.questions];
    case 'suspension-damping': return [suspension,...record.questions];
    default: return record.questions;
  }
}
