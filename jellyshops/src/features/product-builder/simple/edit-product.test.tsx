import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopProvider } from "@/contexts/shop-context";
import type { Product } from "@/lib/domain";
import { EditProduct } from "./add-product";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), forward: vi.fn() }), useParams: () => ({}), usePathname: () => "/admin/products/p1", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-demo", currency: "GBP", country: "GB", name: "Demo", slug: "demo" };
  const session = { access_token: "jelly-demo-merchant" };
  return { authApiOrigin: () => "http://localhost:3001", useAuth: () => ({ activeStore, session }) };
});
vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => { localStorage.clear(); push.mockClear(); });
afterEach(() => vi.unstubAllGlobals());

function mockApi() {
  const saves: Array<{ url: string; method: string; body: Record<string, unknown> & { variants?: Array<Record<string, unknown>> } }> = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const address = String(url), json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
    if (address.includes("/taxonomy/categories")) return json({ categories: [], templates: [] });
    if (address.includes("/catalog/collections")) return json({ nodes: [{ id: "c1", title: "Kitchen" }], nextCursor: null });
    if (address.includes("/custom-data/metafields")) return json([]);
    if (address.includes("/catalog/products") && init?.method && init.method !== "GET") {
      const body = JSON.parse(String(init.body));
      saves.push({ url: address, method: init.method, body });
      return json({ ...body, title: body.title ?? "Mug", id: init.method === "POST" ? "p2" : "p1", storeId: "store-demo", media: [], tags: [], available: true, variants: (body.variants ?? []).map((variant: object, index: number) => ({ id: `new-${index}`, ...variant, available: true })) });
    }
    return json({ nodes: [], values: [], assets: [], nextCursor: null });
  }));
  return saves;
}

const mug: Product = { id: "p1", storeId: "store-demo", name: "Mug", slug: "mug", description: "A sturdy mug.", category: "Home", imageUrl: "https://x/m.jpg", media: [{ id: "m", url: "https://x/m.jpg" }], published: true, archived: false, featured: false, variants: [{ id: "v1", name: "Standard", sku: "MUG", priceMinor: 25000, stock: 4, options: {}, barcode: "123", costMinor: 9000, trackInventory: true }] };
const sizes: Product = { ...mug,
  options: [{ id: "o1", name: "Size", type: "variant", display: "buttons", required: true, position: 0, values: [{ id: "a", label: "Single", priceAdjustmentMinor: 0, position: 0 }, { id: "b", label: "King", priceAdjustmentMinor: 0, position: 1 }] }, { id: "o2", name: "Extras", type: "addon", display: "buttons", required: false, position: 1, values: [{ id: "x", label: "Assembly", priceAdjustmentMinor: 3900, position: 0 }] }],
  variants: [{ id: "v1", name: "Single", sku: "S-1", priceMinor: 1000, stock: 2, options: { o1: "a" }, trackInventory: true, weightGrams: 500 }, { id: "v2", name: "King", sku: "K-1", priceMinor: 1500, stock: 3, options: { o1: "b" }, trackInventory: true, weightGrams: 900 }] };
const open = (product: Product) => render(<ShopProvider><EditProduct product={product} /></ShopProvider>);
const saveButton = () => screen.getByRole("button", { name: "Save changes" });

describe("a saved product on the simple page", () => {
  it("shows what it has, saves one change, and sends the rest back untouched", async () => {
    const saves = mockApi(), user = userEvent.setup();
    const { container } = open(mug);
    expect(screen.getByRole("heading", { level: 1, name: "Mug" })).toBeInTheDocument();
    expect(screen.getByLabelText("Describe it")).toHaveValue("A sturdy mug.");
    expect(screen.getByLabelText("What it cost you")).toHaveValue("90.00");
    expect(screen.getByLabelText("How many do you have?")).toHaveValue("4");
    expect(screen.getByLabelText("Stock code (SKU)")).toHaveValue("MUG");
    expect(saveButton()).toBeDisabled();
    const found = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(found.violations.map((violation) => violation.id)).toEqual([]);

    await user.clear(screen.getByLabelText("What shoppers pay"));
    await user.type(screen.getByLabelText("What shoppers pay"), "199");
    await user.click(saveButton());
    expect(await screen.findByText("Saved. Shoppers can see it.")).toBeInTheDocument();
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({ method: "PATCH", body: { title: "Mug", handle: "mug", status: "ACTIVE" } });
    expect(saves[0].url).toContain("/catalog/products/p1");
    expect(saves[0].body.variants![0]).toMatchObject({ id: "v1", priceMinor: 19900, quantity: 4, barcode: "123", costMinor: 9000, sku: "MUG" });
    expect(screen.queryByText(/is in your shop/)).not.toBeInTheDocument();
  });

  it("does not save a live product by itself, and can undo", async () => {
    const saves = mockApi(), user = userEvent.setup();
    open(mug);
    await user.type(screen.getByLabelText("Name"), " two");
    await new Promise((resolve) => setTimeout(resolve, 2400));
    expect(saves).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Undo changes" }));
    await user.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue("Mug"));
    expect(saveButton()).toBeDisabled();
  });

  it("keeps each version's own price and weight, and changes one of them", async () => {
    const saves = mockApi(), user = userEvent.setup();
    open(sizes);
    expect(screen.getByText(/Some sizes or colours have their own price/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Small" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Assembly \+£39/ })).toBeInTheDocument();
    await user.clear(screen.getByLabelText("What shoppers pay"));
    await user.type(screen.getByLabelText("What shoppers pay"), "15.50");
    await user.clear(screen.getByLabelText("Stock for King"));
    await user.type(screen.getByLabelText("Stock for King"), "7");
    await user.click(screen.getByRole("button", { name: "More for King" }));
    await user.click(screen.getByLabelText("Sell this version"));
    await user.click(saveButton());
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].body.variants).toMatchObject([{ id: "v1", priceMinor: 1550, quantity: 2, weightGrams: 500, sku: "S-1", sellable: true }, { id: "v2", priceMinor: 1500, quantity: 7, weightGrams: 900, sku: "K-1", sellable: false }]);
    expect(saves[0].body.options).toMatchObject([{ id: "o1" }, { id: "o2", type: "addon", values: [{ priceAdjustmentMinor: 3900 }] }]);
  });

  it("changes several versions at once", async () => {
    const saves = mockApi(), user = userEvent.setup();
    open(sizes);
    await user.click(screen.getByRole("button", { name: "Change several at once" }));
    await user.type(screen.getByLabelText("New price (£)"), "20{Enter}");
    expect(await screen.findByText("Price changed for all versions.")).toBeInTheDocument();
    expect(screen.getByLabelText("What shoppers pay")).toHaveValue("20.00");
    await user.click(saveButton());
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].body.variants!.map((variant) => variant.priceMinor)).toEqual([2000, 2000]);
  });

  it("asks before dropping the sizes and colours", async () => {
    mockApi();
    const user = userEvent.setup();
    open(sizes);
    await user.click(screen.getByRole("button", { name: /No, just one/ }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Price for King")).toHaveValue("15.00");
  });

  it("keeps a formatted description formatted", async () => {
    const saves = mockApi(), user = userEvent.setup();
    const descriptionDoc = { type: "doc" as const, content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text: "Strong", marks: [{ type: "bold" as const }] }] }] };
    open({ ...mug, description: "Strong", descriptionDoc });
    expect(await screen.findByRole("button", { name: "Bold" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Name"), "s");
    await user.click(saveButton());
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(JSON.stringify(saves[0].body.descriptionDoc)).toContain("\"bold\"");
  });

  it("opens a rarer setting in a panel, goes back to its row, and saves it", async () => {
    const saves = mockApi(), user = userEvent.setup();
    open(mug);
    const row = screen.getByRole("button", { name: /Barcode and low stock/ });
    expect(row).toHaveTextContent("123");
    await user.click(row);
    const panel = await screen.findByRole("dialog", { name: "Barcode and low stock" });
    await waitFor(() => expect(within(panel).getByLabelText("Barcode")).toHaveFocus());
    const found = await axe.run(panel, { rules: { "color-contrast": { enabled: false } } });
    expect(found.violations.map((violation) => violation.id)).toEqual([]);
    await user.type(within(panel).getByLabelText("Warn me when stock drops to"), "many");
    await user.click(within(panel).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Barcode and low stock/ })).toHaveFocus());
    await user.click(saveButton());
    const again = await screen.findByRole("dialog", { name: "Barcode and low stock" });
    await waitFor(() => expect(within(again).getByLabelText("Warn me when stock drops to")).toHaveFocus());
    expect(saves).toHaveLength(0);
    await user.clear(within(again).getByLabelText("Warn me when stock drops to"));
    await user.type(within(again).getByLabelText("Warn me when stock drops to"), "2");
    await user.click(within(again).getByRole("button", { name: "Done" }));
    await user.click(saveButton());
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].body.variants![0]).toMatchObject({ lowStockThreshold: 2, barcode: "123" });
  });

  it.each(["Category", "Type, brand and tags", "Product details", "Name or message", "Price by weight or size", "Parcel and customs", "Order limits", "Google and web address", "Extra fields"])("opens %s", async (title) => {
    mockApi();
    const user = userEvent.setup();
    open(mug);
    await user.click(screen.getByRole("button", { name: new RegExp(`^${title}`) }));
    const panel = await screen.findByRole("dialog", { name: title });
    await user.click(within(panel).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("puts a draft on sale, and brings an archived one back", async () => {
    const saves = mockApi(), user = userEvent.setup();
    const { unmount } = open({ ...mug, published: false });
    expect(screen.getByText("Draft saved. Only you can see it.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add to shop" }));
    expect(await screen.findByRole("heading", { name: "Mug is in your shop" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add another product" }));
    expect(push).toHaveBeenCalledWith("/admin/products/new");
    unmount();
    open({ ...mug, published: false, archived: true });
    await user.click(screen.getByRole("button", { name: "Bring it back as a draft" }));
    expect(await screen.findByRole("button", { name: "Add to shop" })).toBeInTheDocument();
    expect(saves.map((save) => save.body.status)).toEqual(["ACTIVE", "DRAFT"]);
  });

  it("makes a copy", async () => {
    const saves = mockApi(), user = userEvent.setup();
    open(mug);
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(screen.getByRole("button", { name: "Make a copy" }));
    expect(await screen.findByRole("link", { name: "Open Mug (copy)" })).toHaveAttribute("href", expect.stringContaining("/admin/products/p2"));
    expect(saves[0]).toMatchObject({ method: "POST", body: { status: "DRAFT" } });
  });
});
