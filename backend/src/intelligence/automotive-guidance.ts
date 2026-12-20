import {sources,type Citation} from './knowledge-base.js';
import type {DiagnosticLanguage,VehicleSnapshot} from './contracts.js';
import {coverageReferences} from './knowledge-coverage.js';
import {normalizeSignal} from './knowledge-cues.js';
import {assertedMatches,evidenceClauses} from './evidence-language.js';
import {normalizeObservation} from './observation-language.js';
import {differentialSources} from './differential-catalog.js';

const citation=(id:string,publisher:string,title:string,url:string):Citation=>({id,publisher,title,url,scope:'generic'});
const refs={
 headlamps:citation('tesla-high-beam-icon','Tesla','Owner manual indicator example: high-beam symbol','https://www.tesla.com/ownersmanual/models/en_mo/GUID-29A7E205-A689-41D1-B69C-3AE821CB70E7.html'),
 tires:citation('nhtsa-tirewise','NHTSA','TireWise: pressure, wear and TPMS','https://www.nhtsa.gov/vehicle-safety/tires'),
 maintenance:citation('ftc-auto-repair','FTC','Auto Repair Basics','https://consumer.ftc.gov/articles/0211-auto-repair-basics'),
 schedule:citation('toyota-schedule','Toyota','Vehicle maintenance schedule','https://www.toyota.com/owners/maintenance-schedule'),
 inspection:citation('ftc-used-inspection','FTC','Buying a Used Car From a Dealer','https://consumer.ftc.gov/articles/buying-used-car-dealer'),
 ac:citation('hyundai-ac-drain','Hyundai','Owner manual: distinguish A/C drainage from coolant','https://ownersmanual.hyundai.com/docview/webhelp/Hyundai/5375bf28-c9d4-4116-920b-b92a819711e6/id714133a1790.html'),
 acSystem:citation('hella-ac-function','HELLA','Car air-conditioning diagnosis','https://www.hella.com/techworld/uk/technical/car-air-conditioning/car-air-conditioning/'),
 abs:citation('ford-abs-manual','Ford','Owner guide: ABS operation and warning lamp','https://www.fordservicecontent.com/Ford_Content/catalog/owner_guides/07f23og2e.pdf#page=178'),
 brake:citation('hella-brake-guide','HELLA','Diagnosing brake problems','https://www.hella.com/techworld/en/technical/brakes/diagnosing-brake-problems/'),
 charging:citation('hella-alternator-function','HELLA','Checking the alternator','https://www.hella.com/techworld/en/technical/car-electronics-and-electrics/starting-and-charging-system/checking-the-alternator/'),
 towing:citation('ford-transport-guide','Ford','Owner manual: professional vehicle transport','https://www.fordservicecontent.com/Ford_Content/vdirsnet/OwnerManual/Home/Content?ProcUid=G2173585&Uid=G2087915&buildtype=web&countryCode=USA&div=f&languageCode=en&vFilteringEnabled=False&variantid=8428'),
 tesla:citation('tesla-model3-transport','Tesla','Model 3 Owner’s Manual: instructions for transporters','https://www.tesla.com/ownersmanual/model3/en_us/GUID-FA9E3DC9-805C-45BD-A64D-C4B3F491B8C0.html'),
 breakdown:citation('aa-road-breakdown','The AA','Broken down on a high-speed road','https://www.theaa.com/breakdown-cover/advice/what-to-do-if-you-break-down/'),
 obd:citation('epa-obd-mil','EPA','OBD-II test procedures and malfunction indicator','https://www.epa.gov/sites/default/files/2018-02/documents/table_e_ut_section_x_vehicle_inspection_and_maintenance_program.pdf#page=387'),
 fuel:citation('gm-fuel-rail-obd','General Motors','24-NA-225: fuel rail pressure fault terminology','https://static.nhtsa.gov/odi/tsbs/2024/MC-11010874-0001.pdf#page=2'),
 suspension:citation('monroe-damping-guide','Monroe','Signs of worn shocks and struts','https://www.monroe.com/technical-resources/shocks-101/symptoms-worn-shock-struts.html'),
 cooling:citation('hella-cooling-function','HELLA','Cooling system troubleshooting','https://www.hella.com/techworld/uk/technical/car-cooling-system/cooling-system-check/'),
 electrified:citation('nhtsa-ev-hev-components','NHTSA','Electric and hybrid vehicles: common components and charging','https://www.nhtsa.gov/vehicle-safety/electric-and-hybrid-vehicles'),
 lambda:citation('hella-oxygen-feedback','HELLA','Lambda sensor function and diagnosis','https://www.hella.com/techworld/us/technical/sensors-and-actuators/test-lambda-sensor/'),
 steering:citation('nhtsa-eps-behavior','NHTSA','22V-818: steering effort after loss of assistance','https://static.nhtsa.gov/odi/rcl/2022/RCAK-22V818-4620.pdf#page=1'),
 incline:citation('hyundai-hill-holding','Hyundai','Owner manual: holding the vehicle on an incline','https://www.hyundaicanada.com/-/media/hyundai/feature/ownerssection/manuals/english/2023/santa-cruz/006-driving-your-vehicle.pdf#page=16'),
 transmissions:citation('hyundai-transmission-guide','Hyundai','Guide to automatic, continuously variable and dual-clutch transmissions','https://www.hyundaicanada.com/en/blogs/transmission-guide-manual-automatic-ivt-dct'),
 range:citation('hella-range-function','HELLA','Transmission range sensor function','https://www.hella.com/microsite-electronics/en/Transmission-range-sensor-151.html'),
};
export type NeedHint='maintenance'|'inspection'|'parts'|'conditional-normal'|'transport';
export type Guidance = {id:string;aliases:readonly string[];en:string;ar:string;citation:Citation;hint?:NeedHint;applies?:(vehicle?:VehicleSnapshot)=>boolean};
const fact=(id:string,ref:Citation,aliases:string,en:string,ar:string,hint?:NeedHint,applies?:Guidance['applies']):Guidance=>
 ({id,aliases:aliases.split('|'),en,ar,citation:ref,hint,applies});
const electrified=(vehicle?:VehicleSnapshot)=>/^(?:EV|BEV|ELECTRIC|HEV|HYBRID|PHEV)$/iu.test(vehicle?.fuel.trim()??'');
export const guidance:readonly Guidance[]=[
 fact('high-beam-indicator',refs.headlamps,'high beam indicator|blue headlight icon|blue headlights symbol|blue headlamp symbol|لمبه الضوء العالي|رمز الضوء الازرق|لمبه زرقا للضو|اشاره الضوء العالي',
 'A blue headlamp symbol with straight beams commonly indicates the high beams are on. Confirm the icon and any adjoining letter or warning in your model’s manual.',
 'رمز مصباح أزرق بخطوط مستقيمة غالبًا بيعني إن الضوء العالي شغّال. قارن الرمز وأي حرف أو تحذير جنبه بكتيّب موديل سيارتك.'),
 fact('diagnostic-report-evidence',refs.maintenance,'diagnostic report|assessment report|diagnostic finding|supporting evidence|what do the findings mean|تقرير التشخيص|تقرير الفحص|دليل الفرضيه|شو يعني التقييم',
 'Read a diagnostic report in three parts: what was observed, what remains a possible cause, and what an inspection measured or confirmed. Ask the shop which result distinguishes the suggested cause before authorizing a replacement.',
 'اقرأ التقرير بثلاث أجزاء: شو انلاحظ، شو ظل احتمال، وشو قاسه أو أثبته الفحص. اسأل الورشة أي نتيجة فرّقت السبب المقترح قبل ما توافق على تبديل قطعة.'),
 fact('range-estimate-guide',differentialSources.range,'range estimate|electric range|range per charge|battery degradation|ev range|المدى الكهربائي|مدى الشحنه|مدى البطاريه|رينج السياره الكهربا',
 'Electric range depends on driving conditions, temperature and cabin energy use. Compare actual distance and energy from similar trips at similar charge levels before treating a lower estimate as battery degradation.',
 'المدى الكهربائي بيعتمد على ظروف السواقة والحرارة واستهلاك المقصورة. قارن المسافة والطاقة برحلات متشابهة وبشحن متقارب قبل ما تعتبر انخفاض الرقم تراجع بسعة البطارية.'),
 fact('brake-vs-regen',differentialSources.ev,'regenerative braking|friction braking|regen braking|الكبح الاسترجاعي|الكبح التجديدي|بريك ريجين',
 'Regeneration uses the electric drive to recover some energy as the vehicle slows. Conventional friction brakes are still necessary. Changes in stopping ability or brake warnings require assessment.',
 'الكبح الاسترجاعي بيستخدم الدفع الكهربائي ليستعيد جزء من الطاقة وقت التباطؤ، والفرامل الاحتكاكية تظل ضرورية. تغيّر قدرة التوقف أو ظهور تحذير فرامل يحتاج تقييم.'),
 fact('drive-types',refs.transmissions,'manual transmission|dual clutch|dual-clutch transmission|automatic transmission|cvt|dct|القير اليدوي|قير دبل كلتش|قير اوتوماتيك|ناقل الحركه الاوتوماتيكي|ناقل متغير باستمرار',
 '## Automatic transmission types\n- **Conventional automatic:** A torque converter couples the engine to a gearbox with fixed gear ratios. It generally gives smooth takeoff and low-speed creeping.\n- **CVT:** The transmission varies its ratio continuously, which can make urban acceleration smooth. Engine speed may feel less tied to road speed.\n- **DCT:** Two clutches alternate between groups of fixed gears for quick shifts. It may feel more abrupt when creeping in stop-and-go traffic.\n\nFor city driving, compare low-speed smoothness on a test drive, as behavior varies by vehicle and calibration.',
 '## أنواع نواقل الحركة الأوتوماتيكية\n- **الأوتوماتيك التقليدي:** يربط محوّل العزم المحرك بناقل ذي نسب ثابتة. غالبًا يعطي انطلاقًا وزحفًا سلسين.\n- **ناقل النسب المتغيرة باستمرار (CVT):** يغيّر نسبة النقل تدريجيًا، ما يساعد على سلاسة التسارع. قد يبدو صوت المحرك أقل ارتباطًا بتغيّر سرعة السيارة.\n- **ناقل القابض المزدوج (DCT):** يتناوب قابضان بين مجموعات من الغيارات لتبديل سريع. قد تشعر بتبديلات أوضح أثناء الزحف في الازدحام.\n\nللاستخدام داخل المدينة، جرّب سلاسة كل سيارة على سرعة منخفضة، لأن الإحساس يختلف حسب الطراز وبرمجة الناقل.'),
 fact('stationary-idle-vibration',sources.idleVibration,'shakes at idle|vibration at idle|stationary vibration|vibration in gear at a stop|رجفه وقت الوقوف|بترج لما اوقف|اهتزاز وقت الخمول|بهز وهو واقف',
 'A shake while stopped with the engine running can be more noticeable when the powertrain is loaded in gear. A shop can compare idle stability and vibration transmitted through the powertrain mounts. A change in vibration with gear position does not identify a failed part.',
 'الرجّة والسيارة متوقفة والمحرك شغّال ممكن تكون أوضح لما يكون القير معشّق بسبب الحمل. يمكن للفني مقارنة ثبات دوران المحرك والاهتزاز المنتقل عبر قواعد مجموعة الدفع. تغيّر الرجّة حسب وضع القير وحده ما بيحدد قطعة معطّلة.'),
 fact('secure-stop',refs.incline,'hold the car on a hill|hold the vehicle on an incline|stopped on an incline|stopped uphill|transmission in traffic|transmission in stop and go traffic|protect my transmission in traffic|stop and go driving|gearbox in congestion|transmission in heavy traffic|automatic transmission in a traffic jam|القير بالزحمه|القير بالازمه|القير وقت الزحمه|ازمه السير|حافظ على القير بالازمه|الوقوف على منحدر|التوقف على منحدر|واقف على طلعه|القير في الازدحام',
 'While stopped on an incline, keep the vehicle secured with the foot brake or parking brake as appropriate for your vehicle. Do not hold it in place with the accelerator or let it roll in neutral. Follow the owner’s manual for any Auto Hold feature and transmission-specific advice.',
 'عند التوقف على منحدر، ثبّت السيارة بفرامل القدم أو فرامل التوقف بحسب تعليمات سيارتك. لا تستخدم دواسة البنزين لتثبيتها ولا تتركها تتدحرج على وضع الحياد. راجع دليل السيارة لطريقة استخدام التثبيت التلقائي وتعليمات القير.'),
 fact('coolant-vs-air-conditioning',differentialSources.thermal,'coolant vs refrigerant|engine cooling and air conditioner|radiator condenser difference|سائل تبريد المحرك وغاز المكيف|الفرق بين الرديتر والمكثف',
 'Engine coolant and A/C refrigerant serve different circuits. Airflow through the heat exchangers can affect both, so an issue that appears with the A/C on does not by itself identify a refrigerant problem.',
 'سائل تبريد المحرك وغاز المكيف بدوائر مختلفة. مرور الهوا عبر المبادلات ممكن يأثر على الاثنين، فظهور العَرَض مع المكيف وحده ما بحدد مشكلة بغاز التكييف.'),
 fact('wheel-speed-control',refs.brake,'wheel speed sensor|stability control|traction control|esp light|حساس سرعه العجله|مانع الانزلاق|نظام الثبات|لمبه esp',
 'Wheel-speed information is used by brake and stability functions. A warning may reflect the signal, wiring, or another system input. A flashing intervention indication is different from a warning that stays on. Check the exact icon in your manual.',
 'بيانات سرعة العجلات بتستخدمها أنظمة الفرامل والثبات. التحذير ممكن يرتبط بالإشارة أو التوصيلات أو مدخل آخر. وميض تدخل النظام مختلف عن تحذير بيضل ضاوي. راجع الرمز نفسه بدليل المركبة.','inspection'),
 fact('plug-in-charge-comparison',coverageReferences.ev.citation,'ac versus dc charging|difference between ac and dc|onboard charger|الفرق بين شحن ac وشحن dc|الشاحن الداخلي',
 'AC charging uses the vehicle’s onboard conversion path. DC fast charging supplies DC from compatible external equipment. Check which modes the specific vehicle and station support.',
 'شحن AC بيستخدم مسار التحويل داخل المركبة. الشحن السريع DC بيوصّل تيار مستمر من معدات متوافقة. راجع الأنواع اللي بتدعمها المركبة والمحطة.'),
 fact('repeated-tire-pressure-check',coverageReferences.tire.citation,'check cold tire pressure|tire pressure record|cold pressure reading|قياس الضغط البارد|سجل ضغط الكفرات',
 'Compare cold readings against the vehicle placard and note which tire loses pressure repeatedly. A tire professional can locate a leak and assess the tire before a repair decision.',
 'قارن القياسات الباردة بملصق المركبة وسجّل أي كفر بنقص ضغطه بشكل متكرر. مختص الإطارات بيحدد مكان التسريب وبيقيّم الكفر قبل قرار الإصلاح.','maintenance'),
 fact('manual-clutch-inspection',coverageReferences.clutch.citation,'what does clutch slipping mean|how does a manual clutch work|شو يعني كلتش بزحلق|كيف بشتغل القابض اليدوي',
 'On vehicles with a manual friction clutch, a technician can distinguish clutch engagement problems from other driveline issues using the vehicle’s service information.',
 'بالمركبات اللي فيها قابض يدوي، المختص بيقدر يميّز مشكلة تعشيق القابض عن مشاكل نقل القوة الثانية باستخدام معلومات خدمة المركبة.'),
 fact('electrified-battery-roles',refs.electrified,'traction battery|high voltage battery|ev auxiliary battery|electric car 12 volt|hybrid 12 volt|بطاريه الدفع|بطاريه الجر|بطاريه الجهد العالي|بطاريه 12 فولت للهايبرد',
 'The traction battery stores energy for the drive motor. The low-voltage battery powers systems such as lights and instrumentation. A low-voltage symptom alone does not establish that the traction battery has failed.',
 'بطارية الدفع تخزّن الطاقة لمحرّك الدفع. بطارية الجهد المنخفض تغذّي أنظمة مثل الإضاءة والعدادات. ظهور مشكلة في الجهد المنخفض وحده لا يثبت وجود عطل في بطارية الدفع.'),
 fact('tire-pressure',refs.tires,'tire pressure|tyre pressure|tire inflation|tyre inflation|inflate tire|maximum pressure|door placard|ضغط الكوشوك|ضغط الكفرات|ضغط العجال|ضغط الاطارات',
 'Use the vehicle’s tire placard or owner’s manual for recommended cold pressure. The number molded on the tire is its maximum, not the vehicle target.',
 'الضغط الصحيح للكوشوك وهو بارد موجود على ملصق المركبة أو بكتيّبها. الرقم المكتوب على جنب الكوشوك هو الحدّ الأقصى، مش ضغط المركبة الموصى فيه.','maintenance'),
 fact('tpms',refs.tires,'tpms|low tire light|pressure light|لمبه ضغط الكوشوك|حساس ضغط الكفرات|لمبه الاطارات',
 'A tire-pressure alert warrants checking cold tire pressures against the placard. A monitoring-system fault is different from a low-pressure alert. Inspect apparent damage before considering driving.',
 'لمبة ضغط الإطارات تستدعي مقارنة الضغط البارد بملصق السيارة. خلل نظام المراقبة مختلف عن انخفاض الضغط. أي تلف ظاهر بحاجة لتقييم قبل التفكير بالسواقة.','inspection'),
 fact('tire-wear',refs.tires,'tread wear|uneven tire wear|bald tires|wheel alignment|تاكل الكوشوك|تنسيم الكفر|ميزان العجال|نقشه الاطار',
 'Uneven tread wear may justify checking pressures, alignment and suspension. Visible structural damage or exposed cords requires professional attention before driving.',
 'تآكل النقشة بشكل غير متساوٍ ممكن يحتاج فحص الضغط والزوايا والتعليق. تلف بنيوي ظاهر أو أسلاك مكشوفة بحاجة لتقييم مختص قبل القيادة.','inspection'),
 fact('maintenance-interval',refs.maintenance,'when service|oil change|service interval|maintenance schedule|oil interval|routine maintenance|موعد الصيانه|متى اغير الزيت|كل قديش اغير الزيت|جدول الصيانه|صيانة دوريه|تغيير الزيت',
 'Use the vehicle-specific schedule and your mileage, time since service and driving conditions. A universal oil interval or grade cannot be inferred from make alone.',
 'ارجع لجدول صيانة سيارتك حسب المسافة والوقت وظروف الاستخدام. اسم الشركة لحاله ما بكفي لتحديد موعد تغيير الزيت أو درجته.','maintenance'),
 fact('maintenance-records',refs.schedule,'service record|maintenance history|unknown service history|سجل الصيانه|صيانات سابقه|ما بعرف اخر صيانه|دفتر الصيانه',
 'Compare dated service records and odometer readings with the manufacturer schedule. Missing records leave maintenance due dates uncertain.',
 'قارن تواريخ الصيانة وقراءات العداد بجدول الشركة. إذا السجل ناقص، موعد الاستحقاق بظل غير مؤكد.','maintenance'),
 fact('used-car-inspection',refs.inspection,'used car|prepurchase inspection|pre purchase inspection|buy second hand|used vehicle|سياره مستعمله|افحص قبل الشرا|شراء سياره|قبل ما اشتري|فحص شرائي',
 'A vehicle history report does not replace an independent pre-purchase mechanical inspection. Ask for written findings and an estimate of identified work.',
 'تقرير تاريخ السيارة ما بغني عن فحص ميكانيكي مستقل قبل الشراء. اطلب نتيجة مكتوبة وتقدير تكلفة الشغل اللي بيظهر بالفحص.','inspection'),
 fact('part-fit',refs.maintenance,'will this fit|part fit|part number|part compatibility|spare part|aftermarket part|قطعه غيار|قطع غيار|رقم القطعه|بتركب|بتزبط|قطع بديله',
 'Confirm the application and part number with the vehicle-specific parts catalog or a qualified supplier. Similar appearance or a shared model name is insufficient. Obtain confirmation of the fault before purchase.',
 'تأكّد من رقم القطعة وتوافقها من كتالوج المركبة أو مورّد مختص. تشابه الشكل أو اسم الموديل لحاله ما بكفي. تأكد من العطل قبل الشراء.','parts'),
 fact('part-confirmation',refs.maintenance,'replace part|buy part|order part|change parts|do i need a new|اغير القطعه|اشتري قطعه|لازم ابدل|لازم اغير',
 'Ask for the observation or test that supports replacement. A symptom or diagnostic code may also relate to wiring, control or another component.',
 'اسأل شو الفحص أو الملاحظة اللي بتدعم التبديل. العَرَض أو الرمز ممكن كمان يتعلق بالأسلاك أو التحكم أو قطعة ثانية.','parts'),
 fact('ac-condensation',refs.ac,'water under car|water under vehicle|water after air conditioning|clear water|ac condensation|drip after ac|مي تحت السياره|مي بتنقط|مي من المكيف|ماء شفاف|تنقيط المكيف',
 'Clear water under the car after using A/C can be normal condensation. Colored or oily fluid, a fuel smell, a temperature warning or persistent unexplained loss is a different concern.',
 'مي شفافة تحت السيارة بعد تشغيل المكيف ممكن تكون تكاثف طبيعي. السائل الملوّن أو الزيتي أو ريحة البنزين أو تحذير الحرارة أو النقص المستمر إله تقييم مختلف.','conditional-normal'),
 fact('ac-performance',refs.acSystem,'air conditioner|a/c|cabin cooling|airflow|compressor|مكيف|تكييف|كمبروسر|هوا المكيف',
 'Warm air with normal airflow and weak airflow are different symptoms. Refrigerant, compressor control, air mixing and blower or air-path problems need different checks.',
 'هوا دافي مع تدفّق طبيعي غير عن ضعف تدفّق الهوا. دورة التبريد وتحكم الضاغط وخلط الهوا والمروحة إلها فحوص مختلفة.','inspection'),
 fact('abs-esp-comparison',citation('bosch-esp','Bosch','Electronic stability program','https://www.bosch-mobility.com/en/solutions/braking-systems/electronic-stability-program/'),
 'abs and esp|abs vs esp|abs and esc|abs وesp|esp وabs|abs و esc|اي بي اس و اي اس بي',
 'ABS helps keep the wheels from locking during braking. ESP, also called electronic stability control or ESC, helps correct a skid by braking individual wheels and, when needed, reducing engine torque.',
 'ABS بيساعد يمنع قفل العجلات وقت الفرملة. ESP، أو نظام الثبات الإلكتروني ESC، بيساعد يصحّح الانزلاق عبر فرملة عجلات محددة وتخفيف عزم المحرك عند الحاجة.'),
 fact('wet-road-grip',citation('driver-handbook-wet','Ontario Ministry of Transportation','Wet roads and hydroplaning','https://www.ontario.ca/document/official-mto-drivers-handbook/driving-night-and-bad-weather'),
 'hydroplaning|aquaplaning|wet road|wet pavement|standing water|water between tire|driving in rain|انزلاق مائي|الانزلاق المائي|شارع مبلل|طريق مبلل|السواقه بالمطر',
 'Hydroplaning occurs when water separates the tires from the road and reduces grip. Slowing down on wet roads, avoiding standing water and keeping sufficient tire tread reduce the risk.',
 'الانزلاق المائي بيصير لما تفصل طبقة مي بين الإطارات والطريق وتقلّ قدرة الإطارات تمسك بالأرض. تخفيف السرعة على الطرق المبللة وتجنب المي المتجمعة والتأكد من نقشة الإطار بتقلّل الخطر.'),
 fact('tire-sidewall-size',citation('nhtsa-tire-size','NHTSA','Tire size and loading guide','https://static.nhtsa.gov/odi/tsbs/2018/MC-10141636-9999.pdf#page=15'),
 'tire size|tyre size|sidewall size|numbers on my tire|numbers on the sidewall|مقاس الكفر|قياس الاطار|ارقام الكفر|رمز على الاطار',
 'A typical size marking gives the nominal width in millimetres, then the aspect ratio (sidewall height as a percentage of width). R indicates radial construction and the following number is the rim diameter in inches. Check the vehicle placard for approved sizes.',
 'رمز المقاس المعتاد ببدأ بعرض الإطار بالمليمتر، ثم نسبة ارتفاع الجنب إلى العرض. الحرف R يعني بناء شعاعي، والرقم بعده هو قطر الجنط بالبوصة. ملصق السيارة يوضح المقاسات المعتمدة.'),
 fact('cold-pressure-by-configuration',refs.tires,
 'pressure recommendations|pressure by trim|cold pressure|pressure label|مواصفات ضغط الاطارات|ضغط الكفر حسب الفئه',
 'Recommended cold tire pressure may differ by configuration, tire fitment or axle. Use the placard and manual for the specific vehicle instead of guessing from its model name or the tire sidewall.',
 'الضغط البارد الموصى به ممكن يختلف حسب تجهيز السيارة أو المقاس أو المحور. راجع ملصق السيارة وكتيّبها للمواصفة المطابقة. الرقم على جنب الإطار مش بديل عن الملصق.'),
 fact('hybrid-energy-flow',citation('afdc-hev','U.S. Department of Energy','Hybrid vehicles and energy recovery','https://afdc.energy.gov/vehicles/electric-basics-hev'),
 'hybrid engine off|hybrid shut off|hybrid idle|hybrid at traffic lights|regenerative braking|regeneration|فرامل التجديد|الكبح المتجدد|الفرمله الاسترجاعيه|الهايبرد يطفي|محرك الهجين يتوقف',
 'Some hybrids switch off the petrol engine when stopped as part of normal operation. During regenerative braking, the motor acts as a generator and sends some recovered energy to the traction battery. Behaviour depends on the vehicle and operating conditions.',
 'بعض سيارات الهايبرد بتطفّي محرك البنزين عند الوقوف ضمن تشغيلها الطبيعي. بالكبح التجديدي يشتغل المحرك الكهربائي كمولّد ويرجع جزءًا من طاقة التباطؤ إلى بطارية الدفع. السلوك يعتمد على السيارة وظروف التشغيل.'),
 fact('ev-ac-dc-path',citation('afdc-phev-charger','U.S. Department of Energy','AC charging and the onboard charger','https://afdc.energy.gov/vehicles/how-do-plug-in-hybrid-electric-cars-work'),
 'ac and dc charging|ac and dc|ac vs dc|ac or dc charging|ac dc|شحن ac وdc|شحن ac و dc|الشحن المتردد والمستمر',
 'With AC charging the vehicle’s onboard charger converts AC to DC. With supported DC charging the station supplies DC to the traction battery through the vehicle’s controlled charging path. Connector and charge limits depend on the vehicle.',
 'في شحن AC يحوّل الشاحن داخل السيارة التيار المتردد إلى مستمر. في شحن DC المدعوم، محطة الشحن بتزوّد تيارًا مستمرًا عبر مسار الشحن الذي تتحكم به السيارة. نوع المنفذ وحدود الشحن بيعتمدوا على المركبة.'),
 fact('engine-oil-level',citation('toyota-owner-oil-level','Toyota','Owner manual: engine oil level and overfill','https://www.toyota.com/content/dam/toyotaowners/digital-owners-manual-v2/en/om42d58u/chapter/ch07se030404.html'),
 'oil level|oil overfill|upper mark|over the full mark|علامه الزيت|مستوى الزيت|زيت فوق الحد',
 'Keep the oil level within the range in the matching owner’s manual. Filling above the upper mark does not improve lubrication and can damage the engine. Follow the manufacturer’s measurement procedure and have excess oil corrected.',
 'خلي مستوى الزيت ضمن المدى المذكور بكتيّب السيارة. التعبئة فوق الحد الأعلى ما بتحسّن التزييت وممكن تضر المحرك. اتّبع طريقة القياس الخاصة بالمركبة وعالج زيادة المستوى لدى مختص.','maintenance'),
 fact('fuel-economy-comparison',citation('epa-comparison-label','U.S. EPA','Comparing vehicle fuel economy estimates','https://www.epa.gov/greenvehicles/learn-more-about-fuel-economy-label-text-only'),
 'fuel economy|fuel consumption|gas mileage|fuel efficiency|صرف البنزين|استهلاك الوقود|صرف الوقود',
 'To compare fuel economy, match the model year, engine or hybrid system, drivetrain, trim and market. Use ratings measured under the same test cycle. Without those details a numerical comparison would be unreliable.',
 'لمقارنة صرف البنزين لازم نعرف سنة الموديل، المحرك أو نظام الهايبرد، الدفع، الفئة والسوق. قارن أرقامًا مقاسة بنفس دورة الاختبار. المقارنة الرقمية بدون هالتفاصيل ما بتكون موثوقة.'),
 fact('engine-oil-specification',refs.maintenance,
 'engine oil grade|engine oil viscosity|which oil|what oil|oil specification|oil approval|factory oil|oil cap|نوع الزيت|لزوجة الزيت|مواصفات الزيت',
 'The right oil grade and specification depend on the exact engine and market. What engine is fitted, or what oil specification does the owner’s manual list?',
 'درجة لزوجة الزيت ومواصفته بتعتمد على المحرك والسوق. شو المحرك المركّب، أو شو مواصفة الزيت المكتوبة بكتيّب السيارة؟','maintenance',
 vehicle=>!vehicle||!/^ELECTRIC$/i.test(vehicle.fuel)),
 fact('abs-definition',refs.abs,'what does abs mean|what does abs stand for|what is abs|anti-lock braking system|ما معنى abs|شو يعني abs|ايش يعني abs|شو يعني اي بي اس',
 'ABS stands for anti-lock braking system. It adjusts brake pressure when it detects a wheel is about to lock during braking.',
 'ABS هو نظام منع انغلاق العجلات. يضبط ضغط الفرامل عندما يرصد أن إحدى العجلات على وشك الانغلاق أثناء الفرملة.'),
 fact('abs-pulse',refs.abs,'abs pulse|brake pedal pulsation|brake pedal pulsed|abs activation|دعسه البريك نبضت|نبض الفرامل|دواسه الفرامل تهتز|اي بي اس',
 'Pulsation during actual ABS activation in hard or low-grip braking can be normal. Repeated pulsation during gentle braking, a persistent warning or reduced braking needs inspection.',
 'النبض وقت ما يشتغل ABS بفرملة قوية أو على سطح زلق ممكن يكون طبيعي. تكراره بالفرملة الخفيفة أو استمرار التحذير أو ضعف الفرامل بحاجة لفحص.','conditional-normal'),
 fact('brake-inspection',refs.brake,'brake squeal|brake noise|grinding brakes|brake wear|صوت البريك|صوت فرامل|صرير عند الفرمله|فحمات',
 'Brake noise can result from more than one friction or hardware issue. Inspect the brake system before deciding whether pads, discs or another part are needed.',
 'صوت الفرامل ممكن يطلع من أكثر من سبب بالاحتكاك أو المكوّنات. افحص نظام الفرامل قبل تحديد إذا بده فحمات أو ديسكات أو قطعة ثانية.','inspection'),
 fact('abs-lamp',refs.abs,'abs warning|abs light|abs lamp|ignition self test|warning light at startup|لمبه ال abs|لمبه اي بي اس|اللمبات عند التشغيل',
 'Some lamps briefly illuminate during the ignition self-check. An ABS warning that remains on or flashes warrants checking the model-specific manual and professional inspection.',
 'بعض اللمبات بتضوي لفترة قصيرة عند فحص التشغيل. لمبة ABS إذا ضلّت شغالة أو بتومض، راجع كتيّب الطراز وافحصها عند مختص.','inspection'),
 fact('alternator-battery',refs.charging,'alternator|battery charge|charging system|battery light|دينمو|دينامو|شحن البطاريه|لمبه البطاريه|مولد الشحن',
 'Where a conventional alternator is fitted, it supplies the electrical system and recharges the battery. Check the vehicle’s service information to verify the charging architecture before attributing a warning to a component.',
 'بالمركبات المزوّدة بمولّد تقليدي، المولّد بغذّي النظام الكهربائي وبشحن البطارية. راجع معلومات الخدمة للتأكد من بنية الشحن قبل ربط التحذير بقطعة.',undefined,vehicle=>!electrified(vehicle)),
 fact('electrified-charging',refs.electrified,'battery charge|charging system|battery light|alternator|12 volt charging|شحن البطاريه|لمبه البطاريه|دينمو|نظام الشحن',
 'Many electrified vehicles use a DC-to-DC converter for low-voltage charging. Verify the fitted equipment from the vehicle’s service information. A charging warning alone cannot identify the failed component.',
 'بكثير من المركبات الكهربائية والهجينة، شحن الجهد المنخفض بيتم عبر محوّل تيار مستمر. تأكّد من النظام المركّب من معلومات الخدمة. تحذير الشحن وحده ما بحدّد المكوّن التالف.',undefined,electrified),
 fact('engine-cooling',refs.cooling,'coolant system|engine overheating|محرك بسخن|اسباب ارتفاع حراره المحرك|radiator function|thermostat|cooling fan|رديتر|رادياتير|ثرموستات|منظم الحراره|مروحه التبريد',
 'The cooling system dissipates heat. The thermostat controls coolant flow with temperature; radiator airflow can also matter. A temperature problem does not identify a specific part. Leave the coolant cap closed while hot.',
 'نظام التبريد بصرّف حرارة المحرك. الثرموستات بنظّم تدفّق السائل حسب الحرارة، وتدفّق الهوا على الرديتر كمان مهم. مشكلة الحرارة ما بتحدد قطعة بعينها. اترك غطا التبريد مسكّر وهو سخن.'),
 fact('oxygen-sensor',refs.lambda,'oxygen sensor|lambda sensor|fuel air mixture|حساس اكسجين|حساس الاكسجين|حساس الشكمان|حساس لامبدا',
 'An oxygen sensor reports oxygen in the exhaust to help the controller manage mixture or monitor emissions. A signal fault can involve wiring, the sensor or the mixture itself.',
 'حساس الأكسجين بقرأ الأكسجين بالعادم عشان وحدة التحكم تراقب الخليط أو الانبعاثات. خلل الإشارة ممكن يتعلق بالأسلاك أو الحساس أو الخليط نفسه.'),
 fact('fuel-rail',refs.fuel,'fuel rail|fuel pressure|fuel delivery|ضغط البنزين|ضغط الوقود|سكة الوقود|مسطره البخاخات',
 'Fuel rail pressure is the pressure supplying the injectors. A low-pressure code indicates a system condition, and does not determine the pump or the pressure sensor is defective.',
 'ضغط سكة الوقود هو الضغط اللي بغذّي البخاخات. رمز انخفاض الضغط بوصف حالة بالنظام وما بحدد إن المضخة أو حساس الضغط تالف.'),
 fact('transmission-range',refs.range,'range sensor|gear indicator|selector position|حساس القير|حساس الغيارات|وضع ناقل الحركه|مؤشر الغيار',
 'A transmission range sensor reports the selected position. A wrong indicated gear can involve the lever position signal or related circuitry, and is not proof of internal gearbox damage.',
 'حساس وضع القير ببلّغ عن الغيار المختار. عرض غيار غلط ممكن يتعلق بإشارة الوضع أو دائرتها، وما بثبت تلف داخلي بالقير.','inspection'),
 fact('steering-assist',refs.steering,'power steering|heavy steering|steering assist|باور ستيرنج|مؤازره التوجيه|دركسيون تقيل|ثقل المقود|الباور',
 'Loss of power assistance can make a steering wheel much harder to turn. Sudden loss of steering control is a safety emergency. The type of assistance varies by vehicle.',
 'فقد مؤازرة التوجيه ممكن يثقّل الدركسيون كثير. فقد التحكم بالتوجيه فجأة حالة طارئة. نوع المؤازرة بعتمد على السيارة.','inspection'),
 fact('shock-function',refs.suspension,'shock absorber|strut|bounces over bumps|vehicle bouncing|مساعدات|ممتص الصدمات|تنط بعد المطب|التعليق',
 'Shocks and struts control suspension motion. Continued bouncing and uneven tire wear can support an inspection, but tires and other suspension parts may also contribute.',
 'المساعدات بتتحكم بحركة التعليق. استمرار النط أو تآكل الإطارات غير المتساوي بيدعم الفحص، بس الإطارات وقطع تعليق ثانية ممكن تكون مساهمة.','inspection'),
 fact('check-engine',refs.obd,'check engine light|check engine lamp|ضو check engine|ضوء check engine|لمبة check engine|obd|scanner code|diagnostic code|لمبه المكينا|لمبه المحرك|رمز الفحص|رمز عطل|تشخيص obd',
 'A check-engine light signals an issue detected by monitoring. A stored code identifies a monitored condition rather than a specific replacement part. A flashing warning requires urgent attention.',
 'لمبة المحرك بتشير إن نظام المراقبة اكتشف حالة. الرمز المخبّأ بحدد الحالة اللي انرصدت، مش القطعة اللي لازم تتبدّل. وميض التحذير بحاجة لاهتمام عاجل.','inspection'),
 fact('professional-transport',refs.towing,'tow my car|roadside towing|awd tow|flatbed|drivetrain towing|سحب السياره|سطحه|ونش|دفع رباعي|جر السياره',
 'Professional transport requirements depend on the exact vehicle and drivetrain. Some all-wheel-drive vehicles require all wheels off the road. Have the recovery operator consult the matching owner’s manual.',
 'طريقة نقل السيارة المهنية بتعتمد على المركبة ونظام الدفع بالضبط. بعض سيارات الدفع الكلي بتحتاج رفع كل العجال عن الطريق. خلي مختص السحب يرجع للكتيّب المطابق.','transport'),
 fact('model3-transport',refs.tesla,'tow my car|model 3 tow|flatbed|can it be towed|موديل 3|سطحه|سحب السياره',
 'Tesla’s Model 3 transporter instructions specify professional transport with all wheels off the ground and favor a flatbed. Follow the manual for the specific vehicle.',
 'تعليمات نقل تسلا موديل 3 بتطلب ترك كل العجال مرفوعة عن الطريق، وبتفضّل السطحة. اتّبع كتيّب المركبة المحددة.','transport',
 vehicle=>normalizeSignal(vehicle?.make??'')==='tesla'&&normalizeSignal(vehicle?.model??'')==='model 3'),
 fact('roadside-breakdown',refs.breakdown,'motorway breakdown|stuck on highway|broken down road|stranded|عطلت عالطريق|عطلت على الطريق|مساعده عالطريق|عالشارع السريع',
 'A breakdown near moving traffic calls for reaching a safer location if possible and getting roadside or emergency help as appropriate. Do not attempt repairs beside high-speed traffic.',
 'إذا عطلت قريب من حركة السير، حاول توصل لمكان أأمن إذا ممكن واطلب مساعدة طريق أو طوارئ حسب الخطر. ما تحاول تعمل تصليح جنب السير السريع.','transport'),
];

function words(text:string){
 return (normalizeSignal(text).match(/[\p{L}\p{N}]+/gu)??[]).map(word=>
   word.replace(/^و(?=[a-z]+$)/u,'').replace(/^(?:وال|ال|و)(?=[\p{Script=Arabic}]{3,}$)/u,''));
}
const indexed=guidance.map(item=>({item,aliases:item.aliases.map(words)}));
const weakTerms=new Set('a an and are can does for how in is it of on or the to what when which why شرح كيف ما ماذا متى شو ايش في من على او ليش يعني هل'.split(' '));

const stranded=/\b(?:broken down|broke down|breakdown|stranded|stuck (?:on|at|by) (?:the )?(?:shoulder|roadside)|(?:car|vehicle|truck) (?:stalled|died|stopped running|won't move))\b|(?:السيار[هة]|المركب[هة])\s+(?:عطلت|تعطلت|بطلت تمشي)|عطلت (?:عالطريق|على الطريق)|(?:عالق|معلق) على جانب الطريق/u;
const assistance=/\b(?:(?:need|request|call|send|get|find|arrange|contact|looking for)\s+(?:me |a |the |some )?(?:roadside (?:help|assistance)|(?:a )?tow(?: truck|ing)?|vehicle recovery)|(?:can|could) (?:you|i) (?:tow|send a tow))\b|(?:بدي|محتاج|اطلب|اتصل|ابعث|اريد|احتاج)\s+(?:مساعده (?:على الطريق|عالطريق)|مساعده طريق|سحب|ونش|سطحه)/u;

export function roadsideIntent(text:string){
 const clauses=evidenceClauses([text]);
 return {
   breakdown:clauses.some(clause=>clause.timing!=='HISTORICAL'&&clause.attribution!=='OTHER_VEHICLE'&&
     assertedMatches(clause,stranded).length>0),
   requested:clauses.some(clause=>clause.timing!=='HISTORICAL'&&clause.attribution!=='OTHER_VEHICLE'&&
     assertedMatches(clause,assistance).length>0),
 };
}

export function retrieveGuidance(text:string,vehicle:VehicleSnapshot|undefined,priorIds:readonly string[]=[]) {
 const terms=words(normalizeObservation(text));
 const joined=' '+terms.join(' ')+' ';
 const unique=new Set(terms);
 const road=roadsideIntent(text);
 const transmissionTraffic=/\b(?:transmission|gearbox|dct|cvt)\b|(?:القير|ناقل الحركه)/u.test(joined)&&
   /\b(?:traffic|congestion|stop and go)\b|(?:ازدحام|الزحم|الازم)/u.test(joined)&&
   /\b(?:protect|maintain|preserve|avoid wear|extend|tips|care)\b|حافظ|حماي[هة]|صيان[هة]|نصائح|احمي/u.test(joined);
 return indexed.flatMap(({item,aliases})=>{
   if(item.applies&&!item.applies(vehicle))return [];
   if(item.id==='roadside-breakdown')return road.breakdown||road.requested?[{item,score:8}]:[];
   const lexical=Math.max(0,...aliases.map(alias=>joined.includes(' '+alias.join(' ')+' ')?3+alias.length:0));
   const semantic=Math.max(0,...aliases.map(alias=>{
     const meaningful=alias.filter(term=>!weakTerms.has(term));
     const hits=meaningful.filter(term=>unique.has(term)).length;
     return meaningful.length>=2&&hits>=2&&hits/meaningful.length>=.67 ? hits : 0;
   }));
   const score=lexical+semantic+(item.id==='secure-stop'&&transmissionTraffic?8:0)+(priorIds.includes(item.id)?3:0)+(item.applies&&lexical>0?2:0);
   return score>=2?[{item,score}]:[];
 }).sort((a,b)=>b.score-a.score||a.item.id.localeCompare(b.item.id)).slice(0,4).map(({item})=>item);
}
export function localizedFact(item:Guidance,language:DiagnosticLanguage,vehicle?:VehicleSnapshot) {
 const name=vehicle? [vehicle.make,vehicle.model,vehicle.year].join(' '):undefined;
 const prefix=item.id==='engine-oil-specification'&&name
   ? language==='ar'? 'بالنسبة إلى '+name+': ': 'For the '+name+': '
   : '';
 return {id:item.id,text:prefix+item[language],citation:item.citation};
}
