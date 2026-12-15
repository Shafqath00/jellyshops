import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopProvider } from "@/contexts/shop-context";
import type { Product } from "@/lib/domain";
import { GuidedProductBuilder } from "./guided-product-builder";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), forward: vi.fn() }), useParams: () => ({}), usePathname: () => "/admin/products/new" }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-demo", currency: "GBP", country: "GB", name: "Demo", slug: "demo" };
  const session = { access_token: "jelly-demo-merchant" };
  return { authApiOrigin: () => "http://localhost:3001", useAuth: () => ({ activeStore, session }) };
});
vi.setConfig({ testTimeout: 30_000 });

function mockApi(options: { failSave?: boolean } = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const address = String(url);
    if (address.includes("/taxonomy/categories")) return new Response(JSON.stringify({ categories: [], templates: [] }));
    if (address.includes("/catalog/collections")) return new Response(JSON.stringify({ nodes: [], nextCursor: null }));
    if (address.includes("/digital-products/")) return new Response(JSON.stringify({ fulfillmentType: "PHYSICAL", assets: [] }));
    if (address.includes("/custom-data/metafield-values")) return new Response(JSON.stringify({ values: [] }));
    if (address.includes("/custom-data/metafields")) return new Response(JSON.stringify([]));
    if (address.includes("/media")) return new Response(JSON.stringify({ nodes: [] }));
    if (options.failSave) return new Response(JSON.stringify({ error: { message: "The store is full." } }), { status: 409 });
    const input = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ ...input, id: "new-product", storeId: "store-demo", media: [], tags: [], variants: input.variants.map((variant: object) => ({ ...variant, id: "v1", quantity: 0, available: true })), available: true }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const productCalls = (mock: ReturnType<typeof mockApi>) => mock.mock.calls.filter(([url]) => String(url).includes("/catalog/products"));
const body = (call: ReturnType<typeof productCalls>[number]) => JSON.parse(String(call[1]?.body));

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("draft autosave", () => {
  it("saves a new product as a draft once it has a name and a price, then updates the same product", async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();
    render(<ShopProvider><GuidedProductBuilder /></ShopProvider>);

    await user.type(screen.getByLabelText(/product name/i), "Oat mug");
    await new Promise((resolve) => setTimeout(resolve, 3200));
    expect(productCalls(fetchMock)).toHaveLength(0); // no price yet: nothing to save

    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("button", { name: "Skip" }));
    await user.click(screen.getByRole("button", { name: "Skip" }));
    await user.type(screen.getByLabelText(/^Price/), "12");
    await waitFor(() => expect(productCalls(fetchMock)).toHaveLength(1), { timeout: 6000 });
    const [first] = productCalls(fetchMock);
    expect(first[1]?.method).toBe("POST");
    expect(body(first)).toMatchObject({ status: "DRAFT" });
    expect(await screen.findByText("Draft saved")).toBeInTheDocument();
    expect(window.localStorage.getItem("jelly-product-draft:store-demo")).toBeNull();

    await user.type(screen.getByLabelText(/^Price/), "5");
    await waitFor(() => expect(productCalls(fetchMock)).toHaveLength(2), { timeout: 6000 });
    const second = productCalls(fetchMock)[1];
    expect(second[1]?.method).toBe("PATCH");
    expect(String(second[0])).toContain("/catalog/products/new-product");
    expect(body(second)).toMatchObject({ status: "DRAFT" });
  });

  it("says so, and keeps the copy on this device, when a draft cannot be saved", async () => {
    const fetchMock = mockApi({ failSave: true });
    const user = userEvent.setup();
    render(<ShopProvider><GuidedProductBuilder /></ShopProvider>);
    await user.type(screen.getByLabelText(/product name/i), "Oat mug");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("button", { name: "Skip" }));
    await user.click(screen.getByRole("button", { name: "Skip" }));
    await user.type(screen.getByLabelText(/^Price/), "12");
    expect(await screen.findByText("Not saved. Kept on this device", {}, { timeout: 6000 })).toBeInTheDocument();
    expect(productCalls(fetchMock)).toHaveLength(1);
    await new Promise((resolve) => setTimeout(resolve, 3200));
    expect(productCalls(fetchMock)).toHaveLength(1); // no retry until something changes
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("never saves a live product on its own", async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();
    const product: Product = { id: "p1", storeId: "store-demo", name: "Mug", slug: "mug", description: "", category: "Home", imageUrl: "", published: true, archived: false, featured: false, variants: [{ id: "v1", name: "Standard", sku: "", priceMinor: 25000, stock: 4, options: {} }] };
    render(<ShopProvider><GuidedProductBuilder initial={product} /></ShopProvider>);
    await user.click(screen.getByRole("button", { name: "Change price" }));
    await user.type(screen.getByLabelText(/^Price/), "1");
    await new Promise((resolve) => setTimeout(resolve, 3500));
    expect(productCalls(fetchMock)).toHaveLength(0);
  });
});
