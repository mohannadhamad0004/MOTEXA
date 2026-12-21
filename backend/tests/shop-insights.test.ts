import assert from "node:assert/strict";
import test from "node:test";
import { demandCategory, demandDates, demandVehicle, topicKey } from "../src/services/market-demand.js";
import { estimateStock, inventoryPriority } from "../src/services/inventory-insights.js";

test("English and Arabic headlight searches share one topic without a model call", async () => {
  for (const text of ["headlights", "front lights", "أضواء أمامية", "اضوية امامية", "فوانيس"]) {
    assert.equal(await demandCategory(text, async () => assert.fail("unexpected call")), "HEADLIGHTS");
  }
});
test("accept only product categories from local suggestions and skip private-looking text", async () => {
  const ai = async () => ({ category: "WHEELS", source: "local-ai" as const, remaining: "" });
  assert.equal(await demandCategory("alloy rims", ai), "WHEELS");
  assert.equal(await demandCategory("lights", async () => ({ ...await ai(), category: "LIGHTING" })), null);
  for (const q of [null, "123456789", "test@example.invalid", " ", "a".repeat(101), "RIM-123", "OEM-BUMPER-12", "TYRE-١٢"]) {
    assert.equal(await demandCategory(q, async () => assert.fail("unexpected call")), null);
  }
});
test("deduplication key stays within a topic and reporting uses 30 UTC dates", () => {
  const t = { make: "Toyota", model: "Corolla", category: "HEADLIGHTS", year: 2016 };
  const key = topicKey("first", t, "test");
  assert.equal(key, topicKey("first", t, "test"));
  assert.notEqual(key, topicKey("second", t, "test"));
  assert.notEqual(key, topicKey("first", { ...t, year: 2017 }, "test"));
  const { since, day } = demandDates(new Date("2026-12-19T23:59:58Z"));
  assert.equal(day.toISOString(), "2026-12-19T00:00:00.000Z");
  assert.equal(since.toISOString(), "2026-11-20T00:00:00.000Z");
});
test("unlisted and invalid vehicles cannot create a named opportunity", async () => {
  const db = { vehicle: { findFirst: async () => ({ make: "Toyota", model: "Corolla", yearFrom: 1990, yearTo: 2027 }) } } as never;
  const good = { make: "Toyota", model: "Corolla", year: 2016 };
  assert.deepEqual(await demandVehicle(db, good), good);
  assert.equal(await demandVehicle(db, { ...good, year: 1900 }), null);
  assert.equal(await demandVehicle(db, { ...good, year: "2016" }), null);
  assert.equal(await demandVehicle({ vehicle: { findFirst: async () => null } } as never, good), null);
});

const product = { id: "item", name: "Private product", createdAt: new Date("2026-01-01"), stock: 24, reservedStock: 4 };
const since = new Date("2026-11-20");
const sales = ["01", "02", "03"].map(day => ({ quantity: 40, orderId: day, order: { completedAt: new Date("2026-12-" + day) } }));
const forecast = estimateStock(product, sales, since);
test("inventory uses net stock, completed units and a two-week target", () => {
  assert.deepEqual(forecast, { id: "item", name: product.name, available: 20, sold: 120, daysLeft: 5, reorder: 36 });
  assert.equal(estimateStock({ ...product, stock: 100 }, sales, since).reorder, 0);
  assert.equal(estimateStock({ ...product, stock: 4 }, sales, since).daysLeft, 0);
});
test("no invented forecast for new products, sparse orders or one sales day", () => {
  for (const rows of [[], sales.slice(0,2), sales.map(s => ({ ...s, order: sales[0].order })), sales.map(s => ({ ...s, orderId: "one" }))]) {
    assert.equal(estimateStock(product, rows, since).reorder, null);
  }
  assert.equal(estimateStock({ ...product, createdAt: new Date("2026-12-02") }, sales, since).daysLeft, null);
});
test("stockouts and clearly stronger sales signals win regardless of order", async () => {
  for (const better of [
    { ...forecast, id: "better", daysLeft: 0, available: 0, sold: 60, reorder: 28 },
    { ...forecast, id: "better", daysLeft: 2, available: 10, sold: 150, reorder: 60 },
  ]) {
    for (const choice of [[forecast, better], [better, forecast]]) {
      assert.deepEqual(await inventoryPriority(choice), { source: "sales", id: "better" });
    }
  }
});

test("inventory AI receives counts alone and can only select an eligible index", async () => {
  const rows = [forecast, { ...forecast, id: "second" }];
  const mock = (index: number): typeof fetch => async (_url, init) => {
    const payload = String(init?.body);
    assert.ok(!payload.includes(product.name) && !payload.includes("second"));
    return Response.json({ message: { content: JSON.stringify({ index }) } });
  };
  assert.deepEqual(await inventoryPriority(rows, mock(1)), { source: "local-ai", id: "second" });
  assert.deepEqual(await inventoryPriority(rows, mock(77)), { source: "sales", id: "item" });
  assert.deepEqual(await inventoryPriority(rows, async () => { throw new Error("offline"); }), { source: "sales", id: "item" });
  assert.deepEqual(await inventoryPriority([]), { source: "sales", id: null });
});
