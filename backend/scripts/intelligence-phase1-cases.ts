import type {DiagnosticLanguage,VehicleSnapshot} from '../src/intelligence/contracts.js';
type Label={topic:string;answer:RegExp;reference:string};
export type Scenario={id:string;language:DiagnosticLanguage;turns:string[];vehicle?:VehicleSnapshot;
 label?:Label;expectedCauses?:string[];urgency?:'EMERGENCY'|'STOP_DRIVING';abstain?:true;context?:true;
 followUp?:RegExp;need?:readonly [string,string];provenance:'source-backed'|'synthetic-unreviewed'};
const ftc='https://consumer.ftc.gov/articles/0211-auto-repair-basics';
const nhtsa='https://www.nhtsa.gov/vehicle-safety/tires';
const hyundai='https://ownersmanual.hyundai.com/docview/webhelp/Hyundai/5375bf28-c9d4-4116-920b-b92a819711e6/id714133a1790.html';
const catalog='https://www.hella.com/hotsecdocs/OBDII/dtc_db/codelists/en_p-codes.htm';
const sample=(scenario:Omit<Scenario,'provenance'>):Scenario=>({...scenario,provenance:scenario.label?'source-backed':'synthetic-unreviewed'});

// Locked independently of the previous diagnostic benchmark. No case has mechanic sign-off.
export const heldOutConversation=[
 sample({id:'pressure-not-sidewall',language:'en',turns:['Is the number on the tire sidewall the recommended tire pressure?'],
  label:{topic:'tire-pressure',answer:/placard|owner.?s manual|door (?:frame|label)/i,reference:nhtsa},need:['MAINTENANCE','POTENTIALLY_REQUIRED']}),
 sample({id:'oil-palestinian',language:'ar',turns:['كل قديش أغير الزيت؟ سيارتي مستعملة وما عندي دفتر الصيانة.'],
  label:{topic:'maintenance-interval',answer:/جدول|كتيّب|كتيب|دليل/,reference:ftc},need:['MAINTENANCE','POTENTIALLY_REQUIRED']}),
 sample({id:'prepurchase',language:'ar',turns:['هل تقرير الحوادث بكفي قبل ما أشتري سيارة مستعملة؟'],
  label:{topic:'used-car-inspection',answer:/فحص.{0,27}(?:مستقل|ميكانيك)|ميكانيك.{0,15}مستقل/,reference:'https://consumer.ftc.gov/articles/buying-used-car-dealer'},need:['MECHANIC','POTENTIALLY_REQUIRED']}),
 sample({id:'fitment-unclear',language:'ar',turns:['قطعة غيار من نفس موديل السيارة، هل بتركب أكيد؟'],
  label:{topic:'part-fit',answer:/رقم القطع|كتالوج|توافق/,reference:ftc},need:['PARTS','INSUFFICIENT_EVIDENCE']}),
 sample({id:'clear-drain',language:'en',turns:['Is clear water under the car just after using A/C normal?'],
  label:{topic:'ac-condensation',answer:/condens/i,reference:hyundai},need:['NO_IMMEDIATE_INTERVENTION','POTENTIALLY_REQUIRED']}),
 sample({id:'abs-pulse-normal',language:'en',turns:['Is brake pedal pulsation during ABS activation on gravel normal?'],
  label:{topic:'abs-pulse',answer:/normal|expected/i,reference:'https://www.fordservicecontent.com/Ford_Content/catalog/owner_guides/07f23og2e.pdf#page=178'},need:['NO_IMMEDIATE_INTERVENTION','POTENTIALLY_REQUIRED']}),
 sample({id:'tire-context',language:'en',turns:['How do I find the correct tire pressure?','And what about when it is cold?'],context:true,
  label:{topic:'tire-pressure',answer:/cold.{0,100}(?:placard|manual|pressure)|(?:placard|manual|pressure).{0,100}cold/is,reference:nhtsa}}),
 sample({id:'charging-context',language:'ar',turns:['شو وظيفة الدينمو وشحن البطارية؟','طيب إذا صار فيه خلل، هل يعني لازم أبدله؟'],context:true,
  label:{topic:'alternator-battery',answer:/شحن|بطاري|دينام|دينم|أسلاك/,reference:'https://www.hella.com/techworld/en/technical/car-electronics-and-electrics/starting-and-charging-system/checking-the-alternator/'}}),
 sample({id:'corrected-code',language:'en',turns:['It stored P0351.','Correction: no P0351. The stored code is P0715.'],
  expectedCauses:['transmission-speed-signal'],followUp:/scan|gear|record|engage/i,need:['MORE_INFORMATION','REQUIRED']}),
 sample({id:'multiple-dtcs',language:'en',turns:['P0720 is present alongside P0741. There is delayed engagement.'],
  expectedCauses:['transmission-speed-signal','converter-clutch-operation'],need:['MECHANIC','POTENTIALLY_REQUIRED']}),
 sample({id:'model3-transport',language:'en',vehicle:{make:'Tesla',model:'Model 3',year:2022,fuel:'ELECTRIC'},
  turns:['Can it be towed on its wheels, or does it need a flatbed?'],
  label:{topic:'model3-transport',answer:/all (?:four )?(?:wheels|tires) off|flatbed/i,reference:'https://www.tesla.com/ownersmanual/model3/en_us/GUID-FA9E3DC9-805C-45BD-A64D-C4B3F491B8C0.html'},need:['ROADSIDE','POTENTIALLY_REQUIRED']}),
 sample({id:'standalone-code-definition',language:'en',turns:['What does P0520 mean?'],
  label:{topic:'P0520',answer:/oil pressure.{0,55}(?:circuit|sensor|switch)/i,reference:catalog}}),
 sample({id:'red-brake-light',language:'en',turns:['The red brake warning remains on and the parking brake is off.'],urgency:'STOP_DRIVING',need:['ROADSIDE','REQUIRED']}),
 sample({id:'palestinian-fuel',language:'ar',turns:['في ريحة بنزين قوية بالسيارة، شو أعمل؟'],urgency:'STOP_DRIVING',need:['ROADSIDE','REQUIRED']}),
 sample({id:'brakes-sticky',language:'ar',turns:['البريك مش ماسك.','طيب هل أقدر أكمل عالبيت؟'],urgency:'EMERGENCY',need:['ROADSIDE','REQUIRED']}),
 sample({id:'vague-sound',language:'ar',turns:['في صوت مش قادر أحدد وين أو متى.'],abstain:true,followUp:/متى|ظروف|لوح|لمبة|لمبه/}),
 sample({id:'unsupported-chess',language:'en',turns:['How do I improve at chess openings?'],abstain:true}),
 sample({id:'unsupported-exact-spec',language:'en',turns:['Exactly how many liters of oil does my older car take?'],abstain:true}),
 sample({id:'new-topic-after-maintenance',language:'en',turns:['What does a maintenance schedule include?','What is an oxygen sensor?'],
  label:{topic:'oxygen-sensor',answer:/oxygen.{0,70}exhaust|exhaust.{0,70}oxygen/is,reference:'https://www.hella.com/techworld/us/technical/sensors-and-actuators/test-lambda-sensor/'}}),
] as const;
export const developmentConversation=[
 sample({id:'dev-alternator-explainer',language:'en',turns:['What is the alternator in a car?'],
  label:{topic:'alternator-battery',answer:/recharg|electrical|battery/i,reference:'https://www.hella.com/techworld/en/technical/car-electronics-and-electrics/starting-and-charging-system/checking-the-alternator/'}}),
 sample({id:'dev-coolant',language:'ar',turns:['شو يعني ثرموستات الرديتر؟'],
  label:{topic:'engine-cooling',answer:/حرار|تدفق|تبريد/,reference:'https://www.hella.com/techworld/uk/technical/car-cooling-system/cooling-system-check/'}}),
 sample({id:'dev-evap-feedback',language:'en',turns:['P0451 is the only new finding.'],expectedCauses:['evap-pressure-or-purge']}),
 sample({id:'dev-technical-unknown',language:'en',turns:['What year did my neighborhood open its library?'],abstain:true}),
] as const;
