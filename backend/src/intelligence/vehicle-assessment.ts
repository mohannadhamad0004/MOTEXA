import {asksForEquipment,assessVehicleNeeds,type VehicleNeed} from './automotive-assistant.js';
import {guidance,type Guidance} from './automotive-guidance.js';
import {evaluateSafetyEvidence,requiresEmergencyResponders,safetyFinding} from './automotive-safety.js';
import type {DiagnosticLanguage,DiagnosticResult,SafetyFinding,VehicleSnapshot} from './contracts.js';
import {knowledgeRecords,type Citation} from './knowledge-base.js';
import {socialIntent,startsIndependentIssue} from './diagnostic-engine.js';
import {extractStructuredEvidence} from './structured-evidence.js';
import {decideService} from './service-decision.js';
import {reportLayoutEvidence} from './report-layout-evidence.js';
import {normalizeSignal} from './knowledge-cues.js';
import type {DecisionTrace} from './diagnostic-explanation.js';

type Copy = readonly [en:string,ar:string];
type SectionId = 'findings'|'explanation'|'causes'|'inspections'|'maintenance'|'mechanic'|'parts'|'towing'|'missing'|'next'|'prevention'|'cost'|'earlier'|'discussion'|'comparison';
type ReportItem = {text:string; citations?:Citation[]; language?:DiagnosticLanguage};
export const assessmentFormatVersion=2;
export type VehicleAssessment = {
 formatVersion?:number;
 kind?:'KNOWLEDGE'|'DIAGNOSTIC'|'EMERGENCY';
 services?:{mode:'ONLINE'|'ON_SITE'|'WORKSHOP'|'PARTS'|'TOWING'|'EMERGENCY';status:'REQUIRED'|'RECOMMENDED'|'CONDITIONAL'|'INSUFFICIENT_EVIDENCE';reason:string}[];
 language:DiagnosticLanguage; revision:number; turnsReviewed:number; createdAt:string;
 vehicle?:Pick<VehicleSnapshot,'make'|'model'|'year'|'fuel'>; safety:SafetyFinding;
 summary:string; decisionTrace?:DecisionTrace; serviceGuidance?:VehicleNeed[]; sections:{id:SectionId;title:string;items:ReportItem[]}[];
};
type AssessmentTurn = {message:string; report:DiagnosticResult|null};
export type AssessmentInput = {
 language:DiagnosticLanguage; revision:number; turns:AssessmentTurn[]; vehicle?:VehicleSnapshot;
 hazardCodes:readonly string[]; modelUrgency?:'EMERGENCY'|'STOP_DRIVING';
};
export type AssessmentRanker = (input:{
 options:{id:string;text:string}[]; currentQuestion:string;
})=>Promise<unknown>;

const labels:Record<SectionId,Copy>={
 findings:['Reported observations','الملاحظات المبلّغ عنها'],
 earlier:['Earlier, separate concerns','مسائل سابقة ومنفصلة'],
 discussion:['Questions and saved answers','الأسئلة والإجابات المحفوظة'],
 comparison:['Engine layout comparison','مقارنة ترتيب المحركات'],
 explanation:['What this may mean','ماذا قد يعني ذلك'],
 causes:['Possible causes','الأسباب المحتملة'],
 inspections:['What to have checked','ما يستحق الفحص'],
 maintenance:['Maintenance','الصيانة'],
 mechanic:['When a mechanic may help','متى يفيد الميكانيكي'],
 parts:['Spare parts','قطع الغيار'],
 towing:['Roadside assistance','المساعدة على الطريق'],
 missing:['Information still needed','المعلومات الناقصة'],
 next:['Next steps in order','الخطوات التالية بالترتيب'],
 prevention:['Prevention','الوقاية'],
 cost:['Avoid unnecessary expenses','تجنّب المصاريف غير الضرورية'],
};
const specialtyLabels:Record<string,Copy>={
 PETROL_ENGINES:['Petrol engines','محركات البنزين'],DIESEL_ENGINES:['Diesel engines','محركات الديزل'],
 ELECTRIC_VEHICLES:['Electric vehicles','المركبات الكهربائية'],TRANSMISSION:['Transmission','ناقل الحركة'],
 AUTO_ELECTRICAL:['Auto electrical','كهرباء السيارات'],SUSPENSION:['Suspension and chassis','التعليق والهيكل'],
};
const symptomLabels:Record<string,Copy>={
 roughIdle:['Uneven engine idle','خمول غير منتظم للمحرك'],
 brakeVibration:['Vibration during braking','اهتزاز عند الفرملة'],
 roadVibration:['Vibration while moving','اهتزاز أثناء السير'],
 misfire:['Engine misfire symptoms','تقطّع في عمل المحرك'],
 crankNoStart:['Engine cranks without starting','المحرك يدور دون أن يشتغل'],
 noCrank:['Engine does not crank','المحرك لا يدور عند التشغيل'],
 slowCrank:['Slow cranking','دوران بطيء عند التشغيل'],
 fuelOdor:['Fuel odor','رائحة وقود'],
 overheating:['Engine overheating','ارتفاع حرارة المحرك'],
 powerLoss:['Loss of engine power','فقدان قوة المحرك'],
 chargingWarning:['Charging warning','تحذير نظام الشحن'],
};
const conditionLabels:Record<string,Copy>={
 idle:['at idle','عند الخمول'],braking:['under braking','عند الفرملة'],
 accelerating:['under acceleration','عند التسارع'],coasting:['while coasting','أثناء السير دون تسارع'],
 stationary:['at a standstill','أثناء الوقوف'],cold:['when cold','والمحرك بارد'],hot:['when hot','والمحرك ساخن'],
 highway:['at highway speed','على سرعة الطريق السريع'],
};
const records=new Map(knowledgeRecords.map(record=>[record.id,record]));
const guidanceById=new Map(guidance.map(fact=>[fact.id,fact]));
const phraseKey=(text:string)=>text.trim().replace(/\s+/gu,' ').toLowerCase();
function unique(items:ReportItem[]) {
 return [...new Map(items.map(item=>[phraseKey(item.text),item])).values()];
}

function isKnowledgeComparison(message:string){
 const text=normalizeSignal(message.trim());
 const compares=/^(?:(?:please )?(?:compare|contrast)\b|(?:what is|what's|explain) the difference between\b|(?:قارن|ما الفرق بين|شو الفرق بين|ايش الفرق بين|اشرح الفرق بين)(?=\s))/u;
 const personalObservation=/\b(?:my|our) (?:car|vehicle|engine|brakes?|gearbox)|\b(?:i|we) (?:noticed|heard|felt|feel|smell|saw)\b|سيارتي|مركبتي|محرك سيارتي|لاحظت|سمعت|شفت|عندي/u;
 return compares.test(text)&&!personalObservation.test(text);
}

export async function buildVehicleAssessment(input:AssessmentInput, rank?:AssessmentRanker):Promise<VehicleAssessment> {
 const {language,turns,vehicle}=input;
 const local=([en,ar]:Copy)=>language==='ar'?ar:en;
 const item=(copy:Copy):ReportItem=>({text:local(copy)});
 const relevant=turns.filter(turn=>!socialIntent(turn.message));
 const latest=relevant.at(-1);
 const issueStart=relevant.map(turn=>startsIndependentIssue(turn.message)).lastIndexOf(true);
 const knowledgeTurn=(turn:AssessmentTurn)=>turn.report?.assistant?.intent==='ADVISORY'||isKnowledgeComparison(turn.message);
 const diagnostics=relevant.slice(Math.max(issueStart,0)).filter(turn=>turn.report&&!knowledgeTurn(turn));
 const lastDiagnostic=diagnostics.at(-1);
 const hasCurrentTrace=!!latest?.report?.decisionTrace;
 const olderSafety=hasCurrentTrace?[]:turns.flatMap(turn=>turn.report?.safety?.codes??[]);
 const hazards=new Set(evaluateSafetyEvidence(turns.map(turn=>turn.message),[...input.hazardCodes,...olderSafety]).codes);
 const storedUrgencies=turns.flatMap(turn=>turn.report?.safety?.source==='MODEL_SCREENING'||!hasCurrentTrace?[turn.report?.safety?.level]:[]);
 const modelUrgency=input.modelUrgency??(storedUrgencies.includes('EMERGENCY')?'EMERGENCY':
   storedUrgencies.includes('STOP_DRIVING')?'STOP_DRIVING':
   lastDiagnostic?.report?.safety?.level==='CAUTION'?'CAUTION':undefined);
 const safety=safetyFinding(hazards,language,modelUrgency);
 const urgent=safety.level==='EMERGENCY'||safety.level==='STOP_DRIVING';
 const sections:VehicleAssessment['sections']=[];
 const add=(id:SectionId,items:ReportItem[])=>{
  const entries=unique(items);
  if(entries.length)sections.push({id,title:local(labels[id]),items:entries});
 };
 const candidates=urgent?[]:(lastDiagnostic?.report?.knowledge?.differential??[]).flatMap(cause=>{
  const record=records.get(cause.id);
  return record?[{record,cause}]:[];
 });
 const confirmedNormal=latest?.report?.assistant?.normalCondition===true;
 const normal=confirmedNormal&&!urgent&&diagnostics.length===0;
 const uncertain=!!lastDiagnostic&&!candidates.length&&!urgent;
 const advisory=relevant.filter(knowledgeTurn);
 const kind=urgent?'EMERGENCY':lastDiagnostic?'DIAGNOSTIC':'KNOWLEDGE';
 const matchesLanguage=(value:string)=>/\p{Script=Arabic}/u.test(value)===(language==='ar');
 const facts=new Map<string,Guidance>();
 for(const turn of advisory){
  const labels=turn.report?.assistant?.topics??[];
  const matches=labels.length?labels.flatMap(id=>{
    const fact=guidanceById.get(id);
    return fact&&(!fact.applies||fact.applies(vehicle))?[fact]:[];
   }):[];
  for(const fact of matches){
    facts.delete(fact.id);
    facts.set(fact.id,fact);
  }
 }
 const allFacts=[...facts.values()].reverse();
 // Consider every completed turn, then keep the input and output bounded for the local model.
 const options=kind==='KNOWLEDGE'?allFacts.slice(0,10):[];
 let selected=options.slice(0,6);
 let summary:Copy;
 if(urgent){
   summary=['The conversation contains a serious warning. Follow the safety guidance before considering diagnosis or repairs.',
    'تتضمن المحادثة تحذيرًا خطيرًا. اتبع إرشادات السلامة قبل التفكير في التشخيص أو الإصلاح.'];
 }else if(candidates.length){
   summary=['The reported signs support possible causes. An inspection or further observations are needed to confirm the fault.',
    'تدعم العلامات المُبلّغ عنها أسبابًا محتملة. يلزم فحص أو ملاحظات إضافية لتأكيد العطل.'];
 }else if(normal){
   summary=['The behavior you described may be normal under the conditions below. A change in those conditions needs reassessment.',
    'قد يكون السلوك الموصوف طبيعيًا ضمن الظروف المذكورة أدناه. تغيّر هذه الظروف يستدعي إعادة التقييم.'];
 }else if(uncertain||!options.length||latest?.report?.assistant?.source==='INSUFFICIENT_EVIDENCE'){
   summary=['The available details are insufficient for a reliable assessment of the concern.',
    'التفاصيل المتاحة لا تكفي لتقييم هذا القلق بصورة موثوقة.'];
 }else{
   summary=['This report summarizes the automotive guidance relevant to your questions.',
    'يلخّص هذا التقرير الإرشادات المتعلقة بأسئلتك عن المركبة.'];
 }
 if(!urgent&&rank&&options.length>1){
   try{
     const result=await rank({options:options.map(fact=>({id:fact.id,text:fact[language]})),currentQuestion:latest?.message.slice(0,450)??''});
     const ids=(result as {ids?:unknown}|null)?.ids;
     const allowed=new Map(options.map(fact=>[fact.id,fact]));
     if(Array.isArray(ids)&&ids.length<=options.length&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&allowed.has(id))){
       const ranked=ids.map(id=>allowed.get(id)!);
       selected=[...ranked,...options.filter(fact=>!ids.includes(fact.id))].slice(0,6);
     }
   }catch{
     // Source-backed guidance is still available when the local model cannot rank it.
   }
 }
 const textFor=(fact:Guidance):ReportItem=>({text:fact[language],citations:[fact.citation]});
 const observed=(messages:string[])=>[...new Map(extractStructuredEvidence(messages)
   .filter(entry=>entry.attribution!=='OTHER_VEHICLE'&&['PRESENT','ABSENT'].includes(entry.assertion))
   .map(entry=>[[entry.id,entry.timing,entry.triggeringConditions?.join(',')].join(':'),entry])).values()];
 const formatObservation=(entry:ReturnType<typeof observed>[number]):ReportItem[]=>{
   if(entry.kind==='DTC')return [{text:local(['Reported code','الرمز المبلّغ عنه'])+' · '+entry.id}];
   const name=symptomLabels[entry.id];
   if(!name&&!matchesLanguage(entry.excerpt))return [];
   const label=entry.assertion==='ABSENT'?local(['Reported absent','أفاد المستخدم بعدم حدوثه']):
     entry.timing==='HISTORICAL'?local(['Previously reported','أُبلغ عنه سابقًا']):local(['Reported present','أفاد المستخدم بحدوثه']);
   const conditions=[...new Set(entry.conditions)].flatMap(id=>conditionLabels[id]?[local(conditionLabels[id])]:[]);
   return [{text:[label,name?local(name):entry.excerpt,...conditions].join(' · ')}];
 };
 const observations=observed(diagnostics.map(turn=>turn.message));
 const findings=urgent?safety.codes.flatMap(code=>{
   const warning=safetyFinding(new Set([code]),language).warning;
   return warning?[{text:warning}]:[];
 }):observations.flatMap(formatObservation);
 if(!urgent&&lastDiagnostic?.report?.answeredQuestion&&matchesLanguage(lastDiagnostic.message)&&
   matchesLanguage(lastDiagnostic.report.answeredQuestion)){
   findings.push({text:lastDiagnostic.report.answeredQuestion+' · '+lastDiagnostic.message});
 }
 add('findings',findings.slice(-12));
 if(!urgent&&issueStart>0)add('earlier',observed(relevant.slice(0,issueStart)
   .filter(turn=>!knowledgeTurn(turn)).map(turn=>turn.message)).flatMap(formatObservation).slice(-6));
 const next:ReportItem[]=[];
 if(urgent){
   if(!requiresEmergencyResponders(safety.codes))add('towing',[item(['Once safely stopped, arrange roadside assistance or professional towing. Contact emergency services if there is immediate danger.',
     'بعد التوقف بأمان، اطلب مساعدة على الطريق أو سحبًا مهنيًا. اتصل بالطوارئ إذا كان هناك خطر مباشر.'])]);
   if(safety.codes.includes('TYRE_STRUCTURAL_DAMAGE')){
     add('parts',[item(['A tire may need replacement. Have the damage assessed before choosing a tire.',
       'قد يلزم استبدال الإطار. اطلب تقييم التلف قبل اختيار إطار بديل.'])]);
   }
   next.push(...safety.actions.map(text=>({text})));
 }else{
   if(kind==='KNOWLEDGE'){
     add('comparison',reportLayoutEvidence(advisory.map(turn=>turn.message),language,vehicle));
     const discussion=advisory.flatMap(turn=>{
       const answer=turn.report?.assistant;
       const originalLanguage=turn.report?.language??(matchesLanguage(turn.message)?language:language==='ar'?'en':'ar');
       const question=turn.message.trim();
       const text=answer?.intent==='ADVISORY'&&answer.source!=='INSUFFICIENT_EVIDENCE'&&answer.text.trim();
       if(text&&answer)return [{text:question+'\n\n'+text,citations:answer.citations,language:originalLanguage}];
       return question?[{text:question+'\n\n'+local([
         'No verified answer was saved for this question.',
         'لم تُحفظ إجابة موثّقة لهذا السؤال.',
       ]),language:originalLanguage}]:[];
     });
     add('discussion',discussion);
   }
   add('explanation',selected.filter(fact=>!['maintenance','transport','parts'].includes(fact.hint??'')).map(textFor));
   const maintenance=selected.filter(fact=>fact.hint==='maintenance').map(textFor);
   if(maintenance.length||candidates.length){
     const history=turns.flatMap(turn=>turn.report?.maintenanceHistory?.entries??[]);
     const recent=Array.from(new Map(history.map(entry=>[entry.requestId,entry])).values())
       .sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt)).slice(0,2);
     for(const entry of recent){
       const when=new Date(entry.recordedAt);
       if(Number.isNaN(when.valueOf()))continue;
       const date=new Intl.DateTimeFormat(language,{dateStyle:'medium',timeZone:'UTC'}).format(when);
       const kind=entry.mode==='WORKSHOP'?local(['Previous workshop visit','زيارة ورشة سابقة']):
         local(['Previous mobile service','خدمة متنقلة سابقة']);
       maintenance.push({text:[kind,date].join(' · ')});
     }
   }
   add('maintenance',maintenance);
   add('parts',selected.filter(fact=>fact.hint==='parts').map(textFor));
   add('towing',selected.filter(fact=>fact.hint==='transport').map(textFor));
   const hypotheses=lastDiagnostic?.report?.decisionTrace?.hypotheses??[];
   add('causes',candidates.map(({record})=>{
     const hypothesis=hypotheses.find(entry=>entry.id===record.id);
     const notes=(evidence:NonNullable<typeof hypothesis>['support'])=>[...new Set(evidence
       .filter(entry=>matchesLanguage(entry.excerpt)).map(entry=>entry.excerpt.trim()))];
     const support=hypothesis?notes(hypothesis.support):[];
     const conflicts=hypothesis?notes(hypothesis.conflicts):[];
     return {text:[record.name[language]+' · '+(hypothesis?.explanation[language]??record.explanation[language]),
       support.length?local(['Supporting observations','الملاحظات الداعمة'])+': '+support.join(' / '):'',
       conflicts.length?local(['Conflicting observations','الملاحظات المعارضة'])+': '+conflicts.join(' / '):'',
     ].filter(Boolean).join('\n'),citations:hypothesis?.sources.map(source=>source.citation)??record.references};
   }));
   const unanswered=new Set(candidates.flatMap(({cause})=>cause.missingInformation));
   const checks=candidates.flatMap(({record})=>record.questions.flatMap(question=>
     Object.values(question.prompt).some(text=>unanswered.has(text))&&!asksForEquipment(question.prompt[language])
      ?[{text:question.prompt[language],citations:record.references}]:[]));
   const trace=lastDiagnostic?.report?.decisionTrace;
   const inspections=trace?.hypotheses.map(hypothesis=>({text:hypothesis.professionalInspection[language],
     citations:hypothesis.sources.filter(source=>source.role==='SYSTEM_GUIDANCE').map(source=>source.citation)}));
   add('inspections',inspections?.length?inspections:checks.slice(0,3));
   add('missing',hypotheses.flatMap(hypothesis=>hypothesis.missing).map(missing=>({text:missing.question[language]})));
   const need=lastDiagnostic?.report?.vehicleNeeds?.find(need=>need.kind==='MECHANIC');
   const specialties=(need?.specialties??[]).flatMap(id=>specialtyLabels[id]?[local(specialtyLabels[id])]:[]);
   if(candidates.length){
     add('mechanic',[item(['A mechanic can compare the reported symptoms with inspection findings before recommending a repair.',
       'يمكن للميكانيكي مقارنة الأعراض المبلّغ عنها بنتائج الفحص قبل اقتراح إصلاح.']),
       ...(specialties.length?[{text:specialties.join(' · ')}]:[])]);
     next.push(item(['Give the mechanic the symptom pattern and ask what finding would confirm the suspected cause.',
       'أخبر الميكانيكي بنمط الأعراض واسأله عن النتيجة التي ستؤكد السبب المحتمل.']));
     add('cost',[item(['Ask for the finding that supports replacing a part before authorizing the work.',
       'اطلب نتيجة الفحص التي تدعم استبدال القطعة قبل الموافقة على العمل.'])]);
   }
   if(kind==='DIAGNOSTIC'&&(uncertain||latest?.report?.assistant?.source==='INSUFFICIENT_EVIDENCE'||!options.length&&!candidates.length)){
     const question=latest?.report?.language===language?latest.report.followUpQuestions?.find(text=>!asksForEquipment(text)):undefined;
     if(!sections.some(section=>section.id==='missing'))add('missing',question?[{text:question}]:[item(['The exact symptom, when it happens, or the wording of any warning would help narrow the assessment.',
       'وصف العَرَض بدقة، وتوقيت حدوثه، أو نص أي تحذير يساعد على تضييق الاحتمالات.'])]);
   }
   if(selected.some(fact=>fact.hint==='maintenance')){
     add('prevention',[item(['Keep dated maintenance records so the next service can be checked against the vehicle schedule.',
       'احتفظ بسجل الصيانة المؤرّخ لمقارنة موعد الخدمة التالية بجدول المركبة.'])]);
   }
 }
 add('next',next);
 const latestReport=urgent?latest?.report:lastDiagnostic?.report;
 const assessedNeeds=latestReport?assessVehicleNeeds({...latestReport,language,safety},
   {language,message:(urgent?latest:lastDiagnostic)?.message??'',vehicle},selected.flatMap(fact=>fact.hint?[fact.hint]:[])):[];
 const serviceKinds=['MECHANIC','PARTS','ROADSIDE'] as const;
 const serviceGuidance:VehicleNeed[]=serviceKinds.map(kind=>{
   const need=assessedNeeds.find(entry=>entry.kind===kind);
   if(kind==='ROADSIDE'&&requiresEmergencyResponders(safety.codes)){
     return {kind,status:'INSUFFICIENT_EVIDENCE',reason:local(['Follow the emergency instructions first. Arrange vehicle transport after responders address the immediate danger.',
       'اتبع تعليمات الطوارئ أولًا. رتّب نقل المركبة بعد ما تتعامل الجهات المختصّة مع الخطر المباشر.'])};
   }
   if(need)return need;
   return {kind,status:'INSUFFICIENT_EVIDENCE',reason:local(['The reported details do not establish this need yet.',
     'التفاصيل المتاحة لسه ما بتحدد إذا هالخدمة لازمة.'])};
 });
 const services:NonNullable<VehicleAssessment['services']>=[];
 if(latestReport&&kind!=='KNOWLEDGE'){
   const decision=decideService({...latestReport,language,safety,vehicleNeeds:assessedNeeds},vehicle,
     {messages:(urgent?relevant:diagnostics).map(turn=>turn.message)});
   const modes=['ONLINE','ON_SITE','WORKSHOP','PARTS','TOWING'] as const;
   if(decision.primary==='EMERGENCY')services.push({mode:'EMERGENCY',status:'REQUIRED',reason:decision.reason});
   for(const mode of modes){
     const next=decision.next.find(step=>step.mode===mode);
     const parts=mode==='PARTS'?assessedNeeds.find(need=>need.kind==='PARTS'&&need.status==='POTENTIALLY_REQUIRED'):undefined;
     services.push({mode,status:decision.primary===mode?(mode==='TOWING'?'REQUIRED':'RECOMMENDED'):
       next||parts?'CONDITIONAL':'INSUFFICIENT_EVIDENCE',
       reason:decision.primary===mode?[
         decision.reason,
         ...(['ONLINE','ON_SITE','WORKSHOP'].includes(mode)&&findings.length?[
           local(['Have the vehicle details, symptom timing and any recorded warning or code ready for the provider.',
             'جهّز بيانات المركبة وظروف ظهور الأعراض وأي تحذير أو رمز مسجّل قبل التواصل مع مقدم الخدمة.']),
         ]:[]),
       ].join(' '):next?.condition??parts?.reason??local([
         'The current evidence does not establish a need for this service.',
         'الأدلة الحالية لا تثبت الحاجة إلى هذه الخدمة.',
       ])});
   }
 }
 const concern=urgent?(findings[0]?.text??safety.warning):findings[0]?.text;
 const comparison=sections.find(section=>section.id==='comparison');
 const description=kind==='KNOWLEDGE'&&!normal
   ?comparison?.items.at(-1)?.text.split('\n').slice(1).join('\n')||
     advisory.find(turn=>turn.report?.assistant?.source!=='INSUFFICIENT_EVIDENCE'&&turn.report?.assistant?.text)
       ?.report?.assistant?.text.split(/\n\s*\n/u)[0]||
     local(['The available sources do not establish an answer to the questions in this conversation.',
       'المراجع المتاحة لا تكفي للإجابة عن الأسئلة في هذه المحادثة.'])
   :local(summary);
 return {
   formatVersion:assessmentFormatVersion,kind,services,language,revision:input.revision,createdAt:new Date().toISOString(),turnsReviewed:turns.length,
   vehicle:vehicle?{make:vehicle.make,model:vehicle.model,year:vehicle.year,fuel:vehicle.fuel}:undefined,
   safety,summary:concern?concern+'\n'+description:description,serviceGuidance:kind==='KNOWLEDGE'?[]:serviceGuidance,sections,
   ...(kind!=='KNOWLEDGE'&&latest?.report?.decisionTrace?{decisionTrace:{...(urgent?latest.report.decisionTrace:lastDiagnostic?.report?.decisionTrace??latest.report.decisionTrace),
     revision:input.revision,safety:{...latest.report.decisionTrace.safety,finding:safety,establishedBy:safety.source},
     ...(urgent?{outcome:'SAFETY_ONLY' as const,hypotheses:[],followUpIds:[]}:{})}}:{}),
 };
}
