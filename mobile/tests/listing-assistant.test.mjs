import assert from "node:assert/strict";
import test from "node:test";
import { openFields, applyListingDraft } from "../src/features/parts/listingDraft.ts";

const fitment = { make: "Toyota", model: "Corolla", yearFrom: 2014, yearTo: 2019 };
const product = { name: "My name", brand: "", partNumber: "", price: 0, stock: 0, condition: "NEW", isUniversal: false, fitments: [], imageUri: "local" };
const fields = { name: "Other", brand: "Bosch", partNumber: "A1", fitment, price: 15, stock: 0, condition: "USED", partType: "AFTERMARKET" };

test("preview protects entered text, manual zeroes and prior selections", () => {
  const preview = openFields(fields, product, { price: true, condition: true, partType: true });
  assert.deepEqual(preview, { brand: "Bosch", partNumber: "A1", fitment, stock: 0 });
  const result = applyListingDraft(product, preview, false);
  assert.equal(result.stock, 0);
  assert.equal(result.price, undefined);
  assert.equal(result.product.imageUri, "local");
  assert.equal(result.product.name, "My name");
  assert.equal(result.product.brand, "Bosch");
  assert.equal(product.brand, "");
  assert.equal(result.product.condition, "NEW");
});

test("fitment requires explicit acceptance and cannot replace manual rows or universal status", () => {
  assert.deepEqual(applyListingDraft(product, fields, false).product.fitments, []);
  assert.deepEqual(applyListingDraft(product, fields, true).product.fitments, [fitment]);
  for (const p of [{ ...product, isUniversal: true }, { ...product, fitments: [fitment] }]) {
    assert.equal(openFields(fields, p, {}).fitment, undefined);
    assert.equal(applyListingDraft(p, fields, true).product.fitments, p.fitments);
  }
});

test("unexpected fields cannot publish, change the photo or set universal", () => {
  const result = applyListingDraft(product, { imageUri: "changed", isUniversal: true, hidden: false }, true);
  assert.equal(result.product.imageUri, "local");
  assert.equal(result.product.isUniversal, false);
  assert.equal(result.product.hidden, undefined);
});
