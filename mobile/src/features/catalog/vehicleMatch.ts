// Car-aware search: find a vehicle from the list inside what the customer typed ("corolla 2016", "كورولا 2016",
// "hyundai elantra", "brake pads corolla"). Pure: no React, no network (vehicleMatch.check.ts exercises it).
import type { PartFilters } from "./filters";
import type { VehicleRow } from "./catalogService";

/** lowercase, collapsed spaces, Arabic letter variants folded (أ إ آ -> ا, ة -> ه, ى -> ي), Arabic digits -> 0-9 */
export const normSearch = (v: string) =>
  v
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export type VehicleHit = { v: VehicleRow; year: number | null; rest: string };

/** where `needle` (whole words) sits in `tokens`, or -1 */
const at = (tokens: string[], needle: string) => {
  const n = needle.split(" ");
  for (let i = 0; i + n.length <= tokens.length; i++) if (n.every((w, j) => tokens[i + j] === w)) return i;
  return -1;
};

/**
 * The vehicle named in `q`: a model name (EN or AR, whole words; a purely numeric model like "2008" only together with its make),
 * the make words dropped too, and a 4-digit year taken only when it is inside that model's years. `rest` = the words left for the
 * part-name search. The longest model name wins ("Grand i10" over "i10"). Null when no model is named.
 */
export function matchVehicle(q: string, list: VehicleRow[]): VehicleHit | null {
  const tokens = normSearch(q).split(" ").filter(Boolean);
  if (!tokens.length) return null;
  let best: { v: VehicleRow; start: number; len: number } | null = null;
  for (const v of list) {
    const makes = [normSearch(v.make), normSearch(v.makeAr)];
    const hasMake = makes.some((m) => at(tokens, m) >= 0);
    for (const name of [normSearch(v.model), normSearch(v.modelAr)]) {
      if (!name || (/^\d+$/.test(name) && !hasMake)) continue;
      const i = at(tokens, name);
      const len = name.split(" ").length;
      if (i >= 0 && (!best || len > best.len || (len === best.len && hasMake))) best = { v, start: i, len };
    }
  }
  if (!best) return null;
  const used = new Set<number>();
  for (let j = 0; j < best.len; j++) used.add(best.start + j);
  for (const m of [normSearch(best.v.make), normSearch(best.v.makeAr)]) {
    const i = at(tokens, m);
    if (i >= 0) m.split(" ").forEach((_, j) => used.add(i + j));
  }
  let year: number | null = null;
  tokens.forEach((w, i) => {
    if (year === null && !used.has(i) && /^\d{4}$/.test(w) && +w >= best!.v.yearFrom && +w <= best!.v.yearTo) {
      year = +w;
      used.add(i);
    }
  });
  return { v: best.v, year, rest: tokens.filter((_, i) => !used.has(i)).join(" ") };
}

// Resolve corrections before removing punctuation and filler words like "want".
// An unclear negative request must not contribute any filters or market signal.
function positiveRequest(input: string) {
  const negation = /(?:^|\s)(?:not|no|don't|don’t|dont|except|without|مش|لا|غير|بدون|ليس|عدا)(?=\s|$)/i;
  if (!negation.test(input)) return input;
  const clauses = input.split(/(?:\s+(?:بل|لكن|but)|[,،]\s*(?:(?:i )?want|instead|بدي|اريد|أريد|بل|لكن|but))\s+/i);
  const last = clauses.at(-1)!;
  return clauses.length > 1 && !negation.test(last) ? last : "";
}

/** Parse only explicit constraints. No model gets to set a price, a shop city or a vehicle. */
export function matchPartsRequest(query: string, list: VehicleRow[], cities: readonly { name: string; ar: string }[]) {
  const filters: Partial<PartFilters> = {};
  let text = positiveRequest(query.trim()).toLowerCase().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, ".").replace(/\s+/g, " ").trim();
  // Parse decimal prices before normSearch strips punctuation. Keep bare years and OEM numbers intact.
  const price = /(?:^|\s)(?:بسعر )?(under|less than|[أا]قل من|up to|max(?:imum)?|at most|لحد|حتى|بحد اقصى|at least|min(?:imum)?|على الأقل)\s*₪?\s*(\d{1,7}(?:\.\d{1,2})?)(?:\s*(?:₪|شيكل|nis|ils))?(?=\s|$)/gi;
  text = text.replace(price, (_, limit: string, value: string) => {
    if (/^(at least|min|minimum|على الأقل)$/.test(limit)) filters.minPrice = value;
    else if (/^(under|less than|[أا]قل من)$/.test(limit)) {
      // The catalog's upper bound is inclusive. Express strict limits in agorot.
      if (Number(value) === 0) return _;
      filters.maxPrice = (Number(value) - 0.01).toFixed(2);
    } else filters.maxPrice = value;
    return " ";
  });
  text = " " + normSearch(text) + " ";
  function take(pattern: RegExp) {
    if (!pattern.test(text)) return false;
    text = text.replace(pattern, " ");
    return true;
  }
  if (take(/ (?:in stock|متوفره?|متوافره?) /)) filters.inStock = true;
  if (take(/ (?:on sale|عليها خصم) /)) filters.onSale = true;
  if (take(/ (?:used|مستعمله?) /)) filters.conditions = ["USED"];
  else if (take(/ (?:new|جديده?) /)) filters.conditions = ["NEW"];
  if (take(/ (?:oem|اصليه?) /)) filters.partType = "OEM";
  else if (take(/ (?:aftermarket|بديله?) /)) filters.partType = "AFTERMARKET";

  for (const city of cities) {
    const names = [normSearch(city.name), normSearch(city.ar), "ب" + normSearch(city.ar)];
    const name = names.find((n) => text.includes(" " + n + " "));
    if (name) {
      filters.city = city.name;
      text = text.replace(" " + name + " ", " ");
      break;
    }
  }
  // Attached Arabic prepositions in e.g. للإلنترا and لكورولا. Only strip on a real model name.
  const models = new Set(list.flatMap((v) => [normSearch(v.modelAr), normSearch(v.makeAr)]));
  const words = text.trim().split(/\s+/).map((w) => {
    if (!w.startsWith("ل") || models.has(w)) return w;
    const candidates = w.startsWith("لل") ? [w.slice(2), "ا" + w.slice(1), w.slice(1)] : [w.slice(1)];
    return candidates.find((s) => models.has(s)) ?? w;
  });
  const vehicle = matchVehicle(words.join(" "), list);
  const remaining = (vehicle?.rest ?? words.join(" ")).split(" ")
    .filter((w) => !["بدي", "بدّي", "ابحث", "عن", "من", "في", "for", "in", "from", "i", "need", "want", "a", "an", "and", "بسعر"].includes(w))
    .join(" ");
  return { vehicle, filters, remaining };
}
