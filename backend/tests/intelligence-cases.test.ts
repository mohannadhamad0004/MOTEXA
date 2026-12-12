import assert from 'node:assert/strict';
import {test} from 'node:test';
import {detectHazards} from '../src/intelligence/automotive-safety.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';
import {AutomotiveKnowledge, prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';

test('expanded fault-code meaning and correlated air-path evidence remain source-backed', async () => {
  const result = await new AutomotiveKnowledge(async () => ({
    causeIds:['misfire-injector-compression','intake-air-metering'],questionIds:[],urgency:'UNKNOWN',
  })).assess({language:'en',observations:['A rough idle and misfire. Scan recorded P0171, P0174 and P0101.']});
  assert.equal(result.ranking,'OLLAMA');
  assert.equal(result.possibleCauses[0].id,'intake-air-metering');
  assert.ok(result.possibleCauses[0].citations.every(citation => citation.scope==='terminology-only'));
  assert.ok(result.reportedCodes.every(code => code.known&&code.citation));
  const transmission = prepareKnowledge({language:'en',observations:['My scan only shows P0700.']});
  assert.equal(transmission.reportedCodes[0].known,true);
  assert.equal(transmission.candidates.length,0);
});

test('warns on flashing engine lights and tire bulges, and respects explicit negation', () => {
  assert.ok(detectHazards('The check engine light is flashing.').includes('FLASHING_ENGINE_WARNING'));
  assert.ok(detectHazards('لمبة المحرك تومض.').includes('FLASHING_ENGINE_WARNING'));
  assert.ok(detectHazards('I can see a bulge on the front tire sidewall.').includes('TYRE_STRUCTURAL_DAMAGE'));
  assert.ok(!detectHazards('There is no bulge on the tire and the check engine light is steady.').length);
  assert.ok(!detectHazards('لمبة المحرك لا تومض.').length);
});

test('restored persisted hazards remain authoritative with a new engine instance', async () => {
  let modelCalls=0;
  const engine=new DiagnosticEngine({async assess(){modelCalls++;return {};}},new AutomotiveKnowledge());
  const result=await engine.assess({actorId:'qa',language:'ar',message:'توقفت الآن.'},{
    id:'saved-case',observations:['The check engine light is flashing.'],questions:[],
    hazards:['FLASHING_ENGINE_WARNING'],
  });
  assert.equal(result.conversationId,'saved-case');
  assert.equal(result.generation,'SAFETY_ONLY');
  assert.equal(result.safety.source,'RULE_ENGINE');
  assert.equal(modelCalls,0);
});
