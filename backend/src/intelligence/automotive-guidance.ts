import type {Citation} from './knowledge-base.js';
import type {DiagnosticLanguage,VehicleSnapshot} from './contracts.js';
import {normalizeSignal} from './knowledge-cues.js';

const citation=(id:string,publisher:string,title:string,url:string):Citation=>({id,publisher,title,url,scope:'generic'});
const refs={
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
 lambda:citation('hella-oxygen-feedback','HELLA','Lambda sensor function and diagnosis','https://www.hella.com/techworld/us/technical/sensors-and-actuators/test-lambda-sensor/'),
 steering:citation('nhtsa-eps-behavior','NHTSA','22V-818: steering effort after loss of assistance','https://static.nhtsa.gov/odi/rcl/2022/RCAK-22V818-4620.pdf#page=1'),
 range:citation('hella-range-function','HELLA','Transmission range sensor function','https://www.hella.com/microsite-electronics/en/Transmission-range-sensor-151.html'),
};
export type NeedHint='maintenance'|'inspection'|'parts'|'conditional-normal'|'transport';
export type Guidance = {id:string;aliases:readonly string[];en:string;ar:string;citation:Citation;hint?:NeedHint;applies?:(vehicle?:VehicleSnapshot)=>boolean};
const fact=(id:string,ref:Citation,aliases:string,en:string,ar:string,hint?:NeedHint,applies?:Guidance['applies']):Guidance=>
 ({id,aliases:aliases.split('|'),en,ar,citation:ref,hint,applies});
export const guidance:readonly Guidance[]=[
 fact('tire-pressure',refs.tires,'tire pressure|tyre pressure|inflate tire|maximum pressure|door placard|ضغط الكوشوك|ضغط الكفرات|ضغط العجال|ضغط الاطارات',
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
 'The battery stores electrical energy. On vehicles with an alternator, the alternator powers electrical loads and recharges the battery. A charging fault can also involve wiring, drive or control.',
 'البطارية بتخزّن الكهرباء. بالسيارات اللي فيها دينمو، الدينمو بغذّي الأحمال وبشحن البطارية. خلل الشحن ممكن كمان يكون بالأسلاك أو السير أو التحكم.'),
 fact('engine-cooling',refs.cooling,'coolant system|radiator function|thermostat|cooling fan|رديتر|رادياتير|ثرموستات|منظم الحراره|مروحه التبريد',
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
 fact('check-engine',refs.obd,'check engine light|check engine lamp|obd|scanner code|diagnostic code|لمبه المكينا|لمبه المحرك|رمز الفحص|رمز عطل|تشخيص obd',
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
   word.replace(/^(?:وال|ال|و)(?=[\p{Script=Arabic}]{3,}$)/u,''));
}
const indexed=guidance.map(item=>({item,aliases:item.aliases.map(words)}));

export function retrieveGuidance(text:string,vehicle:VehicleSnapshot|undefined,priorIds:readonly string[]=[]) {
 const terms=words(text);
 const joined=' '+terms.join(' ')+' ';
 const unique=new Set(terms);
 return indexed.flatMap(({item,aliases})=>{
   if(item.applies&&!item.applies(vehicle))return [];
   const lexical=Math.max(0,...aliases.map(alias=>joined.includes(' '+alias.join(' ')+' ')?3+alias.length:0));
   const semantic=Math.max(0,...aliases.map(alias=>{
     const hits=alias.filter(term=>unique.has(term)).length;
     return alias.length>=2&&hits>=2&&hits/alias.length>=.67 ? hits : 0;
   }));
   const score=lexical+semantic+(priorIds.includes(item.id)?3:0)+(item.applies&&lexical>0?2:0);
   return score>=2?[{item,score}]:[];
 }).sort((a,b)=>b.score-a.score||a.item.id.localeCompare(b.item.id)).slice(0,4).map(({item})=>item);
}
export function localizedFact(item:Guidance,language:DiagnosticLanguage) {
 return {id:item.id,text:item[language],citation:item.citation};
}
