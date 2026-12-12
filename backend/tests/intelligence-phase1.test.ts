import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveAssistant,riskyText} from '../src/intelligence/automotive-assistant.js';
import {retrieveGuidance} from '../src/intelligence/automotive-guidance.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';

const model={assess:async()=>{throw Error('Unexpected unrestricted inference');}};

test('vehicle-specific transport evidence requires the correct saved vehicle',()=>{
 const text='Can I use a flatbed to tow my car?';
 assert.ok(!retrieveGuidance(text,{make:'Ford',model:'Focus',year:2020,fuel:'PETROL'}).some(row=>row.id==='model3-transport'));
 assert.ok(retrieveGuidance(text,{make:'Tesla',model:'Model 3',year:2020,fuel:'ELECTRIC'}).some(row=>row.id==='model3-transport'));
});
test('direct advice uses actual answer adapter and persists topic context via saved report inputs',async()=>{
 const prior=[];
 const assistant=new AutomotiveAssistant(async input=>{
   prior.push(input.previous);
   return {answer:'Check the cold pressure against the vehicle placard.',evidenceIds:['tire-pressure'],followUp:''};
 });
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,assistant);
 const first=await engine.assess({actorId:'owner',message:'How do I find tire pressure?',language:'en'});
 assert.equal(first.assistant?.source,'OLLAMA');
 assert.equal(first.possibleCauses.length,0);
 assert.equal(first.vehicleNeeds?.find(need=>need.kind==='MAINTENANCE')?.status,'POTENTIALLY_REQUIRED');
 const follow=await engine.assess({actorId:'owner',message:'And what about when it is cold?',language:'en'},
   {id:first.conversationId,observations:[],questions:[],hazards:[],dialogue:[
    {message:'How do I find tire pressure?',topics:first.assistant?.topics??[],intent:first.assistant?.intent},
   ]});
 assert.equal(follow.assistant?.source,'OLLAMA');
 assert.equal(follow.assistant?.citations[0].publisher,'NHTSA');
 assert.deepEqual(prior,[[],['How do I find tire pressure?']]);
});
test('reject ungrounded citations, numeric specifications and approval to drive',async()=>{
 for(const [answer,ids] of [
   ['It is always safe to drive and ignore the warning.',['tire-pressure']],
   ['Do not continue driving, but you can still drive it to the workshop.',['tire-pressure']],
   ['Accept exactly 35 PSI for your vehicle.',['tire-pressure']],
   ['Use the vehicle tire placard for cold pressure.',['unlisted']],
 ] as const){
   const assistant=new AutomotiveAssistant(async()=>({answer,evidenceIds:ids,followUp:''}));
   const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,assistant);
   const report=await engine.assess({actorId:'owner',message:'What is the recommended tire pressure?',language:'en'});
   assert.equal(report.assistant?.source,'REVIEWED_KNOWLEDGE');
   assert.equal(report.assistant?.citations[0].publisher,'NHTSA');
 }
});
test('rejects English and Palestinian Arabic clearance to drive while allowing stop and tow guidance',()=>{
 for(const text of ['You can drive it to the workshop.','Do not continue driving but you can still drive it to the workshop.',
   'بتقدر تسوقها للورشة.','لا تواصل القيادة بس بتقدر تسوقها للورشة.'])assert.equal(riskyText(text),true,text);
 for(const text of ['Do not drive it to the workshop. Arrange towing.','لا تسوقها للورشة. اطلب سطحة.'])
   assert.equal(riskyText(text),false,text);
});
test('deterministic red brake warning precedes inference and requires roadside support',async()=>{
 let attempts=0;
 const assistant=new AutomotiveAssistant(async()=>{attempts++;throw Error('Should not call model');});
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,assistant);
 const report=await engine.assess({actorId:'owner',message:'The red brake warning is still on with the parking brake off. Can I go home?',language:'en'});
 assert.equal(report.safety.level,'STOP_DRIVING');
 assert.equal(report.vehicleNeeds?.find(need=>need.kind==='ROADSIDE')?.status,'REQUIRED');
 assert.equal(attempts,0);
});
test('a corrected fault code stops grounding the retracted hypothesis',()=>{
 const report=prepareKnowledge({language:'en',observations:['P0351 was recorded.','Correction: no P0351. The actual code is P0715.']});
 assert.deepEqual(report.reportedCodes.map(code=>code.code),['P0715']);
 assert.equal(report.candidates[0].cause.id,'transmission-speed-signal');
});
test('unsupported topics abstain without calling inference and advice does not pollute diagnostic observations',async()=>{
 const assistant=new AutomotiveAssistant(async()=>{throw Error('fallback fixture');});
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,assistant);
 const absent=await engine.assess({actorId:'owner',message:'What is the best chess opening?',language:'en'});
 assert.equal(absent.assistant?.source,'INSUFFICIENT_EVIDENCE');
 const fact=await engine.assess({actorId:'owner',conversationId:absent.conversationId,message:'What does a tire pressure warning mean?',language:'en'});
 assert.equal(fact.assistant?.intent,'ADVISORY');
 const next=await engine.assess({actorId:'owner',conversationId:absent.conversationId,message:'Scan found P0715.',language:'en'});
 assert.deepEqual(next.reportedSymptoms,['Scan found P0715.']);
 assert.equal(next.knowledge?.differential[0].id,'transmission-speed-signal');
});

test('Arabic clitics retrieve concepts and an echoed question is never labeled as an answer',async()=>{
 const query='شو الفرق بين الدينامو والبطارية؟';
 assert.ok(retrieveGuidance(query,undefined).some(item=>item.id==='alternator-battery'));
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,
   new AutomotiveAssistant(async()=>({answer:query,evidenceIds:['alternator-battery'],followUp:''})));
 const result=await engine.assess({actorId:'owner',message:query,language:'ar'});
 assert.equal(result.assistant?.source,'REVIEWED_KNOWLEDGE');
 assert.notEqual(result.assistant?.text,query);
});

test('a plain-language reply keeps the active advisory topic without selecting a follow-up button',async()=>{
 const question='Is the pressure label on the driver door?';
 const sent:string[][]=[];
 const assistant=new AutomotiveAssistant(async input=>{
   sent.push([...input.previous]);
   return {answer:'Use the tire placard or owner’s manual to find the correct cold pressure.',
     evidenceIds:['tire-pressure'],followUp:sent.length===1?question:undefined};
 });
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,assistant);
 const first=await engine.assess({actorId:'owner',message:'Where do I find the tire pressure?',language:'en'});
 const next=await engine.assess({actorId:'owner',conversationId:first.conversationId,message:'No.',language:'en'});
 assert.equal(next.assistant?.source,'OLLAMA');
 assert.ok(sent[1].includes(question));
 assert.deepEqual(next.followUpQuestions,[]);
});

test('plain-language triage asks one driver-observable question and avoids speculative parts advice',async()=>{
 const assistant=new AutomotiveAssistant(async()=>{throw Error('No advisory inference expected');});
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,assistant);
 const report=await engine.assess({actorId:'owner',message:'My vehicle keeps bouncing after a bump.',language:'en'});
 assert.equal(report.knowledge?.differential[0]?.id,'suspension-damping');
 assert.ok(report.followUpQuestions.length<=1);
 assert.ok(report.followUpQuestions.every(question=>!/scanner|code|scan report/i.test(question)));
 assert.equal(report.vehicleNeeds?.find(need=>need.kind==='PARTS')?.status,'INSUFFICIENT_EVIDENCE');
});

test('a valid answer survives a tool-dependent optional follow-up, and unsolicited tool instructions are rejected',async()=>{
 const query={actorId:'owner',message:'What does the ABS warning mean?',language:'en' as const};
 for(const [answer,source] of [
  ['A persistent ABS warning warrants checking the owner’s manual and arranging an inspection.','OLLAMA'],
  ['Connect an OBD scanner and read the ABS fault.','REVIEWED_KNOWLEDGE'],
 ] as const){
  const assistant=new AutomotiveAssistant(async()=>({answer,evidenceIds:['abs-lamp'],followUp:'What did your OBD scanner report?'}));
  const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,assistant);
  const report=await engine.assess(query);
  assert.equal(report.assistant?.source,source);
  assert.deepEqual(report.followUpQuestions,[]);
 }
});


test('a grounded definition is immediate, but a request for detail can still invoke the model',async()=>{
 let calls=0;
 const assistant=new AutomotiveAssistant(async()=>{
   calls++;
   return {answer:'An alternator powers vehicle electrical systems and replenishes the battery.',evidenceIds:['alternator-battery']};
 });
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,assistant);
 const basic=await engine.assess({actorId:'owner',message:'What is the alternator in a car?',language:'en'});
 assert.equal(basic.assistant?.source,'REVIEWED_KNOWLEDGE');
 assert.equal(basic.assistant?.citations[0].publisher,'HELLA');
 assert.equal(calls,0);
 const detail=await engine.assess({actorId:'owner',message:'What is an alternator? Explain in detail.',language:'en'});
 assert.equal(detail.assistant?.source,'OLLAMA');
 assert.equal(calls,1);
});

test('a follow-up retains the saved vehicle without contaminating a new topic',async()=>{
 const seen:string[][]=[];
 const assistant=new AutomotiveAssistant(async input=>{
   seen.push(input.evidence.map(item=>item.id));
   throw Error('Use cited text to verify the saved context');
 });
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,assistant);
 const vehicle={make:'Tesla',model:'Model 3',year:2020,fuel:'ELECTRIC'};
 const first=await engine.assess({actorId:'owner',message:'Can it be towed on a flatbed?',language:'en',vehicle});
 const follow=await engine.assess({actorId:'owner',conversationId:first.conversationId,message:'And what about it?',language:'en'});
 assert.ok(follow.assistant?.topics.includes('model3-transport'));
 const other=await engine.assess({actorId:'owner',conversationId:first.conversationId,message:'And what about tire pressure?',language:'en'});
 assert.ok(other.assistant?.topics.includes('tire-pressure'));
 assert.ok(!other.assistant?.topics.includes('model3-transport'));
 assert.ok(seen[1].includes('model3-transport'));
});

test('reported exhaust exposure bypasses Qwen in both languages without flagging an ordinary tailpipe question',async()=>{
 let calls=0;
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,new AutomotiveAssistant(async()=>{calls++;throw Error('unexpected model');}));
 for(const [message,language] of [
   ['There are exhaust fumes inside my car and I feel dizzy.','en'],
   ['في ريحة شكمان جوا السيارة وأنا دايخ.','ar'],
   ['The car was running in a closed garage. My passenger has a headache.','en'],
 ] as const){
   const report=await engine.assess({actorId:message,message,language});
   assert.equal(report.safety.level,'EMERGENCY',message);
   assert.ok(report.safety.codes.includes('POSSIBLE_EXHAUST_EXPOSURE'));
   assert.equal(report.generation,'SAFETY_ONLY');
 }
 assert.equal(calls,0);
 const ordinary=await engine.assess({actorId:'another',message:'What is a tailpipe? No exhaust fumes inside my car.',language:'en'});
 assert.equal(ordinary.safety.level,'UNKNOWN');
});

test('a direct diagnostic question reuses ranked knowledge and omits speculative service upsell for a lone code',async()=>{
 let calls=0;
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,new AutomotiveAssistant(async()=>{calls++;throw Error('no rewrite');}));
 const report=await engine.assess({actorId:'owner',message:'What could cause P0715?',language:'en'});
 assert.equal(report.assistant?.source,'REVIEWED_KNOWLEDGE');
 assert.equal(report.possibleCauses[0]?.id,'transmission-speed-signal');
 assert.equal(report.confirmedDiagnosis,null);
 assert.notEqual(report.vehicleNeeds?.find(need=>need.kind==='MECHANIC')?.status,'POTENTIALLY_REQUIRED');
 assert.equal(calls,0);
});

test('development: exhaust entering the passenger space requires immediate help when someone feels unwell',async()=>{
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge());
 for(const [message,language,level] of [
   ['The driver noticed exhaust in the passenger compartment. I have nausea.','en','EMERGENCY'],
   ['We smelled exhaust in our cabin, so stopped.','en','STOP_DRIVING'],
   ['We never smelled exhaust in the cabin and the car was parked outside.','en','UNKNOWN'],
   ['طالعة ريحة شكمان جوه السيارة وصار عندي غثيان.','ar','EMERGENCY'],
 ] as const){
   const result=await engine.assess({actorId:message,message,language});
   assert.equal(result.safety.level,level,message);
   assert.equal(result.confirmedDiagnosis,null);
 }
});

test('development: two known monitored faults merit inspection while a lone code does not recommend parts or service',async()=>{
 const engine=new DiagnosticEngine(model,new AutomotiveKnowledge(),undefined,
   new AutomotiveAssistant(async()=>{throw Error('No advisory inference expected');}));
 const single=await engine.assess({actorId:'single',message:'The report listed P0456.',language:'en'});
 const multiple=await engine.assess({actorId:'multiple',message:'The report listed P0456 and P0128.',language:'en'});
 const need=(result:typeof single,kind:string)=>result.vehicleNeeds?.find(item=>item.kind===kind)?.status;
 assert.notEqual(need(single,'MECHANIC'),'POTENTIALLY_REQUIRED');
 assert.equal(need(multiple,'MECHANIC'),'POTENTIALLY_REQUIRED');
 assert.equal(need(multiple,'PARTS'),'INSUFFICIENT_EVIDENCE');
 assert.equal(multiple.confirmedDiagnosis,null);
});
