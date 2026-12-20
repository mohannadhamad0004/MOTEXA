import assert from 'node:assert/strict';
import {test} from 'node:test';
import {detectHazards,evaluateSafetyEvidence} from '../src/intelligence/automotive-safety.js';
import {AutomotiveKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';

test('independent safety combines observations across phrasing without escalating explicit denials',()=>{
  for(const [message,code] of [
    ['The steering wheel still rotates, but the front wheels no longer respond.','LOSS_OF_STEERING'],
    ['بضغط عالبريك، بس السيارة ما بتوقف.','LOSS_OF_BRAKING'],
    ['The brkae pedl sank when pressed and the car wont slow.','LOSS_OF_BRAKING'],
    ['White smoke is coming from the drive battery casing.','TRACTION_BATTERY_INCIDENT'],
    ['بطارية الدفع ساخنة وتصدر أصوات فرقعة بعد ما غمرت المياه السيارة.','TRACTION_BATTERY_INCIDENT'],
    ['There is a bubble protruding from the sidewall of my tyre.','TYRE_STRUCTURAL_DAMAGE'],
    ['Sparks keep coming out of the fuse box.','ELECTRICAL_FIRE_OR_SHOCK'],
    ['I am stranded in the middle lane of the highway.','LIVE_TRAFFIC_OBSTRUCTION'],
  ]) assert(detectHazards(message).includes(code),message);
  for(const message of [
    'The traction battery has no smoke, hissing or sparks.',
    'There is no bulge in the tire sidewall.',
    'The car has a rattle, but there is no hazard in the fuse box.',
    'What if the high-voltage battery started smoking?',
  ]) assert.deepEqual(detectHazards(message),[],message);
  assert(evaluateSafetyEvidence(['My traction battery is hissing.','The sound went away.']).codes
    .includes('TRACTION_BATTERY_INCIDENT'));
});

const vehicle={make:'Example',model:'Fixture',year:2024,fuel:'PETROL'};
test('new reviewed systems are retrieved from reports and differentiated by vehicle configuration',async()=>{
  const knowledge=new AutomotiveKnowledge();
  const assess=(message:string,context?:typeof vehicle&{transmission?:string})=>
    knowledge.assess({observations:[message],language:'en',priorQuestions:[],vehicle:context});
  for(const [message,id,context] of [
    ['The SRS warning is steady after startup.','restraint-system-warning',vehicle],
    ['Front camera unavailable after windshield replacement.','driver-assistance-camera-unavailable',vehicle],
    ['U0100 was stored in the scan after the dashboard rebooted.','intermittent-module-communication',vehicle],
    ['Regenerative braking stops during the descent.','regeneration-availability-change',{...vehicle,fuel:'PHEV'}],
    ['Electric drive system fault is displayed.','electrified-drive-power-limited',{...vehicle,fuel:'ELECTRIC'}],
    ['The tachometer races but the car barely gains speed.','manual-clutch-transfer',{...vehicle,transmission:'MANUAL'}],
  ] as const) {
    const report=await assess(message,context);
    assert(report.possibleCauses.some(cause=>cause.id===id),message);
    assert(report.possibleCauses.some(cause=>cause.citations.length>0));
  }
  const automatic=await assess('The tachometer races but the car barely gains speed.',{...vehicle,transmission:'CVT'});
  assert(!automatic.possibleCauses.some(cause=>cause.id==='manual-clutch-transfer'));
});

test('a separate issue resets diagnostic evidence while an older active hazard stays pinned',async()=>{
  const engine=new DiagnosticEngine({assess:async()=>{throw new Error('Not a valid fallback');}},
    new AutomotiveKnowledge(),undefined,new AutomotiveAssistant());
  const assess=(message:string,conversationId?:string)=>engine.assess({actorId:'upgrade-test',language:'en',
    message,vehicle,conversationId});
  const first=await assess('The rear bounces repeatedly after speed bumps.');
  assert(first.knowledge?.differential.some(cause=>cause.id==='suspension-damping'));
  const second=await assess('Separate issue: My scanner now shows P0456.',first.conversationId);
  assert(second.knowledge?.differential.some(cause=>cause.id==='evap-monitor'));
  assert(!second.knowledge?.differential.some(cause=>cause.id==='suspension-damping'));
  const risky=await assess('There is a red oil pressure warning while the engine runs.');
  const next=await assess('Separate issue: the cabin light is out.',risky.conversationId);
  assert.equal(next.safety.level,'STOP_DRIVING');
});
