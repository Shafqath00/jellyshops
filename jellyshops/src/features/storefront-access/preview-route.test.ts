import { beforeEach, expect, it, vi } from "vitest";

const exchange = vi.fn();
vi.mock("@/features/storefront-access/access-api", async (original) => ({ ...(await original<object>()), exchangePreviewToken: (...args: unknown[]) => exchange(...args), loadStoreDetails: async (slug: string) => slug === "oak" ? { id: "store-1", name: "Oak", slug: "oak" } : null }));

const { GET } = await import("@/app/api/storefront-preview/route");
beforeEach(() => exchange.mockReset());

it("keeps the preview in a cookie and sends the owner to the shop page without the token", async () => {
  exchange.mockResolvedValue("session.1.sig");
  const response = await GET(new Request("http://shop.test/api/storefront-preview?store=oak&token=link.1.x&next=/products/bed"));
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe("http://shop.test/oak/products/bed");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  expect(response.headers.get("set-cookie")).toMatch(/jelly-access-store-1=session\.1\.sig;.*HttpOnly/i);
  expect(exchange).toHaveBeenCalledWith("store-1", "link.1.x");
});

it("never sends anyone to another site, and sets no cookie for a wrong link", async () => {
  exchange.mockResolvedValue(null);
  for (const next of ["//evil.test", "https://evil.test", "/\\evil.test"]) {
    const response = await GET(new Request(`http://shop.test/api/storefront-preview?store=oak&token=x&next=${encodeURIComponent(next)}`));
    expect(response.headers.get("location")).toBe("http://shop.test/oak");
    expect(response.headers.get("set-cookie")).toBeNull();
  }
  expect((await GET(new Request("http://shop.test/api/storefront-preview?store=nope&token=x"))).status).toBe(404);
});
