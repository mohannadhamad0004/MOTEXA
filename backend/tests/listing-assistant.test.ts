import test from "node:test";
import assert from "node:assert/strict";
import { listingDraft, listingText } from "../src/services/listing-assistant.js";

const car = { make: "Toyota", model: "Corolla", makeAr: "تويوتا", modelAr: "كورولا", yearFrom: 1990, yearTo: 2027 };
const offline = async (): Promise<Response> => { throw new Error("unavailable"); };
const model = (data: unknown) => async () => Response.json({ message: { content: JSON.stringify(data) } });
const parse = async (text: string, ai = offline) => (await listingDraft(listingText(text)!, [car], ai)).fields;

test("rejects wrong types, blank, bare numbers and excessive input", () => {
  for (const value of [false, null, {}, " ", "2020", "a".repeat(601)]) assert.equal(listingText(value), null);
});

test("model cannot choose price, stock, part number, compatibility or universal status", async () => {
  const fields = await parse("New Bosch front brake pads for Toyota Corolla 2014–2019, part number BP-42, 180 shekels, 10 available",
    model({ name: "front brake pads", category: "BRAKE_PADS", brand: "Bosch", price: 1, stock: 999, partNumber: "fake", isUniversal: true, fitment: {} }));
  assert.deepEqual(fields, { name: "front brake pads", category: "BRAKE_PADS", brand: "Bosch", condition: "NEW", price: 180, stock: 10,
    partNumber: "BP-42", fitment: { make: "Toyota", model: "Corolla", yearFrom: 2014, yearTo: 2019 } });
});

test("Arabic wording, attached prefixes, Arabic digits and ranges work offline", async () => {
  const fields = await parse("فحمات بريك بوش لتويوتا كورولا من ٢٠١٤ ل ٢٠١٩ اصلية جديدة سعرها ١٨٠٫٥٠ شيكل وعندي ١٠ قطع");
  assert.equal(fields.price, 180.5);
  assert.equal(fields.stock, 10);
  assert.equal(fields.category, "BRAKE_PADS");
  assert.equal(fields.condition, "NEW");
  assert.equal(fields.partType, undefined);
  assert.deepEqual(fields.fitment, { make: "Toyota", model: "Corolla", yearFrom: 2014, yearTo: 2019 });
});

test("mixed language category is checked and ungrounded brands are dropped", async () => {
  const draft = await listingDraft("فلتر زيت Bosch for Toyota Corolla 2016, SKU Z-50, ₪89.50 stock 0", [car],
    model({ name: "فلتر زيت", category: "ENGINE_OIL", brand: "Denso" }));
  assert.equal(draft.source, "local-ai");
  assert.equal(draft.fields.category, "OIL_FILTERS");
  assert.equal(draft.fields.brand, undefined);
  assert.equal(draft.fields.price, 89.5);
  assert.equal(draft.fields.stock, 0);
  assert.equal(draft.fields.fitment?.yearTo, 2016);
});

test("unsupported, reversed, incomplete and negated fitments stay blank", async () => {
  for (const text of ["Toyota Corolla 2019-2016", "Toyota Corolla 1989", "Toyota Corolla 2016-20", "Toyota Corolla 2016-",
    "Toyota Corolla", "Corolla 2016", "Toyota Camry 2016", "not for Toyota Corolla 2016", "Toyota Corolla 2016–2038", "Toyota Corolla 2014–2019 or 2022"]) {
    assert.equal((await parse(text)).fitment, undefined, text);
  }
});

test("omits malformed, ambiguous or unlabelled numbers", async () => {
  for (const text of ["part 2016 55 3", "price 10.999 stock 2.5", "price 1,200 stock 1,200", "price 12 price 34 stock 1 stock 2", "price -100 stock -1", "1,200 shekels and 3,500 units", "price 135 USD", "price 55 دينار"]) {
    const draft = await parse(text);
    assert.equal(draft.price, undefined, text);
    assert.equal(draft.stock, undefined, text);
  }
});

test("unusable model replies and offline results are labelled as basic extraction", async () => {
  for (const reply of [offline, model({ name: "fake", category: "WHEELS" }), model({ name: "oil filter", category: "FILTERS" }), async () => new Response("bad")]) {
    const result = await listingDraft("oil filter price 30", [car], reply);
    assert.deepEqual(result, { source: "rules", fields: { name: "oil filter", category: "OIL_FILTERS", price: 30 } });
  }
});
