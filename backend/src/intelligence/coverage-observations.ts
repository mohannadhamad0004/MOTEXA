import {assertedMatches,assertionAt,type Assertion,type EvidenceClause} from './evidence-language.js';
import type {Cue} from './knowledge-cues.js';

type EvidenceMatch={cue:Cue;assertion:Assertion;anchor?:EvidenceClause};
const rpmRise=/\b(?:revs?|rpm|engine speed|tachometer|rev counter)\b.{0,36}\b(?:increases?|rises?|goes? up|shoots? up|flares?|races?|jumps?|climbs?|surges?|up)\b|(?:لفات|اللفات|دورات المحرك|عداد اللفات|ار بي ام|\brpm\b).{0,28}(?:بتعلي|بعلي|بيعلي|ترتفع|بيرتفع|بتزيد|تزيد|بطلع|بيطلع|بتطلع)|(?:ترتفع|تزيد|بتعلى|بتزيد)\s+(?:دورات|لفات)\s+(?:المحرك|الماتور)/u;
const littleRoadSpeed=/\b(?:road speed|speed|vehicle speed|car|vehicle)\b.{0,16}\b(?:hardly|barely|does not|doesn't|won't|doesn't seem to)\b.{0,15}(?:change|increase|rise|picks? up|accelerat(?:e|es)|speeds? up|moves?)|\b(?:barely|hardly|does not|doesn't|won't) (?:accelerat(?:e|es)|picks? up speed|gains? (?:road )?speed|go any faster|move (?:any )?faster)\b|(?:السرعه|السياره|المركبه).{0,14}(?:بالكاد|يا دوب|ما|مش).{0,12}(?:بتزيد|تزيد|بتمشي اسرع|بتسرع)|(?:ما في|بدون|دون) زياده.{0,16}السرعه/u;
const parking=/\b(?:in neutral|in park|at idle|while stationary|parking brake on)\b|(?:على الحياد|عالحياد|وهي واقفه|اثناء الخمول)/u;
const tire=/\b(?:tyre|tire|wheel)\b|(?:كفر|اطار|عجل)/u;
const airLoss=/\b(?:los(?:es?|ing|t)|drops?|leaks?|goes? down|gets? low)\b.{0,16}\b(?:air|pressure|psi)\b|\b(?:air|pressure)\b.{0,15}\b(?:drops?|falls?|goes? down|keeps? leaking)\b|(?:بنقص|بينقص|بخسر|بنفس|بفضي|بنزل|ينخفض|يفقد).{0,13}(?:هوا|ضغط)|(?:الضغط|ضغطه|الهوا).{0,13}(?:بنقص|بينقص|بينزل|بنزل|ينخفض)/u;
const single=/\b(?:one|same|single|only (?:the |one )?|(?:left|right) (?:front|rear)|(?:front|rear) (?:left|right))\b|(?:يمين|شمال|يسار|واحد|نفس|لحاله|قدام|ورا)/u;
const recurrence=/\b(?:keeps?|repeatedly|every|each|again|recurrent|overnight|across several)\b|(?:كل|دايما|باستمرار|برجع|بيرجع|بعد كم يوم)/u;
const faceSelection=/\b(?:select|set|switch|choose|command)\w*\b.{0,34}\b(?:face|dashboard|panel|floor|feet|footwell)\b|(?:بختار|بحدد|بحط|اختار|اضبط|بضبط|بغير|اخترت|ضبطت|ظبطت).{0,30}(?:الوجه|الوجهه|الرجلين|الاقدام|الطبلون|الارضيه)/u;
const stuckDefrost=/\b(?:air|airflow|it)\b.{0,33}\b(?:(?:only|still).{0,21}(?:windshield|windscreen|defroster|defrost)|(?:windshield|windscreen|defroster|defrost).{0,9}only)\b|(?:الهوا|الهواء|التدفق).{0,22}(?:بس|فقط|لسه|بضل).{0,27}(?:القزاز|الزجاج|ازاله الضباب)|(?:القزاز|الزجاج).{0,10}(?:بس|فقط|لحاله|لحالها|وحده|وحدها)/u;
const defrostSelection=/\b(?:select(?:or|ed)?|set|switch|choose|on)\b.{0,32}\b(?:defrost|demist|windscreen|windshield)\b|(?:محطوط|مضبوط|المحدد|مختار|اخترت).{0,20}(?:ازاله الضباب|الزجاج الامامي|القزاز الامامي)/u;
const flowAtFeet=/\b(?:airflow|air)\b.{0,45}\b(?:feet|footwell|floor vents?)\b|(?:الهوا|الهواء|التدفق).{0,38}(?:اقدام|القدمين|اجري|الرجلين|الارضيه)/u;
const charging=/\b(?:charg\w*|plug\w*|station|connector)\b|(?:شحن|شاحن|محطه)/u;
const modes={ac:/\bac\b/u,dc:/\bdc\b|\b(?:fast|rapid) charg\w*\b|(?:شحن|الشحن) السريع/u};
const chargeFails=/\b(?:fails?|refuses?|won't|doesn't|does not|never) (?:to )?(?:start|begin|charge|connect|initiate)|\b(?:fails?|stops?|cuts? out|interrupt(?:s|ed|ions?)|rejected)\b|(?:ما|مش|لا|لم) (?:بدا|ببدأ|ببدا|ببلش|بشتغل|بيشتغل|يعمل|يبدأ|يبدا|يتم|بيشحن|بشحن|بقبل|بزبط)|(?:برفض|بيرفض|يرفض|بفصل|بيفصل)/u;
const chargeWorks=/\b(?:works?|charges? (?:fine|normally|successfully)|(?:charging|it) (?:is )?(?:fine|normal)|works? fine)\b|(?:شغال|بشحن (?:منيح|عادي|تمام)|بيشحن (?:عادي|منيح)|شحن طبيعي)/u;
const educational=/^(?:what is|what does|how (?:does|do)|compare|explain)\b|^(?:ما الفرق|شو الفرق|كيف يعمل|ماذا يعني|شو يعني)(?:\s|$)/u;

export function coverageObservations(clause:EvidenceClause,previous?:EvidenceClause):EvidenceMatch[]{
 if(clause.hypothetical||educational.test(clause.normalized))return [];
 const at=(part:EvidenceClause,pattern:RegExp)=>assertedMatches(part,pattern).length>0;
 const roadLags=(part:EvidenceClause)=>assertedMatches(part,littleRoadSpeed,true).length>0;
 const sameReport=previous&&previous.message===clause.message&&
   previous.sentence>=clause.sentence-1&&previous.attribution===clause.attribution&&
   previous.timing===clause.timing&&!previous.hypothetical;
 const pair=sameReport?[clause,previous]:[clause];
 const find=(pattern:RegExp)=>pair.find(part=>at(part,pattern));
 const result:EvidenceMatch[]=[];
 if(roadLags(clause)&&!find(parking)){
   const anchor=find(rpmRise);
   if(anchor)result.push({cue:'drivelineSlip',assertion:'PRESENT',anchor:anchor===clause?undefined:anchor});
 }
 if(at(clause,rpmRise)&&!roadLags(clause)&&sameReport&&roadLags(previous)&&!find(parking)){
   result.push({cue:'drivelineSlip',assertion:'PRESENT',anchor:previous});
 }
 if(at(clause,tire)&&at(clause,airLoss)&&at(clause,single)&&at(clause,recurrence)){
   result.push({cue:'tirePressureLoss',assertion:'PRESENT'});
 }
 if(at(clause,flowAtFeet)&&find(defrostSelection)){
   result.push({cue:'ventModeMismatch',assertion:'PRESENT'});
 }
 if(at(clause,stuckDefrost)){
   const adjacentSelection=previous&&previous.message===clause.message&&previous.sentence===clause.sentence&&
     previous.attribution===clause.attribution&&previous.timing==='UNSPECIFIED'&&
     clause.timing==='CURRENT'&&!previous.hypothetical&&at(previous,faceSelection);
   const anchor=find(faceSelection)??(adjacentSelection?previous:undefined);
   if(anchor)result.push({cue:'ventModeMismatch',assertion:'PRESENT',anchor:anchor===clause?undefined:anchor});
 }
 const named=Object.entries(modes).filter(([,pattern])=>at(clause,pattern));
 const refersToCharging=at(clause,charging)||sameReport&&at(previous,charging);
 if(named.length===1&&refersToCharging){
   const ok=chargeWorks.exec(clause.normalized);
   const fail=chargeFails.exec(clause.normalized);
   const ac=named[0][0]==='ac';
   if(fail){
     // "Will not start charging" is the failure predicate; a preceding denial still scopes it.
     const assertion=assertionAt(clause,fail.index,fail[0].length,true);
     result.push({cue:ac?'evAcChargeFailure':'evDcChargeFailure',assertion});
   }else if(ok){
     const assertion=assertionAt(clause,ok.index,ok[0].length);
     if(assertion==='PRESENT'){
       result.push({cue:ac?'evAcChargeWorks':'evDcChargeWorks',assertion});
       if(clause.correction)result.push({cue:ac?'evAcChargeFailure':'evDcChargeFailure',assertion:'ABSENT'});
     }
   }
 }
 return result;
}
