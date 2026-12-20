import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildVehicleAssessment} from '../src/intelligence/vehicle-assessment.js';
import {AutomotiveKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import type {DiagnosticResult,VehicleSnapshot} from '../src/intelligence/contracts.js';

const vehicle:VehicleSnapshot={make:'Toyota',model:'Corolla',year:2021,fuel:'PETROL'};
const report=(overrides:Partial<DiagnosticResult>={}):DiagnosticResult=>({
 conversationId:'case',language:'en',generation:'MODEL',reportedSymptoms:[],possibleCauses:[],
 followUpQuestions:[],confirmedDiagnosis:null,safety:{level:'UNKNOWN',source:'NONE',codes:[],actions:[],warning:null},...overrides,
});
const advisory=(topic:string,normalCondition=false)=>report({assistant:{intent:'ADVISORY',source:'OLLAMA',
 text:'Saved answer',topics:[topic],citations:[],normalCondition}});

test('combines early and recent advisory topics in the selected language, with no repair or towing recommendation', async()=>{
 const turns=[{message:'How do I check tire pressure?',report:advisory('tire-pressure')},
  ...Array.from({length:25},()=>({message:'What about the oil schedule?',report:advisory('maintenance-interval')})),
  {message:'Clear water after A/C. Is that normal?',report:advisory('ac-condensation',true)}];
 const result=await buildVehicleAssessment({language:'ar',revision:27,hazardCodes:[],vehicle,turns},
  async()=>({ids:['made-up-source']}));
 assert.equal(result.turnsReviewed,27);
 assert.equal(result.vehicle?.model,'Corolla');
 assert.match(result.summary,/طبيعي/);
 assert.ok(result.sections.some(section=>section.id==='maintenance'&&section.items.some(item=>item.citations?.[0]?.id==='nhtsa-tirewise')));
 assert.ok(result.sections.some(section=>section.id==='explanation'&&section.items[0].citations?.[0]?.publisher==='Hyundai'));
 assert.ok(!result.sections.some(section=>['causes','mechanic','parts','towing'].includes(section.id)));
});

test('emergency keeps precedence across later topics and skips report inference',async()=>{
 let calls=0;
 const result=await buildVehicleAssessment({language:'en',revision:3,hazardCodes:[],turns:[
  {message:'The brake pedal goes to the floor.',report:report()},
  {message:'Is the A/C supposed to drain water?',report:advisory('ac-condensation',true)},
  {message:'What about the next oil change?',report:advisory('maintenance-interval')},
 ]},async()=>{calls++;return {ids:[]};});
 assert.equal(calls,0);
 assert.equal(result.safety.level,'EMERGENCY');
 assert.ok(result.sections.some(section=>section.id==='towing'));
 assert.ok(result.sections.some(section=>section.id==='next'));
 assert.ok(!result.sections.some(section=>section.id==='explanation'));
});

test('a newer uncertain assessment does not promote previous hypotheses',async()=>{
 const observations=['I feel vibration at highway speed.'];
 const knowledge=await new AutomotiveKnowledge().assess({language:'en',observations});
 assert.ok(knowledge.possibleCauses.length);
 const diagnosed=report({knowledge:{status:'GROUNDED',ranking:'LOCAL_RULES',reportedCodes:[],differential:knowledge.possibleCauses}});
 const newer=report({followUpQuestions:['When did you first notice the new symptom?']});
 const result=await buildVehicleAssessment({language:'en',revision:2,hazardCodes:[],vehicle,turns:[
  {message:observations[0],report:diagnosed},{message:'That vibration is gone. I noticed something different.',report:newer},
 ]});
 assert.ok(result.sections.some(section=>section.id==='missing'));
 assert.ok(!result.sections.some(section=>['causes','parts','mechanic'].includes(section.id)));
});

test('current grounded causes keep citations and encourage confirmation before paying for a part',async()=>{
 const observations=['The steering wheel vibrates when braking.'];
 const knowledge=await new AutomotiveKnowledge().assess({language:'en',observations});
 const result=await buildVehicleAssessment({language:'en',revision:1,hazardCodes:[],vehicle,turns:[{
  message:observations[0],report:report({knowledge:{status:'GROUNDED',ranking:'LOCAL_RULES',reportedCodes:[],differential:knowledge.possibleCauses}}),
 }]});
 assert.ok(result.sections.find(section=>section.id==='causes')?.items[0].citations?.length);
 assert.ok(result.sections.some(section=>section.id==='cost'));
 assert.ok(!result.sections.some(section=>section.id==='parts'||section.id==='towing'));
 assert.equal(result.serviceGuidance?.find(need=>need.kind==='MECHANIC')?.status,'POTENTIALLY_REQUIRED');
 assert.equal(result.serviceGuidance?.find(need=>need.kind==='PARTS')?.status,'INSUFFICIENT_EVIDENCE');
});

test('localizes stored guidance for mechanic, potential parts and towing on a tire warning',async()=>{
 const result=await buildVehicleAssessment({language:'ar',revision:1,vehicle,hazardCodes:['TYRE_STRUCTURAL_DAMAGE'],
  turns:[{message:'Tire sidewall bulge',report:report()}]});
 const guidance=result.serviceGuidance??[];
 assert.deepEqual(guidance.map(need=>[need.kind,need.status]),[
  ['MECHANIC','REQUIRED'],['PARTS','POTENTIALLY_REQUIRED'],['ROADSIDE','REQUIRED'],
 ]);
 assert.ok(guidance.every(need=>/\p{Script=Arabic}/u.test(need.reason)));
});

test('saved assessments use completed turns, cache by language, update on new turns and reject stale writes',async()=>{
 process.env.DATABASE_URL='postgresql://fixture:fixture@127.0.0.1:1/never_connect';
 const {generateVehicleAssessment,readVehicleAssessment,readDiagnosticCase}=await import('../src/intelligence/case-store.js');
 const {prisma}=await import('../src/prisma.js');
 const rawRecord={id:'case',ownerId:'owner',vehicleSnapshot:vehicle,hazardCodes:[],revision:2};
 type Stored=DiagnosticResult & {vehicleAssessments?:Record<string,{revision:number}>};
 const turns=[{id:'one',revision:1,message:'Tire pressure?',status:'COMPLETE',createdAt:new Date(),report:advisory('tire-pressure') as Stored},
   {id:'two',revision:2,message:'Oil schedule?',status:'COMPLETE',createdAt:new Date(),report:advisory('maintenance-interval') as Stored}];
 const db={
  $queryRaw:async (_query:TemplateStringsArray,...args:unknown[])=>args.length===2&&args[1]==='owner'?[{id:'case'}]:[],
  intelligenceCase:{findUniqueOrThrow:async()=>({...rawRecord}),findFirst:async()=>({...rawRecord})},
  intelligenceTurn:{
   findFirst:async()=>turns.at(-1),
   findMany:async({orderBy}:{orderBy:{revision:string}})=>orderBy.revision==='asc'?[...turns]:[...turns].reverse(),
   update:async({where:{id},data}:{where:{id:string};data:{report:Stored}})=>{turns.find(turn=>turn.id===id)!.report=data.report;},
  },
 };
 Object.defineProperty(prisma,'$transaction',{configurable:true,value:(fn:(tx:typeof db)=>Promise<unknown>)=>fn(db)});
 Object.defineProperty(prisma,'$queryRaw',{configurable:true,value:async(_query:TemplateStringsArray,lang:string,_sameLang:string,_id:string,owner:string)=>{
  if(owner!=='owner')return [];
  return [{currentRevision:turns.at(-1)!.revision,
   assessment:[...turns].reverse().find(turn=>turn.report.vehicleAssessments?.[lang])?.report.vehicleAssessments?.[lang]??null}];
 }});
 for(const key of ['intelligenceCase','intelligenceTurn'] as const)
  Object.defineProperty(prisma,key,{value:db[key],configurable:true});
 let ranking=0;
 const rank=async()=>{ranking++;return {ids:[]};};
 await assert.rejects(generateVehicleAssessment('intruder','case','en'),{code:'CONVERSATION_NOT_FOUND'});
 const before=await readVehicleAssessment('owner','case','en');
 assert.equal(before.assessment,null);
 const initial=await generateVehicleAssessment('owner','case','en',rank);
 assert.equal(initial.currentRevision,2);
 assert.deepEqual(await generateVehicleAssessment('owner','case','en',rank),initial);
 assert.equal(ranking,1);
 await generateVehicleAssessment('owner','case','ar',rank);
 assert.equal(turns[1].report.vehicleAssessments?.en.revision,2);
 assert.equal(turns[1].report.vehicleAssessments?.ar.revision,2);
 assert.equal(turns[1].report.assistant?.topics[0],'maintenance-interval');
 const chat=await readDiagnosticCase('owner','case');
 assert.ok(!JSON.stringify(chat).includes('vehicleAssessments'));
 turns.push({id:'three',revision:3,message:'Now my A/C drains water.',status:'COMPLETE',createdAt:new Date(),report:advisory('ac-condensation')});
 rawRecord.revision=3;
 const stale=await readVehicleAssessment('owner','case','en');
 assert.equal(stale.assessment?.revision,2);
 assert.equal(stale.currentRevision,3);
 await assert.rejects(generateVehicleAssessment('owner','case','en',async()=>{
  rawRecord.revision=4;
  return {ids:[]};
 }),{code:'ASSESSMENT_CASE_UPDATED'});
 assert.equal(turns[2].report.vehicleAssessments,undefined);
 const updated=await generateVehicleAssessment('owner','case','en');
 assert.equal(updated.assessment.turnsReviewed,3);
 assert.equal(updated.assessment.revision,3);
});

test('report types separate knowledge and social turns, with bilingual emergency findings',async()=>{
 const knowledge=await buildVehicleAssessment({language:'en',revision:2,hazardCodes:[],turns:[
  {message:'Compare Boxer, V6, and inline-six engines.',report:{...advisory(''),assistant:{
    intent:'ADVISORY',source:'GEMINI',topics:[],citations:[],text:'A Boxer is flat. Inline-six and V6 engines differ in packaging.'}}},
  {message:'Thanks!',report:advisory('')},
 ]});
 assert.equal(knowledge.kind,'KNOWLEDGE');
 assert.deepEqual(knowledge.services,[]);
 assert.ok(knowledge.sections.some(section=>section.id==='discussion'&&section.items.some(item=>item.text.includes('Boxer'))));
 assert.ok(!JSON.stringify(knowledge).includes('Thanks'));
 const emergency=await buildVehicleAssessment({language:'ar',revision:2,hazardCodes:[],turns:[
  {message:'The brake pedal goes to the floor.',report:report()},
  {message:'شكرًا',report:advisory('')},
 ]});
 assert.equal(emergency.kind,'EMERGENCY');
 assert.ok(emergency.sections.find(section=>section.id==='findings')?.items.some(item=>/الكبح|الفرامل/u.test(item.text)));
 assert.ok(emergency.services?.some(service=>service.mode==='EMERGENCY'&&service.status==='REQUIRED'));
 assert.ok(!JSON.stringify(emergency).includes('شكرًا'));
});

test('report keeps an explicit issue change separate and does not report a greeting as a symptom',async()=>{
 const result=await buildVehicleAssessment({language:'en',revision:3,hazardCodes:[],turns:[
  {message:'The engine shakes at idle.',report:report()},
  {message:'New problem: the engine cranks but will not start.',report:report()},
  {message:'Hello!',report:report()},
 ]});
 assert.equal(result.kind,'DIAGNOSTIC');
 assert.ok(result.sections.find(section=>section.id==='earlier')?.items.some(item=>/idle/i.test(item.text)));
 assert.ok(!result.sections.find(section=>section.id==='findings')?.items.some(item=>/idle|hello/i.test(item.text)));
});


test('cross-language saved answers appear in the report and on exported PDF pages',async()=>{
 const {assessmentPdf}=await import('../src/intelligence/assessment-pdf.js');
 const answer='محرك بوكسر منخفض، والمحرك المستقيم سلس.';
 const result=await buildVehicleAssessment({language:'en',revision:4,hazardCodes:[],
  vehicle:{make:'Porsche',model:'911 Carrera',year:2024,fuel:'PETROL'},
  turns:[{message:'قارن Boxer وV6 وInline-6',report:report({language:'ar',assistant:{
   intent:'ADVISORY',source:'GEMINI',text:answer,topics:[],citations:[],
  }})}]});
 assert.equal(result.kind,'KNOWLEDGE');
 assert.ok(result.sections.some(section=>section.id==='comparison'));
 const pdf=await assessmentPdf(result);
 const content=[...pdf.toString('latin1').matchAll(/\/ActualText <FEFF([0-9A-F]+)>/g)]
   .map(([,value])=>Buffer.from(value,'hex').swap16().toString('utf16le')).join('\n');
 assert.ok(content.includes(answer));
 for(const section of result.sections){
  assert.ok(content.includes(section.title));
  for(const item of section.items)assert.ok(content.includes(item.text));
 }
});
