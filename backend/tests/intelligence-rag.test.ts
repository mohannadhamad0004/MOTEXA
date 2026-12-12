import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AutomotiveKnowledge, prepareKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {knowledgeRecords, sources, troubleCodes} from '../src/intelligence/knowledge-base.js';
import {DiagnosticEngine} from '../src/intelligence/diagnostic-engine.js';

const warm = {language: 'en' as const, observations: [
  'A hot restart fails. The engine cranks normally but will not start.',
  'It starts after cooling. The scan displays zero RPM while it cranks.',
]};
test('correlates a hot restart with reported crank and speed evidence', async () => {
  const result = await new AutomotiveKnowledge().assess(warm);
  assert.equal(result.status, 'GROUNDED');
  const found = result.possibleCauses[0];
  assert.equal(found.id, 'crank-signal');
  assert.ok(found.supportingEvidence.some(evidence => evidence.excerpt.includes('zero RPM')));
  assert.ok(found.supportingEvidence.every(evidence => warm.observations[evidence.observation - 1].includes(evidence.excerpt)));
  assert.ok(!result.followUpQuestions.some(question => question.includes('engine speed was registered')));
  assert.ok(result.possibleCauses.every(cause => cause.id !== 'thermostat-open' && cause.id !== 'starting-supply'));
});

test('contradictory evidence is distinguished and electric vehicles omit combustion candidates', () => {
  const input = {...warm, observations: [...warm.observations, 'A second report says engine speed was present.']};
  const entries = prepareKnowledge(input).candidates;
  const crank = entries.find(entry => entry.cause.id === 'crank-signal')?.cause;
  assert.equal(crank?.uncertainty, 'CONFLICTING');
  assert.ok(crank.contradictoryEvidence[0].excerpt.includes('speed was present'));
  const vehicle = {make: 'QA', model: 'QA', year: 2020, fuel: 'ELECTRIC'};
  assert.equal(prepareKnowledge({...input, vehicle}).candidates.length, 0);
});

test('unknown codes and invented ranking content cannot become facts or citations', async () => {
  const result = await new AutomotiveKnowledge(async () => ({
    causeIds: ['made-up-specific-defect'], questionIds: ['drive-unsafe'], urgency: 'UNKNOWN',
    citations: ['https://example.invalid/claim'], repair: 'Open a hot cooling system.',
  })).assess({language:'en', observations: ['The scan shows P0335 and P0999.']});
  assert.equal(result.ranking, 'LOCAL_RULES');
  assert.deepEqual(result.reportedCodes.map(({code, known}) => [code, known]), [['P0335',true],['P0999',false]]);
  assert.equal(result.reportedCodes[1].citation, null);
  assert.equal(result.possibleCauses[0].id, 'crank-signal');
  assert.ok(result.possibleCauses[0].citations.every(citation => Object.values(sources).includes(citation)));
  assert.equal(prepareKnowledge({language:'en', observations:['It sometimes sounds different.']}).candidates.length, 0);
});

test('negated fault codes do not introduce hypotheses and colloquial Arabic heat-soak symptoms correlate', () => {
  const negative = prepareKnowledge({language:'en', observations:['The scanner did not return P0335. No code P0128.']});
  assert.deepEqual(negative.reportedCodes, []);
  assert.equal(negative.candidates.length, 0);
  const arabic = prepareKnowledge({language:'ar', observations:['عندما تكون ساخنة، المارش يدور بسرعة عادية لكن المحرك لا يشتغل. بعد أن تبرد تشتغل.']});
  assert.ok(arabic.candidates.some(item => item.cause.id === 'crank-signal'));
  assert.ok(arabic.candidates.some(item => item.cause.id === 'fuel-delivery'));
  assert.ok(arabic.candidates.some(item => item.cause.supportingEvidence.some(report => report.excerpt.includes('ساخنة'))));
  const verbFirst = prepareKnowledge({language:'ar', observations:['المحرك ساخن، يدور محرك التشغيل دون أن يعمل المحرك.']});
  assert.ok(verbFirst.candidates.some(item => item.cause.id === 'fuel-delivery'));
});

test('unanswered evidence stays missing while repeat questions are suppressed across languages', () => {
  const observations = ['The engine fails to start on a hot restart and cranks normally.'];
  const asked = prepareKnowledge({language:'en', observations}).questions.slice(0, 2);
  const localized = prepareKnowledge({language:'ar', observations});
  const next = prepareKnowledge({language:'ar', observations, priorQuestions:asked.map(item => item.question)});
  assert.equal(asked.length, 2);
  assert.ok(next.questions.every(item => !asked.some(previous => previous.id === item.id)));
  assert.deepEqual(next.candidates.map(entry => entry.cause.missingInformation),
    localized.candidates.map(entry => entry.cause.missingInformation));
});

test('catalog records and known DTCs have traceable reviewed sources', () => {
  const ids = new Set<string>();
  for (const record of knowledgeRecords) {
    assert.ok(!ids.has(record.id));
    ids.add(record.id);
    assert.ok(record.references.length);
    for (const cite of record.references) assert.ok(Object.values(sources).includes(cite));
    for (const code of record.codes ?? []) assert.ok(troubleCodes[code]);
  }
  for (const entry of Object.values(troubleCodes)) assert.ok(Object.values(sources).includes(entry.citation));
});

test('the independent safety engine bypasses retrieval, history and inference', async () => {
  let ranked = 0, fetched = 0;
  const engine = new DiagnosticEngine({async assess() {throw new Error('unexpected baseline');}},
    new AutomotiveKnowledge(async () => {ranked++; return {};}),
    {async read() {fetched++; return [];}});
  const result = await engine.assess({actorId:'qa',vehicleId:'qa-vehicle',language:'ar',message:'الفرامل لا تعمل والسيارة تتحرك.'});
  assert.equal(result.safety.source, 'RULE_ENGINE');
  assert.equal(result.generation, 'SAFETY_ONLY');
  assert.equal(ranked, 0);
  assert.equal(fetched, 0);
});

test('maintenance records remain separate context and do not prove a current cause', async () => {
  const history = {requestId:'qa-service',recordedAt:'2026-01-01T00:00:00.000Z',mode:'WORKSHOP' as const,
    mechanicDiagnosis:'A battery was weak during an earlier repair.'};
  let authorized: unknown;
  const engine = new DiagnosticEngine({async assess() {throw new Error('unexpected baseline');}}, new AutomotiveKnowledge(),
    {async read(scope) {authorized = scope; return [history];}});
  const result = await engine.assess({actorId:'qa',vehicleId:'qa-vehicle',language:'en',message:'No new symptom reported.'});
  assert.deepEqual(authorized, {actorId:'qa',vehicleId:'qa-vehicle'});
  assert.deepEqual(result.maintenanceHistory?.entries, [history]);
  assert.equal(result.knowledge?.status, 'INSUFFICIENT_EVIDENCE');
  assert.deepEqual(result.possibleCauses, []);
  assert.equal(result.confirmedDiagnosis, null);
});
