import assert from 'node:assert/strict';
import {test} from 'node:test';
import {detectHazards,safetyFinding} from '../src/intelligence/automotive-safety.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge, prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';

test('bilingual concepts, separated evidence and negated codes',()=>{
 const ar=prepareKnowledge({language:'ar',observations:['المروحة هواها ضعيف في كل السرعات. ما في P0530.']});
 assert.equal(ar.candidates[0]?.cause.id,'hvac-airflow');
 assert.deepEqual(ar.reportedCodes,[]);
 const en=prepareKnowledge({language:'en',observations:['Very little air out of the vents.','The low air flow is no longer happening.']});
 assert.ok(en.candidates.every(item=>item.cause.id!=='ac-cooling'));
});

test('bulletin requires documented year, model, fuel and engine code',()=>{
 const vehicle={make:'Volkswagen',model:'Golf',year:2012,fuel:'DIESEL',engine:'CJAA'};
 const ids=(data:typeof vehicle)=>prepareKnowledge({language:'en',vehicle:data,observations:['P0401']}).candidates.map(item=>item.cause.id);
 assert.ok(ids(vehicle).includes('vw-golf-egr-filter'));
 for(const change of [{year:2015},{model:'Passat'},{engine:''},{fuel:'PETROL'}])
  assert.ok(!ids({...vehicle,...change}).includes('vw-golf-egr-filter'));
 assert.ok(ids({...vehicle,year:2015}).includes('egr-flow'));
});

test('Palestinian brake loss bypasses inference and explicit absence of smoke remains noncritical',()=>{
 const result=safetyFinding(new Set(detectHazards('البريك مش ماسك بالمرة.')),'ar');
 assert.equal(result.level,'EMERGENCY');
 assert.deepEqual(detectHazards('ما في دخان من الكبوت.'),[]);
});

test('inference timeout is observable and cancellation never becomes a fallback result',async()=>{
 const events:string[]=[];
 const model={assess:async()=>{throw Error('Unexpected free generation');}};
 const knowledge=new AutomotiveKnowledge(async input=>{
  if(input.signal){ await new Promise<void>(resolve=>input.signal!.addEventListener('abort',()=>resolve(),{once:true})); input.signal.throwIfAborted(); }
  throw new DOMException('Timed out','TimeoutError');
 },reason=>events.push(reason));
 const engine=new DiagnosticEngine(model,knowledge);
 const input={actorId:'fixture',language:'en' as const,message:'Scan detected P0351.'};
 assert.equal((await engine.assess(input)).generation,'KNOWLEDGE_ONLY');
 assert.deepEqual(events,['timeout']);
 const controller=new AbortController();
 const inflight=engine.assess({...input,signal:controller.signal});
 controller.abort();
 await assert.rejects(inflight,{name:'AbortError'});
 assert.deepEqual(events,['timeout']);
});
