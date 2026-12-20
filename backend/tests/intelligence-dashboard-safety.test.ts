import assert from 'node:assert/strict';
import {test} from 'node:test';
import {evaluateSafetyEvidence,safetyFinding} from '../src/intelligence/automotive-safety.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveAssistant} from '../src/intelligence/automotive-assistant.js';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {verifiedRecommendations} from '../src/intelligence/recommendation-safety.js';
import {retrieveGuidance} from '../src/intelligence/automotive-guidance.js';

const offline=async()=>{throw new Error('Safety must not call inference');};
const engine=()=>new DiagnosticEngine({assess:offline},new AutomotiveKnowledge(undefined,undefined,'rules'),undefined,
  new AutomotiveAssistant(offline,undefined,'rules'));
const check=(messages:string[],expected:string[])=>assert.deepEqual(evaluateSafetyEvidence(messages).codes,expected,messages.join(' / '));

test('critical dashboard warnings share punctuation and bilingual normalization',()=>{
  check(['During the trip an OIL—PRESSURE indicator came up.'],['LOW_OIL_PRESSURE_WARNING']);
  check(['ضو الزيت الأحمر شغال والماتور شغال.'],['LOW_OIL_PRESSURE_WARNING']);
  check(['The A.B.S. warning and the red brake-system lamps both stay on.'],['ABS_AND_BRAKE_WARNING']);
  check(['ضو البريك الأحمر مضوي وABS كمان مضويّة.'],['ABS_AND_BRAKE_WARNING']);
  check(['A red temperature light turned on while moving.'],['ENGINE_OVERHEATING']);
  check(['وأنا بسوق ضو الشحن ضل شغال.'],['CHARGING_SYSTEM_WARNING']);
});

test('self-tests, reminder lights, education, and qualified denials do not create active safety findings',()=>{
  for(const message of [
    'The ignition is on, before the engine starts. The oil pressure light is lit.',
    'The oil pressure light blinked only at startup.',
    'What does a red oil-pressure indicator mean?',
    'Is it dangerous if the oil pressure warning comes on?',
    'My ABS light is on, but the red brake-warning light remains off.',
    'ريحت الكفر وفحصته، ما فيه انتفاخ. لمبة الضغط لسا مضوية.',
    'ضو TPMS شغال بدون أي انتفاخ على جانب الكفر.',
    'The red parking-brake light turns off when I release the handbrake.',
    'The battery icon sometimes appears while driving and disappears again.',
    'ظهر تحذير الشحن أثناء السير ثم اختفى بعد لحظات.',
    'إشارة البطارية ضوت وأنا سايق واختفت لحالها.',
  ])check([message],[]);
});

test('cross-turn warnings require recent linkage and startup indications only escalate with runtime evidence',()=>{
  check(['The ABS light is on.','It also has a red brake light on.'],['ABS_AND_BRAKE_WARNING']);
  check(['The ABS light was on last week.','I see a red brake light.'],[]);
  check(['The ABS warning is on.','I cleaned the dash.','I see a red brake light.'],[]);
  check(['The red oil light came on when I switched the ignition on.','Same light stays on now that the motor is running.'],
    ['LOW_OIL_PRESSURE_WARNING']);
});

test('unsafe dashboard findings disallow ordinary booking and electrical emergencies take precedence',async()=>{
  const service={mode:'WORKSHOP',action:'OPEN_SERVICE',reason:'Request a workshop inspection.'} as const;
  const result=await engine().assess({actorId:'audit',language:'en',message:'ABS and the red brake warning are both on.'});
  assert.equal(result.safety.level,'STOP_DRIVING');
  assert.equal(result.generation,'SAFETY_ONLY');
  assert.deepEqual(verifiedRecommendations(result,[service]).map(option=>option.mode),['TOWING']);
  const codes=evaluateSafetyEvidence(['ABS and the red brake warning are both on. Sparks are coming from the high-voltage cable.']).codes;
  const emergency=safetyFinding(new Set(codes),'en');
  assert.equal(emergency.level,'EMERGENCY');
  assert.ok(emergency.codes.includes('ELECTRICAL_FIRE_OR_SHOCK'));
  assert.deepEqual(verifiedRecommendations({...result,safety:emergency},[service]),[]);
});

test('charging evidence preserves uncertainty about hardware for hybrid, electric, and unknown vehicles',()=>{
  const observations=['The low-voltage charging warning is on with the vehicle parked.'];
  for(const fuel of ['HYBRID','PHEV','BEV',undefined]){
    const data=prepareKnowledge({language:'en',observations,
      ...(fuel?{vehicle:{make:'Example',model:'Example',year:2023,fuel}}:{})});
    const cause=data.candidates.find(candidate=>candidate.record.id==='charging-circuit')?.cause;
    assert.ok(cause);
    assert.doesNotMatch(cause.cause+' '+cause.rationale,/\balternator\b/iu);
    if(!fuel)assert.ok(data.questions.some(question=>question.id==='charging-architecture'));
    if(fuel){
      const vehicle={make:'Example',model:'Example',year:2023,fuel};
      const facts=retrieveGuidance('Can you explain the battery light and charging system?',vehicle);
      assert.ok(facts.some(fact=>fact.id==='electrified-charging'));
      assert.ok(!facts.some(fact=>fact.id==='alternator-battery'));
    }
  }
});
