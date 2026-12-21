import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Load the real client with an isolated transport and no React Native dependencies.
const transport = "data:text/javascript," + encodeURIComponent(`
  export let request;
  export const api = (...args) => request(...args);
  export const replyWith = handler => { request = handler; };
  export const getAccessToken = null, postSessionEvent = null;
  export const submitDemandEvent = null, publicImageUrl = null;
`);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith("/catalog/catalogService.ts") &&
        ["../shared/api", "./demandRetry", "../../core/constants/files"].includes(specifier)) {
      return { url: transport, shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { catalogService } = await import("../src/features/catalog/catalogService.ts");
hooks.deregister();
const { replyWith } = await import(transport);

test("Tow tab reads the companies from the response and preserves filters", async () => {
  const companies = [{ id: "one" }, { id: "two" }];
  replyWith(async (method, path) => {
    assert.equal(method, "GET");
    assert.equal(path, "/catalog/tow/companies?sort=available&q=A%26B&availableOnly=1");
    return { success: true, companies };
  });
  assert.deepEqual(await catalogService.listTowCompanies({
    sort: "available", q: " A&B ", availableOnly: true,
  }), companies);
});

test("empty Tow listings and failed requests stay distinct", async () => {
  replyWith(async (_, path) => {
    assert.equal(path, "/catalog/tow/companies");
    return { success: true, companies: [] };
  });
  assert.deepEqual(await catalogService.listTowCompanies(), []);
  replyWith(async () => { throw new Error("offline"); });
  await assert.rejects(catalogService.listTowCompanies({ availableOnly: false }), /offline/);
});
