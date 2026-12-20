import type {Citation,CodeEntry,KnowledgeRecord,Question} from './knowledge-base.js';

const text=(en:string,ar:string)=>({en,ar});
const source=(id:string,publisher:string,title:string,url:string):Citation=>({id,publisher,title,url,scope:'generic'});
export const vehicleSystemReferences={
  restraint:source('nhtsa-restraints','NHTSA','Vehicle air bags and occupant protection','https://www.nhtsa.gov/vehicle-safety/air-bags'),
  srs:source('nhtsa-srs-indicator','NHTSA','Meaning of a restraint-system malfunction indicator','https://www.nhtsa.gov/interpretations/porsch3wpd'),
  camera:source('nhtsa-adas-calibration','NHTSA','ADAS calibration and aftermarket work','https://www.nhtsa.gov/speeches-presentations/aftermarket-modifications-and-adas-performance-workshop-brief-opening'),
  network:source('hella-vehicle-network','HELLA','Vehicle control unit and CAN/LIN diagnosis','https://www.hella.com/techworld/au/technical/adas/'),
  traction:source('nhtsa-ev-drive','NHTSA','Electric and Hybrid Vehicles: components and battery safety','https://www.nhtsa.gov/vehicle-safety/electric-and-hybrid-vehicles'),
  regeneration:source('toyota-hybrid-brake-indicator','Toyota','Highlander Hybrid warning indicator example','https://www.toyota.com/owners/warranty-owners-manuals/digital/article/highlander-hv/2021/om0e143u/ch07se020403'),
  awd:source('ford-awd-tires','Ford','All-wheel drive and tire-size compatibility example','https://www.fordservicecontent.com/Ford_Content/vdirsnet/OwnerManual/Home/Content?ProcUid=G1775508&Uid=G1777526&buildtype=web&countryCode=USA&div=l&languageCode=en&moidRef=G1484225&userMarket=usa&vFilteringEnabled=False&variantid=6259'),
  u0100:{...source('vw-u0100','Volkswagen via NHTSA','Technical tip 2054867/7: U0100 terminology','https://static.nhtsa.gov/odi/tsbs/2024/MC-11005818-0001.pdf#page=2'),scope:'terminology-only'} as const,
};
const refs=vehicleSystemReferences;
export const vehicleSystemCodes:Record<string,CodeEntry>={
  U0100:{meaning:text('Communication with the engine or powertrain controller was lost.',
    'فُقد الاتصال بوحدة التحكم بالمحرك أو بمجموعة الحركة.'),citation:refs.u0100},
};
const question=(id:string,en:string,ar:string):Question=>({id,prompt:text(en,ar),answeredBy:[],driverObservation:true});
const electrified={fuels:['HYBRID','HEV','PHEV','ELECTRIC','BEV','EV']};

export const vehicleSystemRecords:KnowledgeRecord[]=[
  {
    id:'restraint-system-warning',system:'restraints',applicability:'all',
    name:text('Restraint-system warning needs inspection','تحذير نظام الوسائد وأحزمة الأمان يحتاج فحصًا'),
    explanation:text('A persistent SRS warning can involve the restraint system or its monitoring circuits. Follow the handbook for this warning and arrange prompt professional inspection. Leave the seat and airbag wiring alone.',
      'قد يتعلق تحذير SRS المستمر بنظام الحماية أو دوائر مراقبته. اتبع دليل المركبة لهذا التحذير ورتّب فحصًا مهنيًا سريعًا. لا تعبث بأسلاك المقاعد أو الوسائد.'),
    cues:{restraintWarning:8},required:[['restraintWarning']],references:[refs.srs,refs.restraint],
    questions:[question('restraint-indicator-type','What does the warning actually say: SRS / airbag fault, or passenger airbag off?',
      'شو النص الظاهر بالضبط: عطل SRS أو الوسادة، أم أن وسادة الراكب مطفأة؟')],
  },
  {
    id:'driver-assistance-camera-unavailable',system:'driver-assistance',applicability:'all',
    name:text('Driver-assistance camera visibility or alignment','رؤية كاميرا مساعدة السائق أو محاذاتها'),
    explanation:text('A lane or forward-camera warning can reflect temporary obstruction or a system fault. Glass or camera work makes the manufacturer’s calibration requirements relevant. Do not rely on the unavailable assistance.',
      'قد يظهر تحذير كاميرا المسار بسبب حجب مؤقت أو عطل. بعد العمل على الزجاج أو الكاميرا تُراجع متطلبات المعايرة الخاصة بالمصنّع. لا تعتمد على وظيفة المساعدة غير المتاحة.'),
    cues:{driverCameraUnavailable:7,windshieldWork:4},required:[['driverCameraUnavailable']],references:[refs.camera,refs.network],
    questions:[question('camera-message','What exact warning is displayed, and did it first appear after glass or camera work?',
      'شو نص التحذير بالضبط، وهل ظهر أول مرة بعد شغل على الزجاج أو الكاميرا؟')],
  },
  {
    id:'intermittent-module-communication',system:'vehicle-network',applicability:'all',
    name:text('Module power, wiring, or communication interruption','انقطاع تغذية وحدة أو توصيلاتها أو الاتصال بها'),
    explanation:text('A communication fault describes a lost exchange between modules. A workshop should check which modules reported it and compare power, grounds and network evidence before replacing any controller.',
      'عطل الاتصال يصف انقطاع تبادل البيانات بين الوحدات. يفيد تحديد الوحدات التي سجّلته ومقارنة التغذية والتأريض وأدلة الشبكة في الورشة قبل التفكير في تبديل أي وحدة.'),
    cues:{moduleCommunication:7},required:[['moduleCommunication']],codes:['U0100'],references:[refs.network],
    questions:[question('network-current-affected','Which modules or dashboard functions actually stopped working when the code appeared?',
      'أي وحدات أو وظائف بالتابلوه توقفت فعليًا وقت ظهور الرمز؟')],
  },
  {
    id:'regeneration-availability-change',system:'electrified-braking',applicability:'all',vehicle:electrified,
    requiresKnownFuel:true,
    name:text('Change in regenerative braking availability','تغيّر في توفر الكبح الاسترجاعي'),
    explanation:text('Regenerative braking and friction braking are separate functions. Reduced regeneration alone does not identify a failed battery or motor. A warning or a change in stopping ability needs a brake-system assessment.',
      'الكبح الاسترجاعي والكبح الاحتكاكي وظيفتان مختلفتان. انخفاض الاسترجاع وحده لا يحدد عطلًا بالبطارية أو المحرك. ظهور تحذير أو تغيّر قدرة التوقف يستدعي تقييم منظومة المكابح.'),
    cues:{regenerationChange:8},required:[['regenerationChange']],references:[refs.traction,refs.regeneration],
    questions:[question('regen-brake-effort','Did the vehicle need more pedal effort to stop, or did only the regenerative braking indication change?',
      'هل احتجت تضغط أقوى حتى توقف، أم التغيّر كان فقط في مؤشر الكبح الاسترجاعي؟')],
  },
  {
    id:'electrified-drive-power-limited',system:'electric-drive',applicability:'all',vehicle:electrified,
    requiresKnownFuel:true,
    name:text('Electrified drive power limitation','تقييد قدرة منظومة الدفع الكهربائية'),
    explanation:text('A drive-power limitation message can relate to the battery, power electronics, thermal management or drive unit. The message and timing help a qualified EV technician distinguish these paths. Do not inspect high-voltage components yourself.',
      'قد تتعلق رسالة تقييد قدرة الدفع بالبطارية أو إلكترونيات القدرة أو التبريد أو وحدة الدفع. تساعد الرسالة وتوقيتها مختص المركبات الكهربائية على التمييز بينها. لا تفحص مكونات الجهد العالي بنفسك.'),
    cues:{electricDriveWarning:8},required:[['electricDriveWarning']],references:[refs.traction],
    questions:[question('electric-limitation-message','What exact message is displayed, and did it appear during driving or while the vehicle was parked?',
      'شو نص الرسالة بالضبط، وهل ظهرت أثناء القيادة أم والسيارة واقفة؟')],
  },
  {
    id:'awd-tire-compatibility',system:'drivetrain',applicability:'all',vehicle:{drivetrains:['AWD','4WD']},
    name:text('AWD or 4WD tire compatibility needs checking','توافق الإطارات مع الدفع الكلي أو الرباعي يحتاج فحصًا'),
    explanation:text('Some all-wheel-drive systems respond to significantly different rolling tire sizes. If a drive-system warning started after tire work, verify the tire sizes specified for this model and ask a workshop to check whether the warning has another cause.',
      'تتأثر بعض أنظمة الدفع الكلي بالفروق الكبيرة في مقاس دوران الإطارات. إذا ظهر تحذير الدفع بعد صيانة الإطارات، تحقّق من المقاسات المحددة للموديل وخلي الورشة تحدد إذا في سبب آخر للتحذير.'),
    cues:{allWheelDriveWarning:8,newTyres:4},required:[['allWheelDriveWarning'],['newTyres']],references:[refs.awd],
    questions:[question('awd-tire-change','Was the spare fitted, or did a workshop replace one or more tires?',
      'هل ركّبت الإطار الاحتياطي أم غيّرت الورشة إطارًا واحدًا أو أكثر؟')],
  },
];
