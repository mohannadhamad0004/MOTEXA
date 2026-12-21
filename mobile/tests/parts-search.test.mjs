import assert from "node:assert/strict";
import test from "node:test";
import { matchPartsRequest } from "../src/features/catalog/vehicleMatch.ts";
import { CITIES } from "../src/core/constants/cities.ts";
import { EMPTY_FILTERS, filterParams } from "../src/features/catalog/filters.ts";

const vehicles = [
  { make: "Hyundai", makeAr: "هيونداي", model: "Elantra", modelAr: "النترا", yearFrom: 2000, yearTo: 2027 },
  { make: "Toyota", makeAr: "تويوتا", model: "Corolla", modelAr: "كورولا", yearFrom: 1995, yearTo: 2027 },
];
const parse = (query) => matchPartsRequest(query, vehicles, CITIES);

test("negated requests do not leak parts, cities or vehicles into the corrected request", () => {
  for (const q of ["I do not want brake pads", "لا أريد فلتر زيت", "مش بدي فحمات بريك"]) {
    assert.deepEqual(parse(q), { vehicle: null, filters: {}, remaining: "" });
  }
  assert.equal(parse("not brake pads, want oil filter").remaining, "oil filter");
  assert.equal(parse("لا أريد فلتر زيت بل فلتر هواء").remaining, "فلتر هواء");
  assert.deepEqual(parse("not Corolla in Nablus but spark plugs"), { vehicle: null, filters: {}, remaining: "spark plugs" });
});

test("Palestinian Arabic, attached prefixes, Arabic digits and city yield existing catalog filters", () => {
  const r = parse("بدي فحمات بريك للإلنترا ٢٠١٨ بسعر لحد ١٥٠ شيكل من نابلس");
  assert.equal(r.vehicle.v.model, "Elantra");
  assert.equal(r.vehicle.year, 2018);
  assert.deepEqual(r.filters, { maxPrice: "150", city: "Nablus" });
  assert.equal(r.remaining, "فحمات بريك");
});

test("mixed-language OEM, in-stock and decimal budget are independent of vehicle year", () => {
  const r = parse("OEM oil filter لكورولا 2016 in stock up to ₪89.50 برام الله");
  const params = filterParams({ ...EMPTY_FILTERS, ...r.filters });
  assert.equal(r.vehicle.v.model, "Corolla");
  assert.equal(r.vehicle.year, 2016);
  assert.equal(params.city, "Ramallah");
  assert.equal(params.maxPrice, "89.50");
  assert.equal(params.inStock, "1");
  assert.equal(params.partType, "OEM");
  assert.equal(r.remaining, "oil filter");
});

test("exact codes and out-of-range years never become a budget or an invented year", () => {
  assert.deepEqual(parse("A-1234"), { vehicle: null, filters: {}, remaining: "a-1234" });
  const r = parse("Elantra 1982");
  assert.equal(r.vehicle.year, null);
  assert.equal(r.remaining, "1982");
  assert.deepEqual(r.filters, {});
});

test("strict budgets are distinct from inclusive limits", () => {
  assert.equal(parse("oil filter under 100").filters.maxPrice, "99.99");
  assert.equal(parse("فلتر زيت أقل من ١٠٠ شيكل").filters.maxPrice, "99.99");
  assert.equal(parse("oil filter up to 100").filters.maxPrice, "100");
});

test("used condition, stock, sale, city and price range remain editable", () => {
  const r = parse("used rims in stock on sale in Beit Jala min 50 max 100");
  assert.equal(r.remaining, "rims");
  assert.deepEqual(r.filters, { conditions: ["USED"], inStock: true, onSale: true, city: "Beit Jala", minPrice: "50", maxPrice: "100" });
});
