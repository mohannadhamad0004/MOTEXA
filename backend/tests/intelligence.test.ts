import assert from 'node:assert/strict';
import {test} from 'node:test';
import {detectHazards, safetyFinding} from '../src/intelligence/automotive-safety.js';
import {DiagnosticEngine, DiagnosticError} from '../src/intelligence/diagnostic-engine.js';
import {createOllamaProvider} from '../src/intelligence/ollama-provider.js';
import type {ModelInput} from '../src/intelligence/contracts.js';

const valid = {
  summary: 'The engine reportedly cranks without starting.',
  urgency: 'UNKNOWN',
  possibleCauses: [{cause: 'Intermittent signal loss', rationale: 'A signal issue could interrupt starting.'}],
  questions: ['Did a warning lamp appear?'],
};

test('inference-independent emergency rules are bilingual and respect explicit negation', () => {
  assert.deepEqual(detectHazards('I am driving now. The brake pedal went to the floor and the car is barely slowing.'), ['LOSS_OF_BRAKING']);
  const codes = detectHazards('السيارة مركونة. رائحة البنزين قوية وهناك سائل يقطر من تحتها.');
  const ar = safetyFinding(new Set(codes), 'ar');
  assert.equal(ar.level, 'EMERGENCY');
  assert.equal(ar.codes[0], 'POSSIBLE_FUEL_LEAK');
  assert.match(ar.warning ?? '', /وقود/u);
  assert.deepEqual(detectHazards('No smoke from under the hood. The engine is not overheating.'), []);
  assert.deepEqual(detectHazards('لم أشم رائحة البنزين. ولا يوجد دخان من المحرك.'), []);
  assert.equal(safetyFinding(new Set(detectHazards('Red oil pressure light came on; the engine knocks.')), 'en').level, 'STOP_DRIVING');
  assert.equal(safetyFinding(new Set(detectHazards('The temperature gauge went into the red.')), 'en').level, 'STOP_DRIVING');
});

test('turns keep observations and prior questions, with ownership and no confirmed diagnosis', async () => {
  const seen: ModelInput[] = [];
  const engine = new DiagnosticEngine({async assess(input) {seen.push(input); return valid;}});
  const first = await engine.assess({actorId: 'owner', language: 'en', message: 'It cranks but will not start.'});
  assert.equal(first.generation, 'MODEL');
  assert.equal(first.confirmedDiagnosis, null);
  assert.deepEqual(first.reportedSymptoms, ['It cranks but will not start.']);
  assert.equal(first.possibleCauses.length, 1);
  assert.deepEqual(first.followUpQuestions, valid.questions);
  const next = await engine.assess({actorId: 'owner', language: 'en', message: 'No warning lights.', conversationId: first.conversationId});
  assert.deepEqual(seen[1].observations, ['It cranks but will not start.', 'No warning lights.']);
  assert.deepEqual(seen[1].priorQuestions, valid.questions);
  assert.deepEqual(next.followUpQuestions, []);
  await assert.rejects(engine.assess({actorId: 'other', language: 'en', message: 'Show me the report.',
    conversationId: first.conversationId}), (error: unknown) => error instanceof DiagnosticError && error.status === 404);
});

test('a hazard bypasses a busy or failed model and remains active across follow-ups', async () => {
  let finish!: (data: unknown) => void;
  const pending = new Promise(resolve => {finish = resolve;});
  const engine = new DiagnosticEngine({assess: () => pending});
  const routine = engine.assess({actorId: 'one', language: 'en', message: 'My car rattles at idle.'});
  const emergency = await engine.assess({actorId: 'two', language: 'en', message: 'Smoke from under the hood.'});
  assert.equal(emergency.generation, 'SAFETY_ONLY');
  assert.equal(emergency.safety.source, 'RULE_ENGINE');
  const followup = await engine.assess({actorId: 'two', language: 'ar', conversationId: emergency.conversationId, message: 'توقف الآن.'});
  assert.match(followup.safety.warning ?? '', /حريق/u);
  const odor = await engine.assess({actorId: 'three', language: 'en', message: 'There is a smell of gasoline.'});
  assert.equal(odor.safety.level, 'STOP_DRIVING');
  const leak = await engine.assess({actorId: 'three', language: 'en', conversationId: odor.conversationId,
    message: 'I see liquid dripping under the car.'});
  assert.equal(leak.safety.level, 'EMERGENCY');
  finish(valid);
  await routine;
  const unavailable = new DiagnosticEngine({async assess() {throw new Error('offline');}});
  assert.equal((await unavailable.assess({actorId: 'one', language: 'en', message: 'It rattles at idle.'})).generation, 'UNAVAILABLE');
});

test('untrusted model claims and driving instructions are discarded', async () => {
  for (const summary of ['I am 95% sure.', 'Keep driving until the failure returns.']) {
    const engine = new DiagnosticEngine({async assess() {return {...valid, summary};}});
    const result = await engine.assess({actorId: 'one', language: 'en', message: 'There is a small vibration.'});
    assert.equal(result.generation, 'UNAVAILABLE');
    assert.deepEqual(result.possibleCauses, []);
    assert.equal(result.confirmedDiagnosis, null);
  }
});

test('Arabic user-facing hypotheses remain separate from internal model summaries', async () => {
  const engine = new DiagnosticEngine({async assess() {
    return {...valid, summary: 'Internal English summary.', possibleCauses: [
      {cause: 'اهتزاز المحرك', rationale: 'قد يتسبب عدم انتظام الخمول في هذه الرجفة.'},
    ], questions: ['هل تتغير الرجفة عند تشغيل المكيف؟']};
  }});
  const result = await engine.assess({actorId: 'qa', language: 'ar', message: 'رجفة عند الوقوف.'});
  assert.equal(result.generation, 'MODEL');
  assert.equal('summary' in result, false);
  assert.equal(result.possibleCauses[0].cause, 'اهتزاز المحرك');
});

test('Ollama remains local and explicitly disables thinking for Qwen3', async context => {
  assert.throws(() => createOllamaProvider('qwen3:4b', 'https://ollama.example.com'));
  const requests: Record<string, unknown>[] = [];
  context.mock.method(globalThis, 'fetch', async (_url: URL, options: RequestInit) => {
    requests.push(JSON.parse(String(options.body)));
    return Response.json({done_reason: 'stop', message: {content: JSON.stringify(valid)}});
  });
  const input: ModelInput = {language: 'en', observations: ['The engine is slow to start.']};
  await createOllamaProvider('qwen3:4b').assess(input);
  await createOllamaProvider('qwen2.5:7b').assess(input);
  assert.equal(requests[0].think, false);
  assert.equal('think' in requests[1], false);
  assert.deepEqual(requests[0].messages, requests[1].messages);
  assert.deepEqual(requests[0].format, requests[1].format);
});
