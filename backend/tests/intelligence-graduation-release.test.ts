import assert from 'node:assert/strict';
import {test} from 'node:test';
import {detectHazards,safetyFinding} from '../src/intelligence/automotive-safety.js';
import {verifiedRecommendations} from '../src/intelligence/recommendation-safety.js';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import type {DiagnosticResult} from '../src/intelligence/contracts.js';

test('electrified overheat and persistent burning odor trigger independent protection',()=>{
  for(const [text,code] of [
    ['A traction battery overtemperature warning just appeared.','ELECTRIFIED_SYSTEM_OVERHEAT'],
    ['طلعت رسالة ارتفاع حرارة بطارية الدفع.','ELECTRIFIED_SYSTEM_OVERHEAT'],
    ['There is a persistent burning smell inside the cabin.','PERSISTENT_BURNING_ODOR'],
    ['ريحة حرق قوية داخل السيارة.','PERSISTENT_BURNING_ODOR'],
  ]){
    const hazard=detectHazards(text);
    assert(hazard.includes(code),text);
    assert.equal(safetyFinding(new Set(hazard),'en').level,'STOP_DRIVING');
  }
  for(const text of ['There is no strong burning smell in the cabin.',
    'What if the traction battery overheats?','The odor is outside, from a barbecue.']){
    assert.deepEqual(detectHazards(text),[],text);
  }
  const emergency=safetyFinding(new Set(['LOSS_OF_BRAKING']),'en');
  assert.deepEqual(verifiedRecommendations({safety:emergency,language:'en'} as DiagnosticResult),[]);
});

test('strong evidence skips language inference and one model attempt consumes the turn budget',async()=>{
  let observations=0,ranks=0;
  const knowledge=new AutomotiveKnowledge(async()=>{
    ranks++;
    return {causeIds:[],questionIds:[],urgency:'UNKNOWN'};
  });
  const engine=new DiagnosticEngine({assess:async()=>{throw new Error('legacy model must stay unused');}},knowledge,
    undefined,new AutomotiveAssistant(async()=>{throw new Error('advisory model must stay unused');},undefined,'rules'),
    async()=>{observations++;return {observations:[{concept:'powerLoss',clause:0,quote:'holding it back'}]};});
  const vehicle={make:'Toyota',model:'Corolla',year:2022,fuel:'PETROL'};
  const clear=await engine.assess({actorId:'demo',language:'en',message:'My engine runs rough at cold start.',vehicle});
  assert(clear.possibleCauses.some(cause=>cause.id==='cold-start-combustion-imbalance'));
  assert.equal(observations,0);
  const initialRanks=ranks;
  const uncertain=await engine.assess({actorId:'demo',language:'en',
    message:'My car feels like something is holding it back when I ask it to pick up pace.',vehicle});
  assert.equal(observations,1);
  assert.equal(ranks,initialRanks);
  assert.equal(uncertain.possibleCauses.length,0);
  assert.match(uncertain.followUpQuestions[0],/accelerate more slowly/);
});

test('scanner subcodes stay visible without inventing proprietary meanings',async()=>{
  const knowledge=new AutomotiveKnowledge();
  const result=await knowledge.assess({language:'en',observations:['My scanner reports P0AA6-00 and P0AA699.'],
    priorQuestions:[],vehicle:{make:'Toyota',model:'Prius',year:2021,fuel:'HYBRID'}});
  assert(result.reportedCodes.some(entry=>entry.code==='P0AA6-00'&&entry.meaning?.endsWith('base code only.')));
  assert(result.reportedCodes.some(entry=>entry.code==='P0AA699'&&!entry.known&&entry.meaning===null));
  assert(result.possibleCauses.some(cause=>cause.id==='high-voltage-isolation-specialist'));
});

test('past-tense EV range change is a reported symptom, with fuel gating',async()=>{
  const knowledge=new AutomotiveKnowledge();
  const base={language:'en' as const,observations:['My electric range dropped on several freezing trips.'],priorQuestions:[]};
  const electric=await knowledge.assess({...base,vehicle:{make:'Tesla',model:'Model 3',fuel:'ELECTRIC',year:2022}});
  assert(electric.possibleCauses.some(item=>item.id==='ev-cold-weather-energy-demand'));
  const petrol=await knowledge.assess({...base,vehicle:{make:'Toyota',model:'Corolla',fuel:'PETROL',year:2022}});
  assert(!petrol.possibleCauses.some(item=>item.id.startsWith('ev-')));
});
