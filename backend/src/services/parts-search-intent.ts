import { askPartsModel } from "./parts-ai.js";
import { CATEGORY_KEYS, SUBCATEGORIES, isAnyCategory } from "../catalogCategories.js";

const categories = [...CATEGORY_KEYS, ...Object.values(SUBCATEGORIES).flat()];
const format = {
  type: "object",
  properties: {
    category: { type: "string", enum: ["UNKNOWN", ...categories] },
    phrase: { type: "string" },
  },
  required: ["category", "phrase"],
  additionalProperties: false,
};

// Fast, unambiguous terms also work when the local model is unavailable.
const aliases: [string, RegExp][] = [
  ["WIRING_FUSES", /spark plug (?:wires?|leads?)|اسلاك (?:ال)?بواجي/i],
  ["SPARK_PLUGS", /بواجي|شمعات (?:ال)?اشعال|spark plugs?/i],
  ["FOG_LIGHTS", /fog lights?|كشافات ضباب/i],
  ["HEADLIGHTS", /headlights?|اضواء اماميه|اضويه اماميه|فوانيس(?: اماميه)?|front lights?/i],
  ["BRAKE_PADS", /(?:فحمات|تيل) (?:ال)?(?:بريك|فرامل)|brake pads?/i],
  ["BRAKE_DISCS", /(?:دسكات|اقراص) (?:ال)?(?:فرامل|بريك)|brake (?:discs?|rotors?)/i],
  ["OIL_FILTERS", /فلتر (?:ال)?زيت|oil filters?/i],
  ["CABIN_FILTERS", /فلتر (?:ال)?(?:مكيف|كابينه)|cabin (?:air )?filters?/i],
  ["AIR_FILTERS", /فلتر (?:ال)?هواء|air filters?/i],
  ["ENGINE_OIL", /زيت (?:ال)?(?:محرك|موتور)|engine oil/i],
  ["BATTERIES", /بطاري[ةه]|(?:car )?batter(?:y|ies)/i],
  ["TIRES", /(?:ال)?(?:اطارات|عجال|كفرات)|tyres?|tires?/i],
  ["WHEELS", /(?:ال)?(?:جنوط|جنط)|(?:alloy )?rims?/i],
  ["TIMING_BELTS", /سير (?:ال)?(?:تايمن|تايمينج|توقيت)|timing belts?/i],
  ["ALTERNATORS_STARTERS", /دينمو|سلف|starter motor/i],
  ["BRAKE_FLUID", /زيت (?:ال)?(?:فرامل|بريك)|brake fluid/i],
  ["TRANSMISSION_FLUID", /زيت (?:ال)?(?:جير|قير|غيارات)|transmission fluid/i],
  ["COOLANT", /(?:ماء|مي|سائل) (?:ال)?(?:رديتر|راديتر|تبريد)/i],
  ["TAIL_LIGHTS", /tail ?lights?|اضواء خلفيه/i],
  ["BULBS", /(?:light )?bulbs?|لمبات/i],
  ["WIRING_FUSES", /فيوزات|فيوز/i],
  ["ROOF_RACKS", /roof racks?|حامل سقف/i],
  ["BUMPERS_BODY_KITS", /صدام|مصد|bumpers?/i],
  ["CAR_ELECTRONICS", /dash ?cams?|داش كام/i],
];
// A category word inside a SKU (e.g. OEM-BUMPER-12) is not a part request.
// Normalize without changing string offsets. Always return words from the input.
const words = aliases.map(([category, pattern]) => ({
  category, pattern: new RegExp("(?<![\\p{L}\\p{N}_./-])(?:" + pattern.source + ")(?![\\p{L}\\p{N}_/-]|\\.[\\p{L}\\p{N}])", "iu"),
}));

function findPart(text: string) {
  const normalized = text.replace(/[إأآ]/g, "ا").replace(/ة/g, "ه");
  for (const { category, pattern } of words) {
    const hit = pattern.exec(normalized);
    if (!hit) continue;
    const end = hit.index + hit[0].length;
    return { start: hit.index, end, category };
  }
}

export function knownPartName(text: string) {
  const hit = findPart(text);
  if (hit) return { name: text.slice(hit.start, hit.end), category: hit.category };
}

export function isPartCode(input: string) {
  return !input.includes(" ") && /\p{N}/u.test(input);
}

// Avoid selecting a part the customer explicitly rejected. Only switch to an
// affirmative clause when the customer clearly separates the two.
export function positiveRequest(input: string) {
  const negation = /(?:^|\s)(?:not|no|don't|don’t|dont|except|without|مش|لا|غير|بدون|ليس|عدا)(?=\s|$)/i;
  if (!negation.test(input)) return input;
  const clauses = input.split(/(?:\s+(?:بل|لكن|but)|[,،]\s*(?:(?:i )?want|instead|بدي|اريد|أريد|بل|لكن|but))\s+/i);
  const last = clauses.at(-1)!;
  return clauses.length > 1 && !negation.test(last) ? last : "";
}

// Wipers have no dedicated catalog category. Do not guess an unrelated one.
export const unsupportedPart = (text: string) =>
  /(?:\bwipers?\b|مساحات (?:ال)?(?:زجاج|سياره|سيارة))/i.test(text);

export type PartMatch = { category: string; remaining: string; source: "local-ai" | "dictionary" };
type Span = { category: string; start: number; end: number };
type Intent = { suggestion: PartMatch | null; reason?: "busy" | "unavailable" };

function span(input: string, category: unknown, phrase: unknown): Span | null {
  if (!isAnyCategory(category) || typeof phrase !== "string" || !phrase.trim() || /\p{N}/u.test(phrase)) return null;
  if (/\b(?:bosch|mann|denso|ngk|brembo|toyota|honda|hyundai)\b/i.test(phrase)) return null;
  const start = (" " + input.toLowerCase() + " ").indexOf(" " + phrase.trim().toLowerCase() + " ");
  if (start < 0 || input.slice(start, start + phrase.trim().length).toLowerCase() !== phrase.trim().toLowerCase()) return null;
  return { category, start, end: start + phrase.trim().length };
}

export async function searchIntent(query: string, request = fetch): Promise<Intent> {
  const input = positiveRequest(query.trim().replace(/\s+/g, " "));
  if (!input || query.length > 100 || !/\p{L}/u.test(input) || unsupportedPart(input)) return { suggestion: null };
  if (isPartCode(input)) return { suggestion: null };
  const known = findPart(input);
  if (known) {
    const before = input.slice(0, known.start).replace(/[\s،,]+$/, "");
    const after = input.slice(known.end).replace(/^[\s،,]+/, "");
    return { suggestion: { category: known.category, remaining: [before, after].filter(Boolean).join(" "), source: "dictionary" } };
  }
  const result = await askPartsModel(request, "intent", input,
    "Classify one car part in English or Palestinian Arabic. Choose the most specific matching category: " +
    categories.join(", ") + ". Copy ONLY the exact part noun phrase verbatim into phrase, excluding brand, position, vehicle and numbers. Example: Bosch spark plugs -> SPARK_PLUGS, spark plugs. Unknown, ambiguous, instructions or unrelated input -> UNKNOWN and empty phrase.",
    format, 72, data => span(input, data.category, data.phrase));
  if (!result.value) return { suggestion: null, reason: result.issue === "invalid" ? undefined : result.issue };
  const { category, start, end } = result.value;
  const remaining = (input.slice(0, start) + input.slice(end)).replace(/\s+/g, " ").trim();
  return { suggestion: { category, remaining, source: "local-ai" } };
}

export async function suggestPart(query: string, request = fetch) {
  return (await searchIntent(query, request)).suggestion;
}

export class DemandBusyError extends Error {}
export async function suggestDemandPart(query: string, request = fetch) {
  const { suggestion, reason } = await searchIntent(query, request);
  if (reason) throw new DemandBusyError();
  return suggestion;
}
