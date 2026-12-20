import {diagnosticConcepts} from './diagnostic-concepts.js';
import {normalizeSignal,type Cue} from './knowledge-cues.js';
import {assertionAt,type EvidenceClause} from './evidence-language.js';
import type {DiagnosticLanguage,VehicleSnapshot} from './contracts.js';
import type {ObservationAnalysis,StructuredEvidence} from './structured-evidence.js';
import type {Question} from './knowledge-base.js';

const sharedConcepts=Object.entries(diagnosticConcepts).map(([id,[description]])=>({id,description}));
const extraConcepts=[
  ['roughIdle','Engine runs unevenly while stationary or idling'],
  ['brakeVibration','Vehicle or brake pedal shakes specifically during braking'],
  ['noCrank','Starter does not rotate the engine'],
  ['crankNoStart','Starter rotates the engine but it does not start'],
  ['slowCrank','Starter rotates the engine unusually slowly'],
  ['weakAirflow','Low airflow from the selected cabin vents'],
  ['weakAc','Normal airflow but insufficient cabin cooling'],
  ['flatBattery','The low-voltage battery cannot support a start'],
  ['drivelineSlip','Engine speed increases without a similar road speed increase'],
  ['chargingWarning','Charging-system warning is reported'],
  ['weakCabinHeat','Cabin heater insufficient'],
  ['transmissionManual','Manual transmission explicitly stated'],
  ['transmissionAutomatic','Automatic transmission explicitly stated'],
  ['evAcChargeFailure','Reported plug-in charging failure explicitly limited to AC'],
  ['evDcChargeFailure','Reported plug-in charging failure explicitly limited to DC'],
].map(([id,description])=>({id,description}));
const definitions=[...sharedConcepts,...extraConcepts];
const allowed=new Set(definitions.map(cue=>cue.id));
const requestForAdvice=/^(?:what (?:is|does)|how (?:does|do I)|explain|compare|should I|ما (?:معنى|الفرق)|شو يعني|ايش يعني|كيف (?:يعمل|اشتغل)|متى (?:اغير|يجب)|هل (?:يجب|تنصح))/iu;
const complaint=/\b(?:my|our|this|the)\s+(?:car|van|truck|vehicle|engine|gearbox|steering|charger|brakes?)\b|\b(?:i (?:hear|notice|noticed|feel|felt|saw|smell)|when i)\b|سيارت[ييه]|السيار[هة]|المركب[هة]|الماتور|المحرك|القير|الفتيس|الدركسون|الدركسيون|البريك|الفرامل|المكيف|الشاحن|البطاري[هة]|لما ادعس|بسمع|بشم|لاحظت|بصير معي/u;
const pureCode=/^\s*[pcbu][0-3][0-9a-f]{3}[\s.!?؟]*$/iu;
const deniedCorrection=/\b(?:not|never|no|wasn.t|isn.t)\b|(?:^|\s)(?:مش|ما|لا|لم|بلا|بدون|ليس)(?:\s|$)/u;

const confirmations:Partial<Record<Cue,readonly [string,string]>>={
  powerLoss:['Did the vehicle accelerate more slowly than usual when you pressed the accelerator?','هل السيارة بتتسارع أبطأ من المعتاد لما تدعس بنزين؟'],
  throttleStumble:['Did you feel a distinct hesitation or jolt while pressing the accelerator?','حسّيت بتقطيع أو نتعة واضحة وقت الدعس؟'],
  roughIdle:['Was the engine running unevenly while the vehicle was stationary?','المحرك كان ببرجل والسيارة واقفة؟'],
  coldRoughRunning:['Did the engine run unevenly just after a cold start?','المحرك برجل أول تشغيله وهو بارد؟'],
  shiftJolt:['Did the jolt happen at the moment the transmission changed gear?','النتعة صارت بنفس لحظة تبديل الغيار؟'],
  takeoffShudder:['Did it shake just as the vehicle first moved from a stop?','الرجفة كانت بأول لحظة تحرك من الوقفة؟'],
  rangeDown:['Is the electric range lower than usual over similar trips?','المدى الكهربائي صار أقل من المعتاد في مشاوير متشابهة؟'],
  weakAirflow:['Was the amount of air coming out of the vents reduced?','كمية الهوا اللي طالعة من الفتحات حسيّتها أقل؟'],
  weakAc:['Was airflow normal but the vent air warmer than expected?','قوة الهوا طبيعية، بس الهوا من الفتحات أدْفى من المتوقع؟'],
  turnClick:['Did you hear repeated clicks while turning the vehicle?','سمعت طقطقة متكررة وإنت بتلف بالسيارة؟'],
};
export const observationConfirmations:Question[]=Object.entries(confirmations).map(([id,[en,ar]])=>({
  id:'confirm-observation-'+id,prompt:{en,ar},answeredBy:[id as Cue],driverObservation:true,confirmsCue:id as Cue,
}));

export type ObservationContext={
  vehicle?:Pick<VehicleSnapshot,'make'|'model'|'year'|'fuel'>;
  dialogue:readonly {message:string;followUp?:string}[];
  answeredQuestion?:string;
};
export type ObservationRequest={language:DiagnosticLanguage;clauses:readonly string[];
  concepts:readonly {id:string;description:string}[];signal?:AbortSignal;context?:ObservationContext};
export type ObservationModel=(input:ObservationRequest)=>Promise<unknown>;
export type LanguageAssist={analysis:ObservationAnalysis;status:'ACCEPTED_SELECTION'|'REJECTED'|'NOT_USED';nominated:Cue[]};

export function canAssistLanguage(message:string,analysis:ObservationAnalysis){
  const value=normalizeSignal(message).trim();
  const latest=analysis.latest.evidence;
  return value.length>=12&&!requestForAdvice.test(value)&&!pureCode.test(value)&&complaint.test(value)&&
    !latest.some(item=>item.kind==='DTC'&&item.assertion==='PRESENT')&&
    latest.filter(item=>item.kind==='SYMPTOM'&&item.assertion==='PRESENT').length<2;
}

function clauseChoices(analysis:ObservationAnalysis){
  return analysis.latest.clauses.filter(clause=>!clause.hypothetical&&
    clause.timing!=='HISTORICAL'&&clause.attribution!=='OTHER_VEHICLE').slice(-6);
}

function validate(raw:unknown,clauses:readonly EvidenceClause[],analysis:ObservationAnalysis){
  if(!raw||typeof raw!=='object'||!('observations' in raw)||!Array.isArray(raw.observations)||raw.observations.length>4){
    throw new Error('Invalid model observation envelope');
  }
  const proposed:StructuredEvidence[]=[];
  for(const item of raw.observations){
    if(!item||typeof item!=='object'||!allowed.has(item.concept)||!Number.isInteger(item.clause)||
      typeof item.quote!=='string'||item.quote.length<4||item.quote.length>240)continue;
    const clause=clauses[item.clause];
    if(!clause||!clause.text.includes(item.quote)||deniedCorrection.test(clause.normalized))continue;
    const normalizedQuote=normalizeSignal(item.quote);
    const index=normalizeSignal(clause.text).indexOf(normalizedQuote);
    if(index<0||assertionAt(clause,index,normalizedQuote.length)!=='PRESENT')continue;
    if(analysis.latest.evidence.some(existing=>existing.id===item.concept)||proposed.some(existing=>existing.id===item.concept))continue;
    const start=clause.start+clause.text.indexOf(item.quote);
    proposed.push({id:item.concept,kind:'SYMPTOM',system:'vehicle',assertion:'UNCERTAIN',source:'MODEL_OBSERVATION',
      excerpt:item.quote,span:{start,end:start+item.quote.length},observation:clause.message,
      timing:clause.timing,attribution:clause.attribution,conditions:[],correction:false});
  }
  return proposed;
}

export async function assistLanguage(model:ObservationModel,message:string,language:DiagnosticLanguage,
  analysis:ObservationAnalysis,signal?:AbortSignal,context?:ObservationContext):Promise<LanguageAssist>{
  const result=(status:LanguageAssist['status'],items:StructuredEvidence[]=[]):LanguageAssist=>({
    status,nominated:items.map(item=>item.id as Cue),analysis:items.length?{
      evidence:[...analysis.evidence,...items],latest:{...analysis.latest,evidence:[...analysis.latest.evidence,...items]},
    }:analysis,
  });
  if(!canAssistLanguage(message,analysis))return result('NOT_USED');
  const clauses=clauseChoices(analysis);
  if(!clauses.length)return result('NOT_USED');
  try{
    const input={language,clauses:clauses.map(clause=>clause.text.slice(0,300)),concepts:definitions,signal,context};
    const items=validate(await model(input),clauses,analysis);
    return result(items.length?'ACCEPTED_SELECTION':'NOT_USED',items);
  }catch{
    signal?.throwIfAborted();
    return result('REJECTED');
  }
}
