import assert from 'node:assert/strict';
import {test} from 'node:test';
import {decideService,recommendedSpecialties} from '../src/intelligence/service-decision.js';
import type {DiagnosticResult} from '../src/intelligence/contracts.js';

const report:DiagnosticResult={conversationId:'case',language:'en',generation:'KNOWLEDGE_ONLY',confirmedDiagnosis:null,
  safety:{level:'UNKNOWN',source:'NONE',codes:[],warning:null,actions:[]},reportedSymptoms:[],possibleCauses:[],followUpQuestions:[]};
const decide=(...messages:string[])=>decideService(report,undefined,{messages});

test('service suitability separates parking safety, immobilization, and explicit user intent',()=>{
  assert.equal(decide('Can a mobile mechanic come?').primary,'CLARIFY');
  assert.equal(decide('Can a mobile mechanic come?','I am parked safely in my driveway.').primary,'ON_SITE');
  assert.equal(decide('السيارة ما بتشتغل وراكنة بأمان وبدي استشارة أونلاين.').primary,'ONLINE');
  assert.equal(decide('Please arrange a towing service.').primary,'TOWING');
  assert.equal(decide('I cannot move in an active lane. I want a mobile mechanic.').primary,'EMERGENCY');
  assert.equal(decide('I am on a highway shoulder and cannot start it.').primary,'TOWING');
  assert.equal(decide('I am parked safely at home.','I moved somewhere else. Please send a mobile mechanic.').primary,'CLARIFY');
});

test('a service request cannot override independent stop-driving or emergency instructions',()=>{
  const stopped={...report,safety:{...report.safety,level:'STOP_DRIVING' as const,codes:['RED_BRAKE_WARNING']}};
  const emergency={...report,safety:{...report.safety,level:'EMERGENCY' as const,codes:['FIRE_OR_ENGINE_SMOKE']}};
  const messages=['I am safely parked. I would like a workshop inspection.'];
  assert.equal(decideService(stopped,undefined,{messages}).primary,'TOWING');
  assert.equal(decideService(emergency,undefined,{messages}).primary,'EMERGENCY');
});

test('mobile recommendations recheck a reported parking location after the driver withdraws it',()=>{
  const corrections = [
    ['I was parked safely in my driveway.','I am no longer parked safely. Send a mobile mechanic.'],
    ['I am parked safely in my driveway.','I am not parked safely now. Send a mobile mechanic.'],
    ['I am parked safely in my driveway.','I am not sure I am parked safely now. Send a mobile mechanic.'],
    ['السيارة راكنة بأمان عند البيت.','السيارة مش راكنة بأمان هسا وبدي ميكانيكي متنقل.'],
  ];
  for(const [earlier,correction] of corrections){
    assert.equal(decide(earlier,correction).question?.id,'SAFE_LOCATION',correction);
  }
  assert.equal(decide('I am parked safely in my driveway.','I am no longer parked safely.',
    'Now I am parked safely in a parking lot. Send a mobile mechanic.').primary,'ON_SITE');
  assert.equal(decide('I am on a highway shoulder and cannot start the car.',
    'I am not sure if I am parked safely. Send a mobile mechanic.').primary,'TOWING');
});

test('parts guidance requires the reported inspection and part reference and never claims an integration',()=>{
  assert.equal(decide('Can I purchase a replacement compressor?').primary,'CLARIFY');
  assert.equal(decide('The mechanic confirmed my appointment and I asked for the part number. I want to order a replacement compressor.').question?.id,'PART_CONFIRMATION');
  assert.notEqual(decide('What does the part number tell me?').question?.id,'PART_CONFIRMATION');
  const verified=decide('A technician identified the exact replacement in person. I have the part number and want to order a part.');
  assert.equal(verified.primary,'PARTS');
  assert.equal(verified.availability,'NOT_INTEGRATED');
  const corrected=decide('A technician identified the exact replacement in person. I have the part number and want to order a part.',
    'Correction: The technician has not confirmed the required part. I want to order a part.');
  assert.equal(corrected.primary,'CLARIFY');
});

test('only supported provider categories are suggested and HVAC requires capability confirmation',()=>{
  const knowledge:NonNullable<DiagnosticResult['knowledge']>={status:'GROUNDED',ranking:'LOCAL_RULES',reportedCodes:[],
    differential:['brakes','air-conditioning','transmission'].map(system=>({system,id:system,cause:'Possible issue',rationale:'Inspection required',
      uncertainty:'LIMITED',supportingEvidence:[],contradictoryEvidence:[],missingInformation:[],citations:[]}))};
  const relevant={...report,knowledge};
  assert.deepEqual(recommendedSpecialties(relevant).specialties,['SUSPENSION','TRANSMISSION']);
  const output=decideService(relevant,undefined,{messages:['I want a workshop inspection.']});
  assert.equal(output.primary,'WORKSHOP');
  assert.ok(output.next.length);
  assert.match(output.specialtyNote??'',/brake experience/);
});
