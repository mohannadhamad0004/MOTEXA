import assert from "node:assert/strict";
import test from "node:test";
import { favoriteKey, favoritesFirst } from "../src/features/favorites/order.ts";

const entries = ["one", "two", "three", "four"].map(id => ({ id }));
for (const kind of ["shop", "company", "driver", "truck"]) {
  test(kind + " favorites float first while both groups retain their original order", () => {
    const keys = new Set([favoriteKey(kind, "four"), favoriteKey(kind, "two")]);
    const result = favoritesFirst(entries, kind, keys);
    assert.deepEqual(result.map(x => x.id), ["two", "four", "one", "three"]);
    assert.deepEqual(entries.map(x => x.id), ["one", "two", "three", "four"]);
    assert.equal(favoritesFirst(entries, kind, keys, true), entries);
  });
}
test("matching IDs in different categories, filtered providers and another account do not affect sorting", () => {
  const keys = new Set(["driver:three", "company:missing"]);
  assert.equal(favoritesFirst(entries, "company", keys), entries);
  assert.equal(favoritesFirst(entries.slice(0, 2), "driver", keys).length, 2);
  assert.equal(favoritesFirst(entries, "driver", new Set()), entries);
});
