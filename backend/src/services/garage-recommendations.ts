import { askPartsModel } from "./parts-ai.js";
import { fitStatus } from "./fitment.js";

type Vehicle = { id: string; make: string; model: string; year: number; generationId: string | null };
type Candidate = {
  id: string; category: string | null; isUniversal: boolean;
  fitments: { make: string; model: string; yearFrom: number; yearTo: number; generationId: string | null; trim: string | null }[];
};
type Pick = { id: string; category: string | null; carIds: string[]; checkVariant: boolean };
const MAX_PICKS = 10;
const MODEL_LIMIT = 16;

// A known generation mismatch is never eligible. Keep universal products separate
// from explicit vehicle matches, especially for items sold by size such as rims.
export function garageCandidates(cars: Vehicle[], products: Candidate[]): Pick[] {
  if (!cars.length) return [];
  const picks: Pick[] = [];
  for (const product of products) {
    const carIds: string[] = [];
    let checkVariant = false;
    for (const car of cars) {
      const matches = product.fitments.filter(f =>
        (!f.generationId || !car.generationId || f.generationId === car.generationId) &&
        fitStatus({ isUniversal: false, fitments: [f] }, car) === "FITS");
      if (!matches.length) continue;
      carIds.push(car.id);
      if (!matches.some(f => !f.trim && (!f.generationId || car.generationId))) checkVariant = true;
    }
    if (carIds.length || product.isUniversal) picks.push({ id: product.id, category: product.category, carIds, checkVariant });
  }
  return picks;
}

// Cover as many different cars as possible before repeating a category.
// Input order breaks ties and is independent of which car is currently active.
export function spreadPicks(picks: Pick[], limit: number): Pick[] {
  const remaining = [...picks];
  const seen = new Set<string>();
  const categories = new Set<string | null>();
  const result: Pick[] = [];
  while (remaining.length && result.length < limit) {
    const score = (p: Pick) => (p.carIds.some(id => !seen.has(id)) ? 8 : 0) +
      (p.carIds.length ? 4 : 0) + (categories.has(p.category) ? 0 : 1);
    const best = remaining.reduce((a, b) => score(b) > score(a) ? b : a);
    result.push(best);
    remaining.splice(remaining.indexOf(best), 1);
    best.carIds.forEach(id => seen.add(id));
    categories.add(best.category);
  }
  return result;
}

async function modelOrder(cars: Vehicle[], picks: Pick[], request: typeof fetch): Promise<number[] | null> {
  // Only ordinal positions and vehicle/catalog facts go to the local process.
  // No account IDs, nicknames, active status, seller text or other private fields.
  const payload = JSON.stringify({
    cars: cars.map(({ make, model, year }) => [make, model, year]),
    parts: picks.map((p, index) => ({
      index, category: p.category, vehicles: p.carIds.map(id => cars.findIndex(c => c.id === id)),
      checkVariant: p.checkVariant,
    })),
  });
  const { value } = await askPartsModel(request, "garage", payload,
    "Rank the provided car parts for shopping across the whole garage. Give every car equal weight. Prefer useful vehicle-specific categories and diversity. Empty vehicles means universal, check size. Do not diagnose faults. Return all part indices exactly once, most relevant first.",
    {
      type: "object", properties: { order: { type: "array", items: { type: "integer", enum: picks.map((_, i) => i) } } },
      required: ["order"], additionalProperties: false,
    }, 96, ({ order }) => {
      if (!Array.isArray(order) || order.length !== picks.length || new Set(order).size !== picks.length ||
          !order.every(i => Number.isInteger(i) && i >= 0 && i < picks.length)) return null;
      return order as number[];
    });
  return value;
}

export async function rankGarage(cars: Vehicle[], products: Candidate[], request = fetch) {
  const candidates = spreadPicks(garageCandidates(cars, products), MODEL_LIMIT);
  // With one vehicle-specific item and one universal item the coverage rule
  // always puts the first one ahead. No model output could change the order.
  const specific = candidates.filter(p => p.carIds.length).length;
  const order = specific > 0 && (specific > 1 || candidates.length > 2)
    ? await modelOrder(cars, candidates, request) : null;
  const ranked = order ? order.map(i => candidates[i]) : candidates;
  return {
    source: order ? "local-ai" : "catalog",
    picks: spreadPicks(ranked, MAX_PICKS),
  };
}
