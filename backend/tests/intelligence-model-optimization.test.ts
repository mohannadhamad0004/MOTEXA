
import assert from 'node:assert/strict';
import test from 'node:test';
import {advisoryRouting,diagnosticRouting,inferenceMode} from '../src/intelligence/model-routing.js';
import {createOllamaProvider} from '../src/intelligence/ollama-provider.js';
import {AutomotiveKnowledge,type RankInput} from '../src/intelligence/knowledge-retrieval.js';

const endpoint='http://127.0.0.1:15678';
const base:RankInput={observations:['Do not transmit this private quote.'],vehicleFuel:'PETROL',
 candidates:[{id:'fixture-cause',system:'engine',cause:'Fixture possibility',rationale:'Fixture',supportingEvidence:[],contradictoryEvidence:[]}],
 questions:[{id:'observed',question:'Did it happen at idle?'}]};
const good=()=>Response.json({message:{content:JSON.stringify({causeIds:['fixture-cause'],questionIds:[],urgency:'UNKNOWN'})},
 done_reason:'stop',prompt_eval_count:21,eval_count:12,eval_duration:10e6,load_duration:5e6});
const mock=(handler:typeof globalThis.fetch)=>{const original=globalThis.fetch;globalThis.fetch=handler;return ()=>{globalThis.fetch=original;};};

test('routing explains sufficiency, budget admission, ambiguity and inspection without numeric confidence',()=>{
 const input={mode:'selective' as const,modelAvailable:true,workerFree:true,candidates:1,competing:false,questionTie:false,linkedAmbiguity:false};
 assert.equal(diagnosticRouting(input).reason,'CLEAR_DIFFERENTIAL');
 assert.equal(diagnosticRouting({...input,candidates:0}).path,'ABSTAIN_OR_INSPECT');
 assert.equal(diagnosticRouting({...input,competing:true}).reason,'COMPETING_HYPOTHESES');
 assert.equal(diagnosticRouting({...input,questionTie:true}).reason,'DISCRIMINATIVE_TIE');
 assert.equal(diagnosticRouting({...input,linkedAmbiguity:true}).reason,'AMBIGUOUS_LINKED_ANSWER');
 assert.equal(diagnosticRouting({...input,workerFree:false}).reason,'BUSY');
 assert.equal(diagnosticRouting({...input,mode:'rules'}).reason,'DISABLED');
 assert.equal(advisoryRouting('selective',true,1).reason,'REVIEWED_ANSWER_SUFFICIENT');
 assert.equal(inferenceMode('invalid'),'rules');
});

test('rank packets use structured observations without transmitting messages or history text',async()=>{
 const marker='attributed confidential free text';
 let rankInput:RankInput|undefined;
 const knowledge=new AutomotiveKnowledge(async input=>{
  rankInput=input;return {causeIds:[],questionIds:[],urgency:'UNKNOWN'};
 });
 await knowledge.assess({language:'en',observations:['The battery is dead after parking overnight. '+marker],
  history:[{requestId:'fixture-history',mode:'WORKSHOP',recordedAt:'2026-01-01',mechanicDiagnosis:'Battery dead overnight. '+marker}]});
 assert(rankInput);
 assert.equal(rankInput.historyContext,'RELEVANT_RECORDED_CONCEPTS');
 assert(!JSON.stringify(rankInput.structuredCandidates).includes(marker));
 assert.deepEqual(rankInput.observations,[]);
 assert(rankInput.structuredCandidates?.some(row=>row.support.some(evidence=>evidence.id==='flatBattery')));
});

test('transport uses bounded compact model input and records timing without response text',async()=>{
 let payload:any;
 const events:any[]=[];
 const restore=mock(async(_url,init)=>{payload=JSON.parse(String(init?.body));return good();});
 try{
  const provider=createOllamaProvider('qwen3:4b',endpoint,{isolated:true,onSample:s=>events.push(s)});
  await provider.rank(base);
  assert.equal(payload.think,false);
  assert.equal(payload.options.num_ctx,4096);
  assert(!JSON.stringify(payload).includes('private quote'));
  assert.equal(events[0].generatedTokens,12);
  assert.equal(events[0].generationMs,10);
  assert.equal(events[0].status,'completed');
  assert.equal('body' in events[0],false);
 }finally{restore();}
});

test('missing, overloaded, empty, malformed, ended and oversized model replies are rejected',async()=>{
 for(const [name,result] of [
  ['InferenceUnavailable',()=>new Response('',{status:404})],['InferenceBusy',()=>new Response('',{status:503})],
  ['InferenceInvalidOutput',()=>Response.json({message:{content:''}})],['SyntaxError',()=>new Response('{')],
  ['InferenceInvalidOutput',()=>Response.json({done_reason:'length',message:{content:'{}'}})],
  ['InferenceInvalidOutput',()=>new Response('x'.repeat(66000))],
 ] as const){
  const restore=mock(async()=>result());
  try{await assert.rejects(createOllamaProvider('qwen3:4b',endpoint,{isolated:true}).rank(base),{name});}
  finally{restore();}
 }
});

test('concurrency has no queue and cancelling an admitted request releases the slot',async()=>{
 const controller=new AbortController();
 let started!:()=>void;
 let calls=0;
 const begun=new Promise<void>(resolve=>started=resolve);
 const restore=mock(async(_url,init)=>{
  if(++calls>1)return good();
  started();
  return new Promise<Response>((_,reject)=>init?.signal?.addEventListener('abort',()=>reject(init.signal?.reason),{once:true}));
 });
 try{
  const provider=createOllamaProvider('qwen3:4b',endpoint,{isolated:true});
  const active=provider.rank({...base,signal:controller.signal});
  await begun;
  await assert.rejects(provider.rank(base),{name:'InferenceBusy'});
  controller.abort();
  await assert.rejects(active,{name:'AbortError'});
  await provider.rank(base);
  assert.equal(calls,2);
 }finally{restore();}
});

test('new calls respect local unavailability cooldown, but a timed-out slot can recover',async()=>{
 let calls=0;
 const restore=mock(async()=>{calls++;throw new TypeError('Simulated connection refused');});
 try{
  const provider=createOllamaProvider('qwen3:4b',endpoint,{isolated:true});
  await assert.rejects(provider.rank(base),{name:'TypeError'});
  await assert.rejects(provider.rank(base),{name:'InferenceUnavailable'});
  assert.equal(calls,1);
 }finally{restore();}
 const retry=mock(async(_url,init)=>{
  if(++calls>2)return good();
  return new Promise<Response>((_,reject)=>init?.signal?.addEventListener('abort',()=>reject(init.signal?.reason),{once:true}));
 });
 const keep=setInterval(()=>{},25);
 try{
  const provider=createOllamaProvider('qwen3:4b',endpoint,{isolated:true,rankBudgetMs:15});
  await assert.rejects(provider.rank(base),{name:'TimeoutError'});
  await provider.rank(base);
 }finally{clearInterval(keep);retry();}
});

