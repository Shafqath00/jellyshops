import { describe, expect, it } from "vitest";
import type { BrandKitDocument, DynamicBinding } from "@jelly/storefront-schema";
import { DynamicValueResolver } from "./resolver.js";
import { StorefrontBindingValueService, type BindingValueSources } from "./binding-values.js";

const noData = {
  listMetafieldDefinitions: async () => [],
  getMetafieldValue: async () => null,
  getMetaobjectDefinition: async () => null,
  getMetaobjectEntry: async () => null,
};
const resolver = new DynamicValueResolver(noData, noData);
const brand = (slot: string, index?: number): DynamicBinding => ({ kind: "brand", slot, ...(index === undefined ? {} : { index }) });
const kit: BrandKitDocument = { version: 1, slots: { tagline: "Beds for deep sleep", empty: "  ", promise: ["Free delivery", "", "10-year guarantee"], heroPhoto: { mediaId: "m1" } } };

describe("brand kit bindings", () => {
  it("resolves text, one list entry, a whole list and a photo id", async () => {
    const context = { brand: kit };
    expect(await resolver.resolveWithType("s", brand("tagline"), context)).toEqual({ value: "Beds for deep sleep", valueType: "string" });
    expect(await resolver.resolveWithType("s", brand("promise", 2), context)).toEqual({ value: "10-year guarantee", valueType: "string" });
    expect(await resolver.resolveWithType("s", brand("promise"), context)).toEqual({ value: ["Free delivery", "10-year guarantee"], valueType: "list:string" });
    expect(await resolver.resolveWithType("s", brand("heroPhoto"), context)).toEqual({ value: "m1", valueType: "image" });
  });

  it("gives nothing for empty, missing or unfilled slots, so the starter text stays", async () => {
    const context = { brand: kit };
    for (const binding of [brand("empty"), brand("nope"), brand("promise", 1), brand("promise", 9)]) {
      expect((await resolver.resolveWithType("s", binding, context)).value).toBeNull();
    }
    expect((await resolver.resolveWithType("s", brand("tagline"), {})).value).toBeNull();
  });
});

describe("binding values for brand slots", () => {
  const sources = (calls: string[]): BindingValueSources => ({
    product: async () => null, collection: async () => null, page: async () => null, blog: async () => null, article: async () => null,
    storeName: async () => "Shop",
    media: async (_store, id) => id === "m1" ? { url: "/api/public/media/s/m1", alt: "Room" } : null,
    brandKit: async (storeId) => { calls.push(storeId); return kit; },
  });

  it("turns a photo slot into a URL and reads the kit only when a slot is asked for", async () => {
    const calls: string[] = [];
    const service = new StorefrontBindingValueService(resolver, sources(calls));
    const plain = await service.resolve("s", { bindings: [{ kind: "resource_field", resource: "store", field: "name" }] }, { includeDrafts: false });
    expect(plain[0]?.value).toBe("Shop");
    expect(calls).toEqual([]);
    const values = await service.resolve("s", { bindings: [brand("heroPhoto"), brand("tagline")] }, { includeDrafts: false });
    expect(values.map(({ value }) => value)).toEqual([{ url: "/api/public/media/s/m1", alt: "Room" }, "Beds for deep sleep"]);
    expect(calls).toEqual(["s"]);
  });
});
