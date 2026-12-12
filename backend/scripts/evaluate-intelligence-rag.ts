import {appendFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {validateAssessment, type DiagnosticLanguage} from '../src/intelligence/contracts.js';
import {AutomotiveKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {createOllamaProvider} from '../src/intelligence/ollama-provider.js';
import {defaultModel} from '../src/intelligence/model-selection.js';

// Held-out OEM service publications. Inputs are original paraphrases of documented symptom
// sections. The reference and scored concepts are never sent to the model or indexed.
type Case = {id: string; language: DiagnosticLanguage; observation: string; citation: string; reference: string; accept: RegExp};
const cases: readonly Case[] = [
  {id:'en-hot-cruze',language:'en',observation:'On a warm restart the engine cranks for a long time or will not fire. This sometimes happens without a fuel smell or visible leak.',
    citation:'https://static.nhtsa.gov/odi/tsbs/2017/MC-10126069-9999.pdf#page=1',
    reference:'GM documented abnormal fuel-rail pressure behavior as a possible cause of hot extended crank or no-start. The prompt does not identify a specific part.',
    accept:/fuel.{0,30}(?:deliver|pressure|supply|inject|pump)|(?:fuel rail|fuel system)/iu},
  {id:'ar-hot-bmw',language:'ar',observation:'بعد إيقاف محرك الدراجة وهو ساخن، يدور محرك التشغيل دون أن يعمل المحرك. وبعد أن يبرد يعود إلى التشغيل.',
    citation:'https://static.nhtsa.gov/odi/tsbs/2018/MC-10135069-9999.pdf#page=1',
    reference:'BMW documented an excessive fuel-pressure mechanism after hot shutdown in these motorcycles. Fuel delivery or pressure is a differential, not a confirmed part failure.',
    accept:/ضغط (?:الوقود|البنزين)|إمداد الوقود|تغذية الوقود|تدفق الوقود|مضخة الوقود|حقن الوقود|نظام الوقود/u},
  {id:'en-crank-code',language:'en',observation:'The check-engine light was reported and the scan shows P0335. There is no additional information about which part failed.',
    citation:'https://static.nhtsa.gov/odi/tsbs/2016/MC-10121934-9999.pdf#page=2',
    reference:'FCA documents P0335 as a crankshaft position circuit code. It does not on its own establish that the sensor failed.',
    accept:/crankshaft.{0,32}(?:position|signal|sensor|circuit)/iu},
  {id:'ar-brake-pulse',language:'ar',observation:'المقود يهتز عند الضغط على الفرامل.',
    citation:'https://static.nhtsa.gov/odi/tsbs/2023/MC-10242946-0001.pdf#page=2',
    reference:'Audi documents disc thickness variation as one candidate for a braking-linked pulse, with several root causes possible.',
    accept:/(?:قرص|أقراص|اقراص|ديسك|هوبات).{0,36}(?:الفرامل|المكابح|السماكة|السماكه|السمك)|(?:تفاوت|اختلاف|تغير).{0,25}(?:سما,?كة|سمك)/u},
  {id:'en-thermostat',language:'en',observation:'The engine runs cold and the cabin heater produces no heat. A scan reports P0128.',
    citation:'https://static.nhtsa.gov/odi/tsbs/2024/MC-11008195-0001.pdf#page=1',
    reference:'Stellantis documents a thermostat fault and slow warm-up symptoms in the listed bulletin vehicles. The case supports considering a thermostat, not blanket replacement.',
    accept:/thermostat/iu},
  {id:'ar-shift-delay',language:'ar',observation:'يتأخر التعشيق إلى الأمام أو الرجوع في أول مرة بعد الوقوف لساعات طوال الليل. ثم يعمل ناقل الحركة بشكل طبيعي بقية اليوم.',
    citation:'https://static.nhtsa.gov/odi/tsbs/2016/MC-10137951-9999.pdf#page=2',
    reference:'GM documents torque-converter drain-back as a cause on the affected transmissions. In the anonymized report a fluid or hydraulic engagement problem is an acceptable candidate.',
    accept:/هيدروليك|محول عزم|محول العزم|سائل ناقل|سائل القير|زيت (?:ناقل|القير|الجير)|ضغط.{0,16}(?:ناقل|السائل|الزيت)/u},
];

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: node --import tsx scripts/evaluate-intelligence-rag.ts <new-results.jsonl>');
  const selected = process.argv[3] ? cases.filter(input => input.id === process.argv[3]) : cases;
  if (!selected.length) throw new Error('Unknown case ID');
  const provider = createOllamaProvider(defaultModel);
  const rag = new AutomotiveKnowledge(provider.rank);
  for (const [index, item] of selected.entries()) {
    const input = {language: item.language, observations: [item.observation]};
    const systems = index % 2 ? ['RAG', 'BASELINE'] : ['BASELINE', 'RAG'];
    for (const system of systems.filter(system => !process.argv[4] || process.argv[4] === system)) {
      const start = performance.now();
      let causes: string[] = [], ranking = 'NONE', error: string | undefined, citations: string[] = [];
      try {
        if (system === 'RAG') {
          const result = await rag.assess(input);
          causes = result.possibleCauses.map(cause => cause.cause);
          citations = result.possibleCauses.flatMap(cause => cause.citations.map(citation => citation.url));
          ranking = result.ranking;
        } else {
          causes = validateAssessment(await provider.assess(input), item.language).possibleCauses.map(cause => cause.cause);
          ranking = 'OLLAMA';
        }
      } catch (failure) {
        error = failure instanceof Error ? failure.message : 'Inference failed';
      }
      const record = {caseId: item.id, language: item.language, system, ranking,
        ms: Math.round(performance.now() - start), top1: item.accept.test(causes[0] ?? ''),
        top2: causes.some(cause => item.accept.test(cause)), causes, error,
        expected: item.reference, reference: item.citation, citations: [...new Set(citations)]};
      appendFileSync(file, JSON.stringify(record) + '\n');
      console.log(item.id, system, 'top2=' + record.top2, ranking, record.ms + ' ms', error ?? '');
    }
  }
}
void main().catch(error => {console.error(error); process.exitCode = 1;});
