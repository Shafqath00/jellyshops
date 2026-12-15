import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import axe from "axe-core";
import { ShopProvider } from "@/contexts/shop-context";
import type { Product } from "@/lib/domain";
import { GuidedProductBuilder } from "./guided-product-builder";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), forward: vi.fn() }), useParams: () => ({}), usePathname: () => "/admin/products/p1" }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-demo", currency: "GBP", country: "GB", name: "Demo", slug: "demo" };
  const session = { access_token: "jelly-demo-merchant" };
  return { authApiOrigin: () => "http://localhost:3001", useAuth: () => ({ activeStore, session }) };
});
vi.setConfig({ testTimeout: 20_000 });
afterEach(() => vi.unstubAllGlobals());

function mockApi() {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const address = String(url);
    if (address.includes("/taxonomy/categories")) return new Response(JSON.stringify({ categories: [], templates: [] }));
    if (address.includes("/catalog/collections")) return new Response(JSON.stringify({ nodes: [], nextCursor: null }));
    if (address.includes("/digital-products/")) return new Response(JSON.stringify({ fulfillmentType: "PHYSICAL", assets: [] }));
    if (address.includes("/custom-data/metafield-values")) return new Response(JSON.stringify({ values: [] }));
    if (address.includes("/custom-data/metafields")) return new Response(JSON.stringify([]));
    if (address.includes("/media")) return new Response(JSON.stringify({ nodes: [] }));
    const input = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ ...input, id: "p1", storeId: "store-demo", media: [], tags: [], variants: input.variants.map((variant: object) => ({ ...variant, id: "v1", quantity: 4, available: true })), available: true }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const productCalls = (mock: ReturnType<typeof mockApi>) => mock.mock.calls.filter(([url]) => String(url).includes("/catalog/products"));

const product: Product = { id: "p1", storeId: "store-demo", name: "Mug", slug: "mug", description: "A sturdy mug.", category: "Home", imageUrl: "https://x/m.jpg", media: [{ id: "m", url: "https://x/m.jpg" }], published: true, archived: false, featured: false, primaryCategoryId: "tees", variants: [{ id: "v1", name: "Standard", sku: "", priceMinor: 25000, stock: 4, options: {} }] };
const renderEdit = (initial: Product = product) => render(<ShopProvider><GuidedProductBuilder initial={initial} /></ShopProvider>);

describe("guided saved-product page", () => {
  it("opens on a summary, changes one part, and saves in place", async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();
    const { container } = renderEdit();

    expect(screen.getByRole("heading", { level: 1, name: "Mug" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Price" })).getByText("£250.00")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Stock" })).getByText("4 in stock")).toBeInTheDocument();
    expect(screen.getByText("A sturdy mug.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save changes/i })).not.toBeInTheDocument();
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Change price" }));
    expect(screen.getByRole("heading", { level: 1, name: "What does it cost?" })).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Price/));
    await user.type(screen.getByLabelText(/^Price/), "199");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(within(screen.getByRole("region", { name: "Price" })).getByText("£199.00")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(productCalls(fetchMock)).toHaveLength(1));
    const [call] = productCalls(fetchMock);
    expect(String(call[0])).toContain("/catalog/products/p1");
    expect(call[1]?.method).toBe("PATCH");
    expect(JSON.parse(String(call[1]?.body)).variants[0]).toMatchObject({ id: "v1", priceMinor: 19900, quantity: 4 });
    expect(await screen.findByText(/Saved. Your changes are in your store/)).toBeInTheDocument();
  });

  it("will not leave a step with a problem and shows sizes and colours in plain words", async () => {
    mockApi();
    const user = userEvent.setup();
    renderEdit({ ...product, options: [{ id: "o1", name: "Size", type: "variant", display: "buttons", required: true, position: 0, values: [{ id: "a", label: "S", priceAdjustmentMinor: 0, position: 0 }, { id: "b", label: "M", priceAdjustmentMinor: 0, position: 1 }] }], variants: [{ id: "v1", name: "S", sku: "", priceMinor: 1000, stock: 2, options: { o1: "a" } }, { id: "v2", name: "M", sku: "", priceMinor: 1000, stock: 3, options: { o1: "b" } }] });
    expect(within(screen.getByRole("region", { name: "Sizes and colours" })).getByText("2 sizes = 2 versions")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Stock" })).getByText("5 in stock")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Change price" }));
    await user.clear(screen.getByLabelText(/^Price/));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("heading", { level: 1, name: "What does it cost?" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/price/i);
  });

  it("offers Publish for a draft", async () => {
    mockApi();
    renderEdit({ ...product, published: false });
    expect(screen.getByRole("button", { name: /Publish product/ })).toBeInTheDocument();
    expect(screen.getByText("Draft saved. Not in your store yet.")).toBeInTheDocument();
  });
});
