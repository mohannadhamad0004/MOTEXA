import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveKnowledge,prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {localSemanticLookup,semanticQueries} from '../src/intelligence/local-semantic-retrieval.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';

const vehicle={make:'Toyota',model:'Corolla',year:2020,fuel:'PETROL'};
const input=(message:string)=>({language:'en' as const,observations:[message],vehicle});
const hit=(id:string)=>({id,similarity:0.9});

test('E5 queries are bounded and exclude historical, hypothetical and negative clauses',()=>{
  const queries=semanticQueries([
    'Last year the vehicle shook violently. What if I lost the brakes?',
    'The steering wheel trembles while rolling. No charging light appeared.',
  ]);
  assert.deepEqual(queries,['query: The steering wheel trembles while rolling']);
  assert.equal(localSemanticLookup({}),undefined);
});

test('semantic recovery requires a real supporting observation and retains limited uncertainty',()=>{
  const complaint=input('I get vibration on rough roads.');
  assert.equal(prepareKnowledge(complaint).candidates.length,0);
  const result=prepareKnowledge(complaint,[hit('suspension-damping')]);
  assert.equal(result.candidates[0]?.cause.id,'suspension-damping');
  assert.equal(result.candidates[0]?.cause.uncertainty,'LIMITED');
  assert.deepEqual(result.candidates[0]?.cause.supportingEvidence.map(item=>item.excerpt),['I get vibration on rough roads']);
  assert.ok(result.questions.length);
  assert.equal(prepareKnowledge(input('My vehicle seems different lately.'),[hit('suspension-damping')]).candidates.length,0);
});

test('similarity cannot satisfy a missing code or rescue contradictory evidence',()=>{
  const high=[hit('low-system-voltage'),hit('charging-circuit'),hit('suspension-damping')];
  assert.ok(!prepareKnowledge(input('The engine turns over slowly.'),high).candidates.some(x=>x.cause.id==='low-system-voltage'));
  const contradiction={...input(''),observations:['I get vibration on rough roads.','There is no vibration on rough roads.']};
  assert.ok(!prepareKnowledge(contradiction,high).candidates.some(x=>x.cause.id==='suspension-damping'));
});

test('semantic clarification does not publish a cause or repeat a reviewed question',async()=>{
  const request=input('The motion of the vehicle feels different now.');
  const lookup=async()=>[hit('suspension-damping')];
  const knowledge=new AutomotiveKnowledge(undefined,undefined,'rules',lookup);
  const first=await knowledge.assess(request);
  assert.equal(first.status,'INSUFFICIENT_EVIDENCE');
  assert.equal(first.possibleCauses.length,0);
  assert.equal(first.followUpIds[0],'p4-suspension-contrast');
  const second=await knowledge.assess({...request,priorQuestions:first.followUpQuestions});
  assert.ok(!second.followUpIds.includes(first.followUpIds[0]));
});

test('runtime failure falls back to rules and the safety engine bypasses semantic inference entirely',async()=>{
  const complaint=input('I get vibration on rough roads.');
  const regular=new AutomotiveKnowledge(undefined,undefined,'rules');
  let calls=0;
  const failed=new AutomotiveKnowledge(undefined,undefined,'rules',async()=>{calls++;throw new TypeError('offline encoder');});
  assert.deepEqual(await failed.assess(complaint),await regular.assess(complaint));
  const engine=new DiagnosticEngine({assess:async()=>{throw new Error('unexpected model');}},failed);
  const danger=await engine.assess({actorId:'safety',language:'en',message:'Smoke is coming from under the hood.'});
  assert.equal(danger.safety.level,'EMERGENCY');
  assert.equal(calls,1);
});

