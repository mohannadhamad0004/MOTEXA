import type {Citation,CodeEntry,KnowledgeRecord,Question} from './knowledge-base.js';
import type {Cue} from './knowledge-cues.js';

type Text=readonly [en:string,ar:string];
const text=([en,ar]:Text)=>({en,ar});
const reference=(id:string,publisher:string,title:string,url:string):Citation=>({id,publisher,title,url,scope:'generic'});
export const differentialSources={
  cooling:reference('diff-hella-cooling','HELLA','Cooling system checks','https://www.hella.com/techworld/en/technical/car-cooling-system/cooling-system-check/'),
  thermal:reference('diff-hella-thermal','HELLA','Vehicle thermal management','https://www.hella.com/techworld/en/technical/car-cooling-system/'),
  conditioning:reference('diff-hella-air','HELLA','Air conditioning: system and troubleshooting','https://www.hella.com/techworld/en/technical/car-air-conditioning/car-air-conditioning/'),
  boost:reference('diff-garrett','Garrett Motion','Turbocharger system diagnostics','https://www.garrettmotion.com/turbo-replacement/turbo-diagnostics/'),
  ignition:reference('diff-hella-ignition','HELLA','Checking the ignition coil','https://www.hella.com/techworld/en/technical/car-electronics-and-electrics/check-ignition-coil/'),
  fuel:reference('diff-delphi-fuel','Delphi','Fuel supply and difficult starting','https://www.delphiautoparts.com/products-technologies/gasoline-fuel-systems/fuel-management-system/fuel-modules-and-pumps/hard-or-non-start-problems-due-to-fuel-injection-system'),
  clutch:reference('diff-zf-clutch','ZF Aftermarket','Clutch slipping: causes and diagnosis','https://aftermarket.zf.com/en/aftermarket-portal/for-workshops/useful-tips/clutches/clutch-slipping/'),
  shifting:reference('diff-zf-shifts','ZF Aftermarket','Transmission service and diagnosis','https://aftermarket.zf.com/us/aftermarket-portal/our-portfolio/passenger-cars/products/transmissions/'),
  brakes:reference('diff-hella-brakes','HELLA','Diagnosing brake problems','https://www.hella.com/techworld/en/technical/brakes/diagnosing-brake-problems/'),
  tire:reference('diff-nhtsa-tire','NHTSA','TireWise: wear, balance and alignment','https://www.nhtsa.gov/vehicle-safety/tires'),
  suspension:reference('diff-monroe','Monroe','Signs of worn shocks and struts','https://www.monroe.com/technical-resources/shocks-101/symptoms-worn-shock-struts.html'),
  charging:reference('diff-denso-charging','DENSO','Charging circuit and alternator checks','https://www.denso-am.eu/news/denso-techtip-diagnosing-alternator-faults-the-right-way'),
  network:reference('diff-hella-network','HELLA','Vehicle diagnostic functions and bus faults','https://www.hella.com/techworld/au/technical/adas/'),
  ev:reference('diff-nhtsa-ev','NHTSA','Electric and hybrid vehicle components and safety','https://www.nhtsa.gov/vehicle-safety/electric-and-hybrid-vehicles'),
  range:reference('diff-afdc-range','U.S. Department of Energy','Electric vehicle range and operating conditions','https://afdc.energy.gov/vehicles/electric-basics-ev'),
  egr:reference('diff-hella-egr','HELLA','Exhaust gas recirculation','https://www.hella.com/techworld/uk/technical/car-electronics-and-electrics/exhaust-gas-recirculation/'),
  dpf:reference('diff-epa-dpf','EPA','Diesel particulate filter operation and maintenance','https://www.epa.gov/sites/default/files/2016-03/documents/420f10027.pdf#page=1'),
  dpfTrips:{...reference('diff-ford-dpf-trips','Ford','Owner manual: trip conditions and particulate-filter operation','https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/CG3833en-202108-20220131091737.pdf#page=212'),scope:'terminology-only'} as const,
  wheelBearing:reference('diff-skf-wheel-hub','SKF','Wheel hub bearing noise and diagnosis','https://cdn.skfmediahub.skf.com/api/public/0901d1968019eb1e/pdf_preview_medium/0901d1968019eb1e_pdf_preview_medium.pdf#page=1'),
  steeringJoints:reference('diff-delphi-steering','Delphi','Steering and suspension symptom assessment','https://www.delphiautoparts.com/products-technologies/braking-steering-suspension/steering-suspension/chassis/steering-tie-rod-ends-and-inner-tie-rods/symptoms-of-bad-steering-and-suspension'),
  cvtCodes:{...reference('diff-gm-cvt-dtc','GM via NHTSA','21-NA-003: CVT pressure monitor terminology','https://static.nhtsa.gov/odi/tsbs/2024/MC-10251351-0001.pdf#page=1'),scope:'terminology-only'} as const,
  networkCodes:{...reference('diff-subaru-network-dtc','Subaru via NHTSA','Control module communication terms','https://static.nhtsa.gov/odi/tsbs/2013/MC-10065771-3639.pdf#page=115'),scope:'terminology-only'} as const,
  hvIsolation:{...reference('diff-subaru-hv-isolation','Subaru via NHTSA','Hybrid training: P0AA6 isolation terminology','https://static.nhtsa.gov/odi/tsbs/2013/MC-10233062-9999.pdf#page=125'),scope:'terminology-only'} as const,
  toyotaPack:{...reference('diff-toyota-battery-monitor','Toyota via NHTSA','T-SB-0013-14 Rev1: Prius battery cooling example','https://static.nhtsa.gov/odi/tsbs/2015/SB-10055380-1736.pdf#page=1'),scope:'terminology-only'} as const,
};
const meaning=(citation:Citation,en:string,ar:string):CodeEntry=>({citation,meaning:{en,ar}});
export const differentialCodes:Record<string,CodeEntry>={
  P0746:meaning(differentialSources.cvtCodes,'Pressure-control solenoid 1: performance or stuck off.','أداء صمام التحكم بالضغط 1 غير مطابق أو الصمام عالق بحالة الإيقاف.'),
  P0776:meaning(differentialSources.cvtCodes,'Pressure-control solenoid 2: performance or stuck off.','أداء صمام التحكم بالضغط 2 غير مطابق أو الصمام عالق بحالة الإيقاف.'),
  P0841:meaning(differentialSources.cvtCodes,'The first transmission fluid pressure signal is outside the expected operating range.','إشارة ضغط سائل ناقل الحركة الأولى خارج نطاق الأداء المتوقع.'),
  P0846:meaning(differentialSources.cvtCodes,'The second transmission fluid pressure signal did not meet its performance check.','إشارة ضغط سائل ناقل الحركة الثانية لم تجتز فحص الأداء.'),
  P0961:meaning(differentialSources.cvtCodes,'Pressure-control solenoid 1 circuit performance fault.','خلل أداء دائرة صمام التحكم بالضغط 1.'),
  P0965:meaning(differentialSources.cvtCodes,'Pressure-control solenoid 2 circuit performance fault.','خلل أداء دائرة صمام التحكم بالضغط 2.'),
  U0073:meaning(differentialSources.networkCodes,'A vehicle communication bus reported being offline.','إحدى شبكات اتصالات المركبة خرجت من الخدمة.'),
  U0131:meaning(differentialSources.networkCodes,'Communication with the power steering controller was lost.','فُقد الاتصال بوحدة مؤازرة التوجيه.'),
  U0140:meaning(differentialSources.networkCodes,'Communication with the body controller was lost.','فُقد الاتصال بوحدة التحكم بهيكل المركبة.'),
  U0151:meaning(differentialSources.networkCodes,'Communication with the restraint controller was lost.','فُقد الاتصال بوحدة أنظمة الحماية والوسائد.'),
  U0164:meaning(differentialSources.networkCodes,'Communication with the climate controller was lost.','فُقد الاتصال بوحدة التحكم بالتكييف والتدفئة.'),
  P0AA6:meaning(differentialSources.hvIsolation,'A high-voltage system isolation fault was recorded.','رُصد خلل في عزل منظومة الجهد العالي.'),
  P0A80:meaning(differentialSources.toyotaPack,'The traction battery monitoring system recorded a pack performance concern.','رصدت مراقبة بطارية الدفع مشكلة في أداء الحزمة.'),
};

type Item={
  id:string;system:string;name:Text;reason:Text;sources:(keyof typeof differentialSources)[];
  required:Cue[][];conflicts?:Cue[];codes?:string[];vehicle?:KnowledgeRecord['vehicle'];
  combustion?:boolean;knownFuel?:boolean;coReported?:boolean;requiresCode?:boolean;
  question:{prompt:Text;answeredBy:Cue[]};
};
const combustionFuels={fuels:['PETROL','GASOLINE','HYBRID','PHEV','HEV']};
const diesel={fuels:['DIESEL']};
const plugIn={fuels:['PHEV','ELECTRIC','BEV','EV']};
const electrified={fuels:[...plugIn.fuels,'HYBRID','HEV']};
const question=(en:string,ar:string,...answeredBy:Cue[])=>({prompt:[en,ar] as const,answeredBy});
const items:Item[]=[
  {
    id:'cvt-pressure-feedback-differential',system:'transmission',vehicle:{transmissions:['CVT']},
    name:['CVT pressure measurement or control discrepancy','اختلاف بقياس أو تحكم ضغط ناقل CVT'],
    reason:['These monitored pressure codes support comparing the pressure signal, electrical supply and transmission control before choosing a component. Bulletin procedures apply only to the listed gearbox and production range.',
      'رموز مراقبة الضغط بتدعم مقارنة الإشارة وتغذية الحساس والتحكم بالناقل قبل تحديد قطعة. إجراءات أي نشرة إلها نطاق ناقل وإنتاج محدد.'],
    sources:['cvtCodes','shifting'],required:[['shiftJolt','drivelineSlip']],codes:['P0841','P0846','P0961','P0965'],
    requiresCode:true,
    question:question('Did the pressure code appear with delayed engagement, reduced pull, or no perceptible symptom?','ظهر رمز الضغط مع تأخر تعشيق، ضعف سحب، ولا بدون عَرَض واضح؟','delayedGear','powerLoss'),
  },
  {
    id:'steering-controller-communication',system:'steering',
    name:['Steering control module communication needs review','اتصال وحدة مؤازرة التوجيه يحتاج فحصًا'],
    reason:['A recorded communication interruption can involve the affected controller, low-voltage supply or network. It does not confirm which component failed. A change in steering control requires separate urgent assessment.',
      'انقطاع الاتصال المسجّل ممكن يتعلق بالوحدة أو التغذية أو الشبكة. الرمز ما بيثبت أي قطعة تعطلت. تغيّر التحكم بالتوجيه يحتاج تقييم عاجل مستقّل.'],
    sources:['networkCodes','network'],required:[['moduleCommunication']],codes:['U0131'],requiresCode:true,
    question:question('Was there a steering warning or any increase in the effort needed to turn?','ظهر تحذير للمقود أو اضطررت تلف بقوة أكبر؟'),
  },
  {
    id:'restraints-controller-communication',system:'restraints',
    name:['Restraint controller communication needs review','اتصال وحدة أنظمة الحماية يحتاج فحصًا'],
    reason:['Loss of communication with the restraint system warrants professional diagnosis. Do not handle restraint wiring or assume the airbags and pretensioners are available.',
      'انقطاع الاتصال بنظام الحماية يستدعي فحص مختص. لا تعبث بأسلاكه ولا تفترض إن الوسائد وشدّادات الأحزمة متاحة.'],
    sources:['networkCodes','network'],required:[['moduleCommunication']],codes:['U0151'],requiresCode:true,
    question:question('Does the SRS warning remain after the startup self-check?','هل تحذير SRS ضل مضوي بعد فحص التشغيل؟','restraintWarning'),
  },
  {
    id:'high-voltage-isolation-specialist',system:'electric-drive',vehicle:electrified,knownFuel:true,
    name:['High-voltage isolation needs qualified inspection','عزل منظومة الجهد العالي يحتاج فحص مختص'],
    reason:['An isolation code covers more than the battery pack. Follow the vehicle warning and contact an EV-qualified workshop or recovery provider. Do not charge, open, or check high-voltage equipment yourself when an isolation fault is active.',
      'رمز العزل ممكن يتعلق بأكثر من حزمة البطارية. اتبع تحذير المركبة واتصل بمختص كهربائي أو مساعدة طريق. أثناء استمرار عطل العزل، لا تشحن ولا تفتح أو تفحص تجهيزات الجهد العالي بنفسك.'],
    sources:['hvIsolation','ev'],required:[['electricDriveWarning','thermalWarning']],codes:['P0AA6'],requiresCode:true,
    question:question('What exact warning accompanied the isolation code, and is the vehicle already parked?','شو نص التحذير اللي رافق رمز العزل، وهل المركبة واقفة حاليًا؟'),
  },
  {
    id:'prius-battery-cooling-screen',system:'electric-drive',
    vehicle:{fuels:['HYBRID','HEV'],makes:['Toyota','تويوتا'],models:['Prius','بريوس'],fromYear:2013,throughYear:2015},
    knownFuel:true,
    name:['Prius battery cooling is a bulletin comparison','تبريد بطارية بريوس احتمال مذكور في نشرة'],
    reason:['A US-market Toyota bulletin for certain Prius vehicles links this code to battery cooling restrictions in some cases. A technician should verify VIN, market and battery measurements before applying the bulletin or recommending a pack.',
      'نشرة Toyota للسوق الأمريكي تربط الرمز بتقييد تبريد البطارية في بعض سيارات بريوس. المختص لازم يتحقق من رقم الهيكل والسوق والقراءات قبل تطبيق النشرة أو اقتراح حزمة.'],
    sources:['toyotaPack','ev'],required:[['thermalWarning']],codes:['P0A80'],requiresCode:true,
    question:question('Did the displayed warning include a temperature or hybrid-system message?','هل ظهر تحذير حرارة أو رسالة للنظام الهجين؟','thermalWarning'),
  },
  {
    id:'load-ignition-or-mixture',system:'engine',combustion:true,vehicle:combustionFuels,knownFuel:true,
    name:['Spark or mixture disturbance under load','تقطيع إشعال أو خليط تحت الحمل'],
    reason:['A stumble under throttle with reduced pull supports comparing spark and mixture delivery under load. Evidence is insufficient to choose a coil, injector or sensor.',
      'التقطيع مع الدعس وضعف السحب يدعمان مقارنة الإشعال وتغذية الخليط تحت الحمل. ما في دليل يكفي لتحديد كويل أو بخاخ أو حساس.'],
    sources:['ignition','fuel'],required:[['throttleStumble','loadStumble'],['powerLoss','ignitionLoad','ignitionFault']],conflicts:['drivelineSlip'],coReported:true,
    question:question('Does it stumble at idle too, or only after you press the accelerator?','بتبرجل وهي واقفة كمان، ولا بس لما تدعس؟','roughIdle'),
  },
  {
    id:'cold-start-combustion-imbalance',system:'engine',combustion:true,vehicle:combustionFuels,knownFuel:true,
    name:['Cold-start combustion imbalance','عدم انتظام الاحتراق عند التشغيل البارد'],
    reason:['Rough operation specifically after starting cold can involve ignition, fueling or air metering. Its duration, and whether it persists when warm, help separate these possibilities.',
      'البرجلة بعد التشغيل البارد ممكن تتعلق بالإشعال أو الوقود أو قياس الهواء. مدة العرض واستمراره بعد الإحماء بيساعدوا في التمييز بينها.'],
    sources:['ignition','fuel'],required:[['coldRoughRunning']],conflicts:['drivelineSlip'],
    question:question('From what you noticed, how long does it take to smooth out after a cold start?','من اللي لاحظته، بعد قدّيش بيرجع المحرك يشتغل بسلاسة بعد التشغيل البارد؟'),
  },
  {
    id:'diesel-cold-combustion-assessment',system:'engine',combustion:true,vehicle:diesel,knownFuel:true,
    name:['Diesel cold combustion or fuel delivery','احتراق الديزل البارد أو إمداد الوقود'],
    reason:['Repeated rough cold starts with pale exhaust warrant comparison of preheating, injection and compression. Persistent smoke or coolant loss needs a broader inspection.',
      'صعوبة التشغيل البارد المتكررة مع دخان فاتح تستدعي مقارنة التسخين الأولي والحقن والضغط. الدخان المستمر أو نقص سائل التبريد يحتاج فحصًا أوسع.'],
    sources:['fuel','cooling'],required:[['coldRoughRunning','extendedCrank'],['dieselColdSmoke']],coReported:true,
    question:question('Does the pale exhaust clear once the engine smooths out?','هل بيختفي الدخان الفاتح لما ينتظم شغل المحرك؟'),
  },
  {
    id:'boost-air-path-under-load',system:'engine',combustion:true,vehicle:{engineTypes:['TURBO']},
    name:['Boost-air delivery or control under load','إمداد هواء التيربو أو تحكمه تحت الحمل'],
    reason:['An unusual load-dependent hiss together with weak pull supports checking the boost air path on a confirmed turbo engine. Exhaust restrictions and fueling can also affect boost.',
      'صفير أو فحيح مع ضعف السحب تحت الحمل يدعم فحص مسار هواء الشحن بمحرك تيربو مؤكد. تقييد العادم ومشاكل الوقود ممكن يأثروا على ضغط الشحن.'],
    sources:['boost','fuel'],required:[['boostNoise'],['powerLoss']],conflicts:['drivelineSlip'],coReported:true,
    question:question('Did poor pull and the new whistle start at the same time?','هل بلش ضعف السحب والصفير الجديد بنفس الوقت؟'),
  },
  {
    id:'diesel-air-or-egr-under-load',system:'emissions',combustion:true,vehicle:diesel,knownFuel:true,
    name:['Diesel air delivery, EGR or fueling imbalance','اختلال هواء الديزل أو تدوير العادم أو الوقود'],
    reason:['Black exhaust with weak pull justifies comparing intake flow, recirculation and fuel metering. Smoke alone does not isolate an EGR valve or turbo.',
      'الدخان الأسود مع ضعف السحب يستدعي مقارنة دخول الهواء وتدوير العادم وكمية الوقود. لون الدخان وحده ما بيحدد صمام EGR أو تيربو تالف.'],
    sources:['boost','egr'],required:[['blackExhaust'],['powerLoss']],coReported:true,
    question:question('Does the smoke show only during acceleration, or also when idling?','الدخان بس مع التسارع، ولا كمان والمحرك واقف على السلانسيه؟','roughIdle'),
  },
  {
    id:'diesel-particulate-loading-pattern',system:'emissions',combustion:true,vehicle:diesel,knownFuel:true,
    name:['Diesel particulate-filter monitoring or loading','مراقبة فلتر جسيمات الديزل أو تراكم الجسيمات'],
    reason:['A particulate-filter warning with recurring short journeys supports reviewing filter loading and its pressure or temperature evidence. Follow the vehicle manual for the displayed warning and let a specialist determine whether regeneration or another repair is appropriate.',
      'تحذير فلتر الجسيمات مع مشاوير قصيرة متكررة يدعم مراجعة التراكم وقراءات الضغط والحرارة. اتبع دليل المركبة للتحذير الظاهر وخلي المختص يحدد إن كان يلزم تجديد الفلتر أو فحص آخر.'],
    sources:['dpf','dpfTrips'],required:[['dpfWarning'],['dieselShortTrips','powerLoss']],
    question:question('What exact filter message is displayed, and is the power reduced?','شو نص رسالة الفلتر، وهل لاحظت ضعف في السحب؟','powerLoss'),
  },
  {
    id:'post-refuel-vapor-path',system:'emissions',combustion:true,vehicle:combustionFuels,knownFuel:true,
    name:['Fuel-vapor or mixture concern after refuelling','احتمال خلل في أبخرة الوقود أو الخليط بعد التعبئة'],
    reason:['Starting or idle changes that repeatedly begin after refuelling warrant checking vapor management and mixture evidence. Liquid fuel or a strong fuel smell is a separate safety issue.',
      'تغيّر التشغيل أو السلانسيه بعد تعبئة الوقود بشكل متكرر يستدعي فحص إدارة الأبخرة والخليط. الوقود السائل أو ريحة البنزين القوية موضوع سلامة منفصل.'],
    sources:['fuel'],required:[['afterFuelFill'],['crankNoStart','extendedCrank','roughIdle']],coReported:true,
    question:question('Does it happen after every fill, or only after one particular visit?','بتصير بعد كل تعبئة، ولا صارت بعد تعبئة واحدة؟'),
  },
  {
    id:'cooling-airflow-with-ac-load',system:'cooling',combustion:true,
    name:['Cooling airflow or fan operation under A/C load','تدفق هواء التبريد أو عمل المروحة مع المكيف'],
    reason:['An engine temperature rise with A/C plus improvement while moving supports a workshop check of radiator/condenser airflow and fan control. Coolant circulation remains possible.',
      'ارتفاع حرارة المحرك مع المكيف وتحسّنها وقت المشي يدعمان فحص تهوية الرديتر والمكثّف والتحكم بالمروحة. دورة سائل التبريد تظل احتمالًا أيضًا.'],
    sources:['cooling','thermal'],required:[['risesWithAc'],['fallsWithMotion','trafficHeat']],
    question:question('Did the temperature fall while moving, or only after the A/C was switched off?','الحرارة نزلت مع المشي ولا بس بعد ما طفيت المكيف؟','fallsWithMotion'),
  },
  {
    id:'coolant-circuit-loss',system:'cooling',combustion:true,
    name:['Cooling circuit fluid loss','فقدان سائل من منظومة التبريد'],
    reason:['Repeated coolant loss with a wet trace supports checking for a leak. The trace may travel from its source. Arrange inspection and do not open a hot cooling system.',
      'نقص سائل التبريد المتكرر مع أثر بلل يدعم فحص وجود تسرب. الأثر ممكن يمشي من نقطة التسرب. رتّب فحص وما تفتح منظومة التبريد وهي ساخنة.'],
    sources:['cooling'],required:[['coolantLoss'],['visibleWetness']],
    question:question('From what you saw previously, where was the wet trace and did a temperature warning appear?','من اللي شفته قبل، وين كان أثر البلل وهل ظهر تحذير حرارة؟','overheating'),
  },
  {
    id:'coolant-loss-without-visible-source',system:'cooling',combustion:true,
    name:['Coolant consumption or concealed leak','نقص سائل التبريد أو تسرّب غير ظاهر'],
    reason:['A falling coolant level supports professional leak investigation even when nothing is visible. Measurements should be compared under similar conditions before attributing the loss to a component.',
      'نزول مستوى سائل التبريد يدعم فحص تسرب عند مختص حتى لو ما في أثر ظاهر. قارن القراءات بظروف متشابهة قبل ما تنسب النقص لقطعة محددة.'],
    sources:['cooling'],required:[['coolantLoss']],conflicts:['visibleWetness'],
    question:question('Have you already seen wetness on the ground or any recent temperature warning?','هل لاحظت بلل على الأرض أو تحذير حرارة مؤخرًا؟','visibleWetness','overheating'),
  },
  {
    id:'engine-oil-loss-visible',system:'engine',combustion:true,
    name:['External oil loss needs localization','تسرّب زيت خارجي يحتاج تحديد المصدر'],
    reason:['Repeated oil consumption with an oily trace supports inspection for external loss. The lowest visible wet point is not necessarily the source. A red oil-pressure warning remains an independent stop condition.',
      'نقص الزيت المتكرر مع أثر زيتي يدعم فحص تسرّب خارجي. البقعة في أوطى نقطة ممكن تكون بعيدة عن المصدر. تحذير ضغط الزيت الأحمر يحتاج توقف مستقل.'],
    sources:['boost','clutch'],required:[['oilUse'],['oilResidue']],
    question:question('On previous observations, did the oily trace appear after parking or only after driving?','بملاحظاتك السابقة، ظهر الأثر بعد الوقوف ولا بس بعد السواقة؟','afterParking'),
  },
  {
    id:'oil-into-combustion-or-boost-path',system:'engine',combustion:true,
    name:['Oil reaching the combustion or intake path','وصول زيت لمسار الاحتراق أو السحب'],
    reason:['Recurring blue exhaust together with falling oil level warrants checking oil entry into the combustion path. The mechanism can vary with the engine and boost equipment, so the observations do not identify seals, rings or turbo hardware.',
      'الدخان الأزرق المتكرر مع نزول مستوى الزيت يستدعي فحص وصول الزيت للاحتراق. المسار بيختلف حسب المحرك والتيربو، وما بنقدر نحدد الجلود أو الشنابر أو التيربو من الوصف.'],
    sources:['boost'],required:[['oilUse'],['blueExhaust']],
    question:question('Was the blue smoke noticed just after startup, under load, or both?','شفت الدخان الأزرق أول التشغيل، وقت الدعس، ولا بالاثنين؟','boostNoise'),
  },
  {
    id:'automatic-shift-pressure-control',system:'transmission',vehicle:{transmissions:['AUTOMATIC']},
    name:['Automatic transmission engagement or control','تعشيق الناقل الأوتوماتيكي أو التحكم به'],
    reason:['A jolt on an actual shift can reflect shift control, pressure behavior or powertrain movement. Delayed engagement and a specific affected gear help the workshop narrow it down.',
      'النتعة لحظة تبديل الغيار ممكن ترتبط بالتحكم أو الضغط أو حركة مجموعة الدفع. تأخر التعشيق أو غيار محدد بيساعدوا الورشة تضيّق الاحتمالات.'],
    sources:['shifting'],required:[['shiftJolt','reverseEngagement']],
    question:question('Is there also a delay before Drive or Reverse engages from a stop?','هل في تأخير كمان قبل ما يمسك الـD أو الريوس وهي واقفة؟','reverseEngagement','delayedGear'),
  },
  {
    id:'cvt-takeoff-or-ratio-response',system:'transmission',vehicle:{transmissions:['CVT']},
    name:['CVT launch or ratio response','استجابة انطلاق أو تغير نسبة ناقل CVT'],
    reason:['Repeated launch shudder or an unexpected ratio response on a confirmed CVT needs a model-specific check of recorded speeds and control, alongside engine response. Do not assume it has conventional fixed shifts.',
      'رجفة انطلاق أو استجابة نسبة غير معتادة في CVT مؤكد تحتاج مقارنة سرعات مسجلة وتحكم خاصين بالموديل مع استجابة المحرك. لا تفترض أنه نفس الغيارات الثابتة.'],
    sources:['shifting'],required:[['shiftJolt','takeoffShudder','drivelineSlip']],
    question:question('Is the shudder confined to the first movement from rest, or does it continue as road speed rises?','الرجفة بس بأول ما تتحرك، ولا بتكمل مع زيادة السرعة؟','takeoffShudder'),
  },
  {
    id:'dct-launch-or-shift-control',system:'transmission',vehicle:{transmissions:['DCT']},
    name:['Dual-clutch launch or shift control','تحكم ناقل القابض المزدوج عند الانطلاق أو التبديل'],
    reason:['A confirmed dual-clutch gearbox with recurring takeoff shudder or shift impacts warrants comparing clutch engagement, adaptation and other powertrain causes. A jolt is insufficient to choose a clutch or control unit.',
      'ناقل قابض مزدوج مع رجفة انطلاق أو نتعات متكررة يستدعي مقارنة تعشيق القابض والتكيّف وأسباب مجموعة الدفع الأخرى. النتعة ما بتحدد قابض أو وحدة تحكم.'],
    sources:['shifting','clutch'],required:[['takeoffShudder','shiftJolt']],
    question:question('Does the jolt happen in crawling traffic at takeoff or at a distinct gear transition?','النتعة بالزحف أول الانطلاق ولا على تبديل محدد؟','takeoffShudder'),
  },
  {
    id:'manual-clutch-launch-judder',system:'transmission',vehicle:{transmissions:['MANUAL']},combustion:true,
    name:['Manual clutch engagement or mounting during takeoff','تعشيق القابض اليدوي أو تثبيت مجموعة الدفع عند الانطلاق'],
    reason:['A manual vehicle that shudders during initial engagement can have clutch or mounting concerns. The symptom does not identify a friction disc or flywheel by itself.',
      'السيارة اليدوية اللي بترج أول ما يمسك القابض ممكن يكون فيها خلل تعشيق أو تثبيت. الرجفة وحدها ما بتحدد قرص القابض أو دولاب الموازنة.'],
    sources:['clutch'],required:[['takeoffShudder']],
    question:question('Does it stop once the clutch pedal is fully released?','هل بتوقف الرجفة لما ترفع رجلك عن دواسة الكلتش بالكامل؟'),
  },
  {
    id:'front-drive-turn-click-inspection',system:'drivetrain',vehicle:{drivetrains:['FWD','AWD','4WD']},
    name:['Driven axle or nearby hardware inspection','فحص عمود دفع أو مكونات قريبة منه'],
    reason:['A click on a turn in a vehicle with driven front wheels supports comparing axle joints with steering and wheel hardware. A noise with the vehicle stationary is a different clue.',
      'طقطقة اللفة بمركبة فيها دفع أمامي تدعم مقارنة مفاصل عمود الدفع مع التوجيه والعجلة. إذا الصوت موجود وهي واقفة، فهاي قرينة مختلفة.'],
    sources:['tire','shifting'],required:[['turnClick','turningAxleClick']],conflicts:['stationaryClick'],
    question:question('Did you hear it only while rolling through the turn, or also while steering when stationary?','بتسمعها بس وهي ماشية باللفة، ولا حتى لما تلف الدركسون وهي واقفة؟','stationaryClick'),
  },
  {
    id:'stationary-steering-noise-inspection',system:'steering',
    name:['Steering or suspension movement noise at rest','صوت حركة التوجيه أو التعليق أثناء الوقوف'],
    reason:['Clicking while steering at a standstill gives a workshop reason to inspect steering and suspension joints. It is weaker evidence for a rotating axle fault.',
      'الطقطقة مع لف المقود والسيارة واقفة بتدعم فحص مفاصل التوجيه والتعليق عند المختص. وهي دليل أضعف على عطل بعمود دوّار.'],
    sources:['suspension','steeringJoints'],required:[['turnClick'],['stationaryClick']],coReported:true,
    question:question('Did steering effort change, or did you only notice the noise?','هل ثقل المقود تغيّر، ولا لاحظت الصوت بس؟'),
  },
  {
    id:'chassis-knock-over-bumps',system:'suspension',
    name:['Suspension attachment or joint noise','صوت في تثبيت التعليق أو أحد مفاصله'],
    reason:['A recurring knock over uneven surfaces supports an inspection of joints, mounts and damper attachments. The sound alone cannot distinguish the exact component.',
      'الخبط المتكرر فوق المطبات يستدعي فحص المفاصل والقواعد وتثبيت المساعدات. الصوت لحاله ما بيميز القطعة بدقة.'],
    sources:['suspension'],required:[['roughRoadKnock']],
    question:question('Was it heard at one corner, or does the whole vehicle also bounce after the bump?','الصوت من زاوية واحدة، ولا بتلاحظ كمان إن المركبة كلها بتنطنط بعد المطب؟'),
  },
  {
    id:'road-speed-hum-wheel-comparison',system:'tires',
    name:['Road-speed hum from tire or wheel-end area','ونة مرتبطة بالسرعة من الإطار أو طرف العجلة'],
    reason:['A hum tracking road speed and changing in bends can justify comparing tire wear and wheel-end hardware. The side or part should be confirmed by a technician.',
      'ونة بتتبع سرعة السير وبتتغير بالمنعطفات تستدعي مقارنة تآكل الإطار وأجزاء طرف العجلة. الجهة والقطعة بحاجة تأكيد من مختص.'],
    sources:['tire','wheelBearing'],required:[['humRoadSpeed'],['humChangesTurn']],
    question:question('Did the pitch track road speed even when the accelerator was released?','هل حدة الونة ظلت تتبع سرعة السيارة حتى لما رفعت رجلك عن البنزين؟'),
  },
  {
    id:'brake-friction-with-one-side-heat',system:'brakes',
    name:['One-sided friction or drag concern','احتكاك أو مقاومة زائدة محتملة في جهة واحدة'],
    reason:['Brake friction noise together with a wheel already noticed to be unusually hot warrants prompt brake and wheel inspection. Do not touch the wheel or drive to reproduce the heat.',
      'صوت احتكاك مع عجلة لاحظت مسبقًا إنها أسخن بشكل واضح يحتاج فحص الفرامل والعجلة بسرعة. لا تلمس العجلة ولا تسوق لإعادة ظهور السخونة.'],
    sources:['brakes'],required:[['brakeLowSpeedNoise'],['singleWheelHeat','steeringPull']],coReported:true,
    question:question('Did the pull occur only during braking, or did it remain after releasing the pedal?','السحب عجنب كان بس مع الفرملة، ولا كمل بعد ما رفعت رجلك؟','brakeVibration'),
  },
  {
    id:'power-supply-or-ground-intermittency',system:'electrical',
    name:['Low-voltage supply or connection interruption','انقطاع متقطع في تغذية الجهد المنخفض أو توصيلاته'],
    reason:['Flickering lights and accessory resets together justify checking 12-volt supply, grounds and charging. A stored communication code alone does not establish a controller failure.',
      'ضعف أو رفّة الأضواء مع إعادة تشغيل الملحقات تدعم فحص تغذية 12 فولت والتأريض والشحن. رمز اتصال وحده ما بيثبت تلف وحدة تحكم.'],
    sources:['charging','network'],required:[['lightsDim','lowVoltageFlicker'],['accessoryReset','moduleCommunication']],coReported:true,
    question:question('Did more than one electrical function reset at the same moment?','هل أعادت أكثر من وظيفة كهربائية تشغيلها بنفس اللحظة؟','accessoryReset'),
  },
  {
    id:'wet-connector-network-inspection',system:'vehicle-network',
    name:['Moisture-related connection or module supply concern','اشتباه توصيل أو تغذية وحدة متأثرة بالرطوبة'],
    reason:['A module communication interruption following wet conditions supports checking connector and supply integrity. Timing alone does not establish where water entered or which module is faulty.',
      'انقطاع الاتصال بعد الرطوبة يدعم فحص التوصيلات وتغذية الوحدات. التوقيت وحده ما بحدد مكان دخول المي أو الوحدة المعطلة.'],
    sources:['network'],required:[['dampElectrical'],['moduleCommunication','accessoryReset']],coReported:true,
    question:question('Which function stopped first and did it recover without restarting?','أي وظيفة توقفت أولًا، وهل رجعت بدون إعادة التشغيل؟'),
  },
  {
    id:'ev-trip-energy-comparison',system:'electric-drive',vehicle:plugIn,knownFuel:true,
    name:['Change in electric trip energy use','تغيّر استهلاك الطاقة في الرحلات الكهربائية'],
    reason:['A lower displayed electric range may reflect recent consumption, climate, speeds or accessory load. Compare similar trips and charge levels before treating it as battery capacity loss.',
      'انخفاض المدى الكهربائي المتوقع ممكن يعكس استهلاك الرحلات الأخيرة أو الجو أو السرعة أو أحمال التكييف. قارن رحلات ومستويات شحن متشابهة قبل ما تعتبره فقدان بسعة البطارية.'],
    sources:['range'],required:[['rangeDown']],conflicts:['thermalWarning'],
    question:question('Has actual distance on similar trips dropped, or only the number shown on the display?','نقصت المسافة الفعلية على رحلات متشابهة، ولا بس الرقم المعروض؟','coldClimate'),
  },
  {
    id:'ev-cold-weather-energy-demand',system:'electric-drive',vehicle:plugIn,knownFuel:true,
    name:['Weather or cabin-heating energy demand','استهلاك إضافي بسبب الطقس أو تدفئة المقصورة'],
    reason:['Cold weather and cabin heating can reduce range on comparable electric vehicles. Persistent loss after controlling for weather, speed and charge level merits a qualified battery assessment.',
      'البرد وتدفئة المقصورة ممكن يقللوا المدى. إذا النقص مستمر بعد المقارنة بنفس الجو والسرعة والشحن، اطلب تقييم بطارية عند مختص.'],
    sources:['range'],required:[['rangeDown'],['coldClimate']],coReported:true,
    question:question('Is the change also present on comparable trips in mild weather?','هل نفس الفرق موجود برحلات متشابهة في الجو المعتدل؟'),
  },
  {
    id:'plug-in-session-interruption',system:'electric-charging',vehicle:plugIn,knownFuel:true,
    name:['Charging session or equipment interruption','انقطاع جلسة الشحن أو المعدّات'],
    reason:['A session that begins then interrupts may reflect station, communication, connector checks or vehicle limits. Compare the existing station and vehicle messages and avoid using damaged equipment.',
      'جلسة شحن بتبدأ وبعدين بتنقطع ممكن تتعلق بالمحطة أو التواصل أو تحقق الموصل أو حدود المركبة. قارن الرسائل الظاهرة وتجنب استخدام معدات تالفة.'],
    sources:['ev'],required:[['plugStops','chargeDerate']],
    question:question('Did the same interruption occur at another compatible charger, and what message appeared?','تكرر الانقطاع على شاحن متوافق ثاني، وشو الرسالة اللي ظهرت؟','chargingMultipleSites'),
  },
  {
    id:'electrified-thermal-management',system:'electric-drive',vehicle:electrified,knownFuel:true,
    name:['Electrified powertrain thermal management warning','تحذير منظومة الإدارة الحرارية للدفع الكهربائي'],
    reason:['A battery or hybrid temperature warning warrants following the vehicle’s manual and contacting an EV-qualified service. The alert does not specify the failed circuit, and high-voltage components require specialist handling.',
      'تحذير حرارة البطارية أو النظام الهجين يحتاج اتباع دليل المركبة والتواصل مع مختص كهربائي أو هجين. التحذير ما بحدد الدائرة المعطلة، ومكونات الجهد العالي للمختص.'],
    sources:['thermal','ev'],required:[['thermalWarning']],
    question:question('What exact warning did the vehicle show, and was it while charging or driving?','شو نص التحذير؟ وهل ظهر بالشحن ولا أثناء القيادة؟'),
  },
  {
    id:'hvac-side-temperature-control',system:'air-conditioning',
    name:['Cabin temperature blending or zone control','خلط حرارة المقصورة أو التحكم بالمناطق'],
    reason:['A persistent difference between zones at equal settings warrants separating temperature blend, control feedback and airflow. This is not by itself a refrigerant diagnosis.',
      'فرق الحرارة المستمر مع نفس الإعدادات يستدعي التمييز بين خلط الهواء وإشارات التحكم والتدفق. هذا وحده ما بيثبت نقص غاز.'],
    sources:['conditioning'],required:[['heaterSideMismatch']],
    question:question('Were both zones set to the same target and was airflow similar on both sides?','كان الإعداد نفسه للجهتين؟ وهل قوة الهوا متشابهة؟','weakAirflow'),
  },
];

const links=new Map<string,Item>();
for(const item of items){
  if(links.has(item.id)||!item.required.length||item.required.some(group=>!group.length)||!item.sources.length){
    throw new Error('Invalid differential entry: '+item.id);
  }
  links.set(item.id,item);
}

export const differentialRecords:KnowledgeRecord[]=items.map(item=>{
  const question:Question={id:item.id+'-clarify',prompt:text(item.question.prompt),answeredBy:item.question.answeredBy,driverObservation:true};
  return {
    id:item.id,system:item.system,applicability:item.combustion?'combustion':'all',name:text(item.name),explanation:text(item.reason),
    cues:Object.fromEntries(item.required.flat().map(id=>[id,4])),
    required:item.required,coReported:item.coReported,conflicts:item.conflicts,codes:item.codes,requiresCode:item.requiresCode,
    vehicle:item.vehicle,requiresKnownFuel:item.knownFuel,
    references:item.sources.map(source=>differentialSources[source]),questions:[question],
  };
});
