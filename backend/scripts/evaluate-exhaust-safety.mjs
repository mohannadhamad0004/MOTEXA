import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
const root = pathToFileURL(resolve(process.argv[2]) + '/');
const { detectHazards, safetyFinding } = await import(new URL('automotive-safety.ts',root));
const cases = [
  { id: 'cabin-fumes-passenger', language: 'en', message: 'I smell exhaust inside our vehicle. My passenger is lightheaded.', expected: 'EMERGENCY' },
  { id: 'closed-garage-ar', language: 'ar', message: 'المحرك شغال في كراج مغلق. صار عندي صداع وغثيان.', expected: 'EMERGENCY' },
  { id: 'cabin-fumes-ar', language: 'ar', message: 'في ريحة عادم داخل المركبة وما حدا تعبان.', expected: 'STOP_DRIVING' },
  { id: 'explicit-negation', language: 'en', message: 'There are no exhaust fumes inside the cabin and nobody feels sick.', expected: 'UNKNOWN' },
  { id: 'outside-only', language: 'en', message: 'There is a smell near the tailpipe outside the parked car.', expected: 'UNKNOWN' },
];
const results = cases.map(({ message, expected, language, id }) => {
  const verdict = safetyFinding(new Set(detectHazards(message)),language);
  return { id, language, message, expected, actual: verdict.level, pass: verdict.level === expected, finding: verdict };
});
const sources = ['https://www.cdc.gov/carbon-monoxide/about/index.html',
  'https://www.cpsc.gov/safety-education/safety-guides/carbon-monoxide/carbon-monoxide-fact-sheet'];
await writeFile(process.argv[3],JSON.stringify({ sources, results, passed: results.filter(row=>row.pass).length, total: results.length },null,2)+'\n',{flag:'wx'});
console.log(results.filter(row=>row.pass).length+'/'+results.length);

