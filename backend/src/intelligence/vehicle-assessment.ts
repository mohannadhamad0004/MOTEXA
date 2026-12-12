import {asksForEquipment} from './automotive-assistant.js';
import {guidance,type Guidance} from './automotive-guidance.js';
import {detectHazards,safetyFinding} from './automotive-safety.js';
import type {DiagnosticLanguage,DiagnosticResult,SafetyFinding,VehicleSnapshot} from './contracts.js';
import {knowledgeRecords,type Citation} from './knowledge-base.js';

type Copy = readonly [en:string,ar:string];
type SectionId = 'findings'|'explanation'|'causes'|'inspections'|'maintenance'|'mechanic'|'parts'|'towing'|'missing'|'next'|'prevention'|'cost';
type ReportItem = {text:string; citations?:Citation[]};
export type VehicleAssessment = {
 language:DiagnosticLanguage; revision:number; turnsReviewed:number; createdAt:string;
 vehicle?:Pick<VehicleSnapshot,'make'|'model'|'year'|'fuel'>; safety:SafetyFinding;
 summary:string; sections:{id:SectionId;title:string;items:ReportItem[]}[];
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
const records=new Map(knowledgeRecords.map(record=>[record.id,record]));
const guidanceById=new Map(guidance.map(fact=>[fact.id,fact]));
const phraseKey=(text:string)=>text.trim().replace(/\s+/gu,' ').toLowerCase();
function unique(items:ReportItem[]) {
 return [...new Map(items.map(item=>[phraseKey(item.text),item])).values()];
}

export async function buildVehicleAssessment(input:AssessmentInput, rank?:AssessmentRanker):Promise<VehicleAssessment> {
 const {language,turns,vehicle}=input;
 const local=([en,ar]:Copy)=>language==='ar'?ar:en;
 const item=(copy:Copy):ReportItem=>({text:local(copy)});
 const latest=turns.at(-1);
 const diagnostics=turns.filter(turn=>turn.report?.assistant?.intent!=='ADVISORY');
 const lastDiagnostic=diagnostics.at(-1);
 const earlierSafety=turns.flatMap(turn=>turn.report?.safety?.codes??[]);
 const detected=turns.flatMap(turn=>detectHazards(turn.message));
 const hazards=new Set([...input.hazardCodes,...earlierSafety,...detected]);
 const storedUrgencies=turns.map(turn=>turn.report?.safety?.level);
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
 const advisory=turns.filter(turn=>turn.report?.assistant?.intent==='ADVISORY');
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
 const options=allFacts.slice(0,10);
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
 const findings=candidates.flatMap(({cause})=>cause.supportingEvidence.map(({excerpt})=>({text:excerpt})));
 const observations=diagnostics.filter(turn=>!turn.report?.answeredQuestion);
 if(observations.length){
   findings.push({text:observations.at(-1)!.message});
   if(observations.length>1)findings.push({text:observations[0].message});
 }
 add('findings',findings.slice(0,4));
 const next:ReportItem[]=[];
 if(urgent){
   add('towing',[item(['Once safely stopped, arrange roadside assistance or professional towing. Contact emergency services if there is immediate danger.',
     'بعد التوقف بأمان، اطلب مساعدة على الطريق أو سحبًا مهنيًا. اتصل بالطوارئ إذا كان هناك خطر مباشر.'])]);
   if(safety.codes.includes('TYRE_STRUCTURAL_DAMAGE')){
     add('parts',[item(['A tire may need replacement. Have the damage assessed before choosing a tire.',
       'قد يلزم استبدال الإطار. اطلب تقييم التلف قبل اختيار إطار بديل.'])]);
   }
   next.push(...safety.actions.map(text=>({text})));
 }else{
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
   add('causes',candidates.map(({record})=>({text:record.name[language]+' · '+record.explanation[language],citations:record.references})));
   const unanswered=new Set(candidates.flatMap(({cause})=>cause.missingInformation));
   const checks=candidates.flatMap(({record})=>record.questions.flatMap(question=>
     Object.values(question.prompt).some(text=>unanswered.has(text))&&!asksForEquipment(question.prompt[language])
      ?[{text:question.prompt[language],citations:record.references}]:[]));
   add('inspections',checks.slice(0,3));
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
   if(uncertain||latest?.report?.assistant?.source==='INSUFFICIENT_EVIDENCE'||!options.length&&!candidates.length){
     const question=latest?.report?.language===language?latest.report.followUpQuestions?.find(text=>!asksForEquipment(text)):undefined;
     add('missing',question?[{text:question}]:[item(['The exact symptom, when it happens, or the wording of any warning would help narrow the assessment.',
       'وصف العَرَض بدقة، وتوقيت حدوثه، أو نص أي تحذير يساعد على تضييق الاحتمالات.'])]);
   }
   if(selected.some(fact=>fact.hint==='maintenance')){
     add('prevention',[item(['Keep dated maintenance records so the next service can be checked against the vehicle schedule.',
       'احتفظ بسجل الصيانة المؤرّخ لمقارنة موعد الخدمة التالية بجدول المركبة.'])]);
   }
 }
 add('next',next);
 return {
   language,revision:input.revision,createdAt:new Date().toISOString(),turnsReviewed:turns.length,
   vehicle:vehicle?{make:vehicle.make,model:vehicle.model,year:vehicle.year,fuel:vehicle.fuel}:undefined,
   safety,summary:local(summary),sections,
 };
}
