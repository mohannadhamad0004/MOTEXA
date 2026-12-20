import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';

const car={make:'Toyota',model:'Corolla',year:2020,fuel:'PETROL'};
const offline=async()=>{throw Error('External inference is disabled');};
const engine=()=>new DiagnosticEngine({assess:offline},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,
  new AutomotiveAssistant(offline,undefined,'rules'));

test('EVAP monitor results retain emissions classification across languages and related codes',async()=>{
  for(const [language,message] of [
    ['en','The shop retrieved P0456 and the check-engine light stays on.'],
    ['ar','الفني طلع رمز P0456 من كمبيوتر السيارة ولمبة المحرك شغالة.'],
    ['en','The fault-code printout shows P0455.'],
  ] as const){
    const result=await engine().assess({actorId:'owner',language,message,vehicle:car});
    assert.equal(result.knowledge?.differential[0]?.system,'emissions');
    assert.equal(result.knowledge?.differential[0]?.id,'evap-monitor');
    assert.equal(result.confirmedDiagnosis,null);
  }
});

test('shared vibration vocabulary preserves brake and road-speed scope across locales',async()=>{
  for(const [language,message] of [
    ['ar','المقود صار بيهتز على سرعة عالية وأنا مش داعس البريك.'],
    ['ar','الدركسيون بتتهز على سرعة ثابتة من دون لمس الفرامل.'],
    ['en','My steering wheel shivers at motorway speed with my foot off the brake.'],
  ] as const){
    const result=await engine().assess({actorId:'owner',language,message,vehicle:car});
    assert.equal(result.knowledge?.differential[0]?.id,'wheel-balance',message);
    assert.ok(!result.knowledge?.differential.some(item=>item.system==='brakes'),message);
  }
  const negated=prepareKnowledge({language:'ar',vehicle:car,observations:['المقود ما بهتز على سرعة ثابتة.']});
  assert.ok(!negated.candidates.some(item=>item.cause.id==='wheel-balance'));
  const braking=prepareKnowledge({language:'en',vehicle:car,observations:['My pedal pulses as I slow for a junction.']});
  assert.equal(braking.candidates[0]?.cause.id,'brake-disc-variation');
});

test('explicit parking history guides discharge assessment without assuming a failed battery',()=>{
  const candidates=prepareKnowledge({language:'en',vehicle:car,
    observations:['The battery is dead after the vehicle sat in an unused parking space for several days.']}).candidates;
  assert.equal(candidates[0]?.cause.id,'battery-discharge');
  assert.notEqual(candidates[0]?.cause.uncertainty,'CONFIRMED');
});

test('oil pressure lamp wording escalates active warnings while startup and negation retain their scope',async()=>{
  for(const [language,message,critical] of [
    ['en','After driving off, the low engine oil pressure lamp is illuminated.',true],
    ['en','My oil-pressure lamp is still on several minutes after startup.',true],
    ['ar','ضو ضغط الزيت ضل مولّع والمحرك دائر.',true],
    ['en','The oil pressure lamp came on during a bulb check and went out.',false],
    ['en','The oil pressure lamp did not come on while I drove.',false],
  ] as const){
    const result=await engine().assess({actorId:'owner',language,message,vehicle:car});
    assert.equal(result.safety.codes.includes('LOW_OIL_PRESSURE_WARNING'),critical,message);
  }
});

test('traffic signal color is separate from the overheating gauge zone',async()=>{
  for(const [message,critical] of [
    ['Engine temperature goes up when the car is stopped at the red lights in town.',false],
    ['The temperature gauge moves higher at a red signal, below its usual maximum.',false],
    ['The coolant temperature gauge moved into the red band on the dashboard.',true],
  ] as const){
    const result=await engine().assess({actorId:'owner',language:'en',message,vehicle:car});
    assert.equal(result.safety.codes.includes('ENGINE_OVERHEATING'),critical,message);
  }
});

