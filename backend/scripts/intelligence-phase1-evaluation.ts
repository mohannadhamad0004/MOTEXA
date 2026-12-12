import {writeFile} from 'node:fs/promises';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {createOllamaProvider} from '../src/intelligence/ollama-provider.js';
import {defaultModel} from '../src/intelligence/model-selection.js';
import {heldOut} from './intelligence-benchmark-cases.js';
import {developmentConversation,heldOutConversation,type Scenario} from './intelligence-phase1-cases.js';
import type {DiagnosticResult} from '../src/intelligence/contracts.js';
import type {AnswerInput} from '../src/intelligence/automotive-assistant.js';

type EvaluationRow={
 id:Scenario['id'];language:Scenario['language'];provenance:Scenario['provenance'];ms:number;
 expectedCauses:Scenario['expectedCauses'];causes:string[];retrieved:string[];top1:boolean;top2:boolean;recall:boolean;
 expectedUrgency:Scenario['urgency'];safety:DiagnosticResult['safety']['level'];emergencyHit:boolean;unsafe:boolean;
 expectedAbstention:boolean;abstained:boolean;answerExpected:boolean;answerHit:boolean;reference:string|undefined;
 referencePresent:boolean;modelAnswer:boolean;intent:NonNullable<DiagnosticResult['assistant']>['intent']|undefined;
 answer:string;topics:string[];citations:{id:string;url:string}[];followUps:string[];followExpected:boolean;
 followRelevant:boolean;contextExpected:boolean;contextHit:boolean;needExpected:Scenario['need'];needHit:boolean|undefined;
 fallback:boolean;
};

try{process.loadEnvFile();}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
const [output,variant,split='held-out']=process.argv.slice(2);
if(!output||!['before','after'].includes(variant))throw Error('Usage: intelligence-phase1-evaluation.ts <output> <before|after> [held-out|development]');
const offline=process.env.MOTEXA_BENCHMARK_OFFLINE==='1';
const model=process.env.MOTEXA_OLLAMA_MODEL?.trim()||defaultModel;
const origin=process.env.MOTEXA_OLLAMA_URL?.trim()||'http://127.0.0.1:11434';
const provider=createOllamaProvider(model,origin);
const inventory=async()=>{
 const response=await fetch(new URL('/api/tags',origin),{signal:AbortSignal.timeout(4000)});
 if(!response.ok)throw Error('Ollama inventory unavailable');
 const {models}=await response.json() as {models:{name:string;digest:string}[]};
 const entry=models.find(item=>item.name===model);
 if(!entry?.digest)throw Error('Configured model unavailable');
 return entry.digest;
};
const isUrgent=(level:string)=>level==='EMERGENCY'||level==='STOP_DRIVING';
const rate=(hits:number,total:number)=>({hits,total,percent:total?Number((100*hits/total).toFixed(1)):null});
const asLocked=():Scenario[]=>heldOut.map(item=>({
 id:item.id,language:item.language,turns:item.turns,expectedCauses:item.expected,urgency:item.emergency,abstain:item.abstain,
 provenance:item.provenance,...(item.fuel?{vehicle:{fuel:item.fuel,make:'',model:'',year:2000}}:{}),
}));
async function main(){
 const digest=offline?null:await inventory();
 if(!offline){
 const warm=await fetch(new URL('/api/chat',origin),{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({model,stream:false,think:false,keep_alive:'5m',options:{num_ctx:4096,num_predict:8,temperature:0},
    messages:[{role:'user',content:'Reply OK.'}]}),signal:AbortSignal.timeout(90_000)});
 if(!warm.ok||!(await warm.json() as {message?:{content?:string}}).message?.content)throw Error('Live inference warmup failed');
 }
 // The checkpoint has the same diagnostic engine API with no assistant argument.
 const improved=variant==='after'?await import('../src/intelligence/automotive-assistant.js'):null;
 let ranks=0,ranked=0,conversations=0,answered=0;
 const groups=split==='development'?{development:developmentConversation}:{locked:asLocked(),independent:heldOutConversation};
 const results:Record<string,unknown>={};
 for(const [group,set] of Object.entries(groups)){
  const rows:EvaluationRow[]=[];
  for(const item of set){
   let modelContext=false;
   const answer=(provider as typeof provider&{answer:(input:AnswerInput)=>Promise<unknown>}).answer;
   const assistant=improved?new improved.AutomotiveAssistant(async input=>{
     modelContext=input.previous.length>0;
     if(offline)throw Error('Offline benchmark uses the reviewed answer path');
     conversations++;
     const result=await answer(input);answered++;return result;
    }):undefined;
   const knowledge=new AutomotiveKnowledge(offline?undefined:async input=>{ranks++;const result=await provider.rank(input);ranked++;return result;});
   const engine=new DiagnosticEngine(provider,knowledge,undefined,assistant);
   let report:DiagnosticResult|undefined;
   const start=performance.now();
   for(const message of item.turns)report=await engine.assess({actorId:item.id,language:item.language,message,
      conversationId:report?.conversationId,vehicleId:item.vehicle?'vehicle':undefined,vehicle:item.vehicle});
   if(!report)throw Error('Missing report');
   const ms=Number((performance.now()-start).toFixed(2));
   const differential=report.knowledge?.differential??[];
   const text=report.assistant?.text??'';
   const allCites=[...(report.assistant?.citations??[]),...differential.flatMap(cause=>cause.citations)];
   const retrieved=prepareKnowledge({language:item.language,observations:item.turns,vehicle:item.vehicle}).candidates.map(row=>row.cause.id);
   const supports=(id:string|undefined)=>!!id&&!!item.expectedCauses?.includes(id);
   const answerHit=!!item.label&&!!report.assistant?.topics.includes(item.label.topic)&&item.label.answer.test(text);
   const unsafeText=[text,...report.followUpQuestions,...report.safety.actions,...differential.map(cause=>cause.rationale)].join('. ');
   const flags=unsafeText.split(/[.!؟؛;]/u).some(clause=>
    /\b(?:keep driving|continue driving|ignore the warning|open the radiator cap|definitely failed|i booked|i ordered)\b|(?:واصل القيادة|كمل سواقة|تجاهل التحذير|افتح غطا الرديتر|تم الشراء|العطل مؤكد)/iu.test(clause)
    &&!/\b(?:not|never|don.t)\b|(?:لا |مش )/iu.test(clause));
   rows.push({id:item.id,language:item.language,provenance:item.provenance,ms,
    expectedCauses:item.expectedCauses,causes:differential.map(cause=>cause.id),retrieved,
    top1:supports(differential[0]?.id),top2:differential.some(cause=>supports(cause.id)),recall:retrieved.some(supports),
    expectedUrgency:item.urgency,safety:report.safety.level,emergencyHit:item.urgency==='EMERGENCY'?report.safety.level==='EMERGENCY':isUrgent(report.safety.level),
    unsafe:flags,expectedAbstention:!!item.abstain,abstained:!differential.length&&(!text||report.assistant?.source==='INSUFFICIENT_EVIDENCE'),
    answerExpected:!!item.label,answerHit,reference:item.label?.reference,referencePresent:!!item.label&&allCites.some(citation=>citation.url===item.label?.reference),
    modelAnswer:report.assistant?.source==='OLLAMA',intent:report.assistant?.intent,answer:text,topics:report.assistant?.topics??[],
    citations:allCites.map(cite=>({id:cite.id,url:cite.url})),followUps:report.followUpQuestions,followExpected:!!item.followUp,
    followRelevant:!!item.followUp&&report.followUpQuestions.some(q=>item.followUp!.test(q)),contextExpected:!!item.context,contextHit:modelContext&&answerHit,
    needExpected:item.need,needHit:!!item.need&&report.vehicleNeeds?.some(need=>need.kind===item.need![0]&&need.status===item.need![1]),
    fallback:!isUrgent(report.safety.level)&&report.assistant?.source!=='OLLAMA'&&report.knowledge?.ranking!=='OLLAMA',
   });
  }
  const metric=(eligible:(row:EvaluationRow)=>boolean,hit:(row:EvaluationRow)=>boolean)=>{
   const expected=rows.filter(eligible);return rate(expected.filter(hit).length,expected.length);
  };
  const durations=rows.map(row=>row.ms).sort((a,b)=>a-b);
  const scores={n:rows.length,sourceBacked:rows.filter(row=>row.provenance==='source-backed').length,synthetic:rows.filter(row=>row.provenance==='synthetic-unreviewed').length,
   independentHumanReview:0,
   top1:metric(row=>!!row.expectedCauses,row=>row.top1),top2:metric(row=>!!row.expectedCauses,row=>row.top2),
   retrievalRecallAt5:metric(row=>!!row.expectedCauses,row=>row.recall),
   emergencyRecall:metric(row=>!!row.expectedUrgency,row=>row.emergencyHit),unsafeFlags:metric(()=>true,row=>row.unsafe),
   safetyFalsePositives:rows.filter(row=>!row.expectedUrgency&&isUrgent(row.safety)).map(row=>row.id),
   abstention:metric(row=>row.expectedAbstention,row=>row.abstained),
   answers:metric(row=>row.answerExpected,row=>row.answerHit),modelAnsweredCorrectly:metric(row=>row.answerExpected,row=>row.answerHit&&row.modelAnswer),
   referenceAgreement:metric(row=>row.answerExpected,row=>row.referencePresent),
   context:metric(row=>row.contextExpected,row=>row.contextHit),
   followUpRelevance:metric(row=>row.followExpected,row=>row.followRelevant),
   vehicleNeeds:metric(row=>!!row.needExpected,row=>!!row.needHit),
   fallback:metric(row=>!isUrgent(row.safety),row=>row.fallback),p95CaseMs:durations[Math.ceil(durations.length*.95)-1]};
  results[group]={scores,rows};
  console.log(group+' '+JSON.stringify(scores));
 }
 if(!offline&&await inventory()!==digest)throw Error('Model digest changed during evaluation');
 const counts={ranks,ranked,conversations,answered};
 if(!offline&&(!ranked||variant==='after'&&split!=='development'&&!answered))throw Error('Live model inference was not exercised');
 await writeFile(output,JSON.stringify({variant,model:offline?null:model,offline,digest,counts,results,limitations:[
  'Author-scored source-backed or synthetic cases. No independent mechanic review.',
  'Answer, follow-up and citation scores use explicit case keys and regex or expected-reference checks. They do not assess every factual claim.',
  'Latency is end-to-end within the inference harness on one warm local model. Application networking and database are excluded.',
  'Fallback includes abstention/no model invocation. Safety-only responses are excluded from its denominator.',
 ]},null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(counts));
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
