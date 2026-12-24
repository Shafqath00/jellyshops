import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopProvider } from "@/contexts/shop-context";
import { AddProduct } from "./add-product";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), forward: vi.fn() }), useParams: () => ({}), usePathname: () => "/admin/products/new" }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-demo", currency: "GBP", country: "GB", name: "Demo", slug: "demo" };
  const session = { access_token: "jelly-demo-merchant" };
  return { authApiOrigin: () => "http://localhost:3001", useAuth: () => ({ activeStore, session }) };
});
vi.setConfig({ testTimeout: 30_000 });

let hold: Promise<void> | null = null;
let failSave = false;
let assets: Array<{ id: string; filename: string; sizeBytes: number }> = [];
function mockApi() {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const address = String(url), json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (address.includes("/taxonomy/categories")) return json({ categories: [], templates: [] });
    if (address.includes("/catalog/collections")) return json({ nodes: [{ id: "c1", title: "Kitchen" }], nextCursor: null });
    if (address.includes("/digital-products/")) { if (init?.method === "POST") assets = [{ id: "a1", filename: "guide.pdf", sizeBytes: 2048 }]; return json({ fulfillmentType: "DIGITAL", assets }); }
    if (address.includes("/launch/checks")) return json({ state: "setting-up", launchedAt: null, checks: [], ready: false });
    if (address.includes("/custom-data/metafield-values")) return json({ values: [] });
    if (address.includes("/custom-data/metafields")) return json([]);
    if (address.includes("/catalog/products") && (!init?.method || init.method === "GET")) return json({ nodes: [], nextCursor: null });
    if (hold) await hold;
    if (failSave) return json({ error: { message: "Your plan allows 50 products." } }, 409);
    const input = JSON.parse(String(init?.body));
    // The server hands versions back in its own order, with its own ids.
    const variants = input.variants.map((variant: { options: object }, index: number) => ({ ...variant, id: `saved-${index}`, available: true })).reverse();
    return json({ ...input, id: "new-product", storeId: "store-demo", media: [], tags: [], available: true, variants });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const saves = (mock: ReturnType<typeof mockApi>) => mock.mock.calls.filter(([url, init]) => String(url).includes("/catalog/products") && init?.method && init.method !== "GET").map(([, init]) => ({ method: init!.method, body: JSON.parse(String(init!.body)) }));
const show = () => render(<ShopProvider><AddProduct /></ShopProvider>);
const addButton = () => screen.getByRole("button", { name: "Add to shop" });

beforeEach(() => { window.localStorage.clear(); hold = null; failSave = false; assets = []; push.mockClear(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("Add a product", () => {
  it("needs only a name and a price, and says so in plain words", async () => {
    const api = mockApi(), user = userEvent.setup();
    show();
    expect(screen.getByRole("heading", { level: 1, name: "Add a product" })).toBeVisible();
    await user.click(addButton());
    expect(await screen.findByText("Give it a name so shoppers can find it.")).toBeVisible();
    expect(screen.getByText("Add a price, like 12.00.")).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    expect(saves(api)).toHaveLength(0);

    await user.type(screen.getByLabelText("Name"), "Enamel mug");
    await user.type(screen.getByLabelText("What shoppers pay"), "£12.00");
    await user.click(addButton());
    expect(await screen.findByRole("heading", { name: "Enamel mug is in your shop" })).toHaveFocus();
    expect(saves(api).at(-1)?.body).toMatchObject({ title: "Enamel mug", status: "ACTIVE", variants: [{ priceMinor: 1200, quantity: 1, trackInventory: true }] });
    expect(await screen.findByText("Shoppers see it as soon as your shop is open.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Add another product" }));
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByLabelText("How many do you have?")).toHaveValue("1");
  });

  it("shows what shoppers will see, the profit, and a tip for the field in use", async () => {
    mockApi(); const user = userEvent.setup();
    show();
    const side = screen.getByRole("complementary", { name: "Preview and help" });
    expect(within(side).getByText("You only need two things")).toBeVisible();
    await user.type(screen.getByLabelText("Name"), "Enamel mug");
    expect(within(side).getByText("Say what it is")).toBeVisible();
    await user.type(screen.getByLabelText("What shoppers pay"), "12");
    await user.click(screen.getByRole("button", { name: "Price before a sale" }));
    await waitFor(() => expect(screen.getByLabelText("Price before")).toHaveFocus());
    await user.type(screen.getByLabelText("Price before"), "15");
    await user.click(screen.getByRole("button", { name: "What it cost you" }));
    await user.type(await screen.findByLabelText("What it cost you"), "4.50");
    expect(within(side).getByText("Enamel mug")).toBeVisible();
    expect(side).toHaveTextContent("£12.00£15.00");
    expect(screen.getByText("£7.50")).toBeVisible();
  });

  it("makes a version for every size and colour and saves the shared price and each stock", async () => {
    const api = mockApi(), user = userEvent.setup();
    show();
    await user.type(screen.getByLabelText("Name"), "Enamel mug");
    await user.type(screen.getByLabelText("What shoppers pay"), "12");
    await user.click(screen.getByRole("button", { name: /Yes, it does/ }));
    await user.click(await screen.findByRole("button", { name: "Colours too" }));
    await user.click(await screen.findByRole("button", { name: "White" }));
    expect(await screen.findByRole("columnheader", { name: "4 versions" })).toBeVisible();
    const stock = screen.getByLabelText("Stock for Large, White");
    await user.clear(stock); await user.type(stock, "7");
    const price = screen.getByLabelText("What shoppers pay");
    await user.clear(price); await user.type(price, "14");
    await user.click(addButton());
    await screen.findByRole("heading", { name: "Enamel mug is in your shop" });
    const { variants } = saves(api).at(-1)!.body;
    expect(variants.map((variant: { title: string; priceMinor: number; quantity: number }) => [variant.title, variant.priceMinor, variant.quantity])).toEqual([["Small / Blue", 1400, 1], ["Small / White", 1400, 1], ["Large / Blue", 1400, 1], ["Large / White", 1400, 7]]);
  });

  it("keeps what is typed while a draft is being saved, and the rows in order", async () => {
    const api = mockApi(), user = userEvent.setup();
    show();
    await user.type(screen.getByLabelText("Name"), "Enamel mug");
    await user.type(screen.getByLabelText("What shoppers pay"), "12");
    await user.click(screen.getByRole("button", { name: /Yes, it does/ }));
    let release = () => {};
    hold = new Promise((resolve) => { release = resolve; });
    await waitFor(() => expect(saves(api)).toHaveLength(1), { timeout: 6000 });
    expect(saves(api)[0].body.status).toBe("DRAFT");
    const stock = await screen.findByLabelText("Stock for Large");
    await user.clear(stock); await user.type(stock, "24");
    await act(async () => { release(); hold = null; });
    await waitFor(() => expect(saves(api)).toHaveLength(2), { timeout: 6000 });
    expect(screen.getByLabelText("Stock for Large")).toHaveValue("24");
    expect(saves(api)[1]).toMatchObject({ method: "PATCH", body: { variants: [{ id: "saved-0", title: "Small", quantity: 1 }, { id: "saved-1", title: "Large", quantity: 24 }] } });
    expect(await screen.findByText("Draft saved. Only you can see it.")).toBeVisible();
    expect(screen.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Small", "Large"]);
  });

  it("goes ahead by itself when Add to shop is pressed during a save", async () => {
    const api = mockApi(), user = userEvent.setup();
    show();
    await user.type(screen.getByLabelText("Name"), "Enamel mug");
    await user.type(screen.getByLabelText("What shoppers pay"), "12");
    let release = () => {};
    hold = new Promise((resolve) => { release = resolve; });
    await waitFor(() => expect(saves(api)).toHaveLength(1), { timeout: 6000 });
    await user.click(addButton());
    expect(screen.getByRole("button", { name: "Just a moment…" })).toBeDisabled();
    await act(async () => { release(); hold = null; });
    expect(await screen.findByRole("heading", { name: "Enamel mug is in your shop" })).toBeVisible();
    expect(saves(api).map((save) => save.body.status)).toEqual(["DRAFT", "ACTIVE"]);
  });

  it("will not sell a download that has no file, and sends the file to the saved draft", async () => {
    const api = mockApi(), user = userEvent.setup();
    show();
    await user.type(screen.getByLabelText("Name"), "Knitting guide");
    await user.type(screen.getByLabelText("What shoppers pay"), "5");
    await user.click(screen.getByRole("button", { name: /They download it/ }));
    expect(screen.queryByLabelText("How many do you have?")).toBeNull();
    await user.click(addButton());
    expect(saves(api).some((save) => save.body.status === "ACTIVE")).toBe(false);
    const file = await screen.findByLabelText(/Choose the file/, {}, { timeout: 6000 });
    expect(await screen.findByText("Add the file shoppers will get.")).toBeVisible();
    await user.upload(file, new File(["x"], "guide.pdf", { type: "application/pdf" }));
    expect(await screen.findByText("guide.pdf")).toBeVisible();
    await user.click(addButton());
    await screen.findByRole("heading", { name: "Knitting guide is in your shop" });
    expect(saves(api).at(-1)?.body).toMatchObject({ fulfillmentType: "DIGITAL", status: "ACTIVE", variants: [{ trackInventory: false }] });
  });

  it("turns each extra into its field and saves it", async () => {
    const api = mockApi(), user = userEvent.setup();
    show();
    await user.type(screen.getByLabelText("Name"), "Enamel mug");
    await user.type(screen.getByLabelText("What shoppers pay"), "12");
    for (const label of ["Collection", "Weight", "Stock code (SKU)", "Materials and care", "Name or message", "How it looks on Google"]) await user.click(screen.getByRole("button", { name: label }));
    await user.click(await screen.findByRole("button", { name: "Kitchen" }));
    await user.type(screen.getByLabelText("Weight"), "0.35");
    await user.type(screen.getByLabelText("Stock code (SKU)"), "MUG-01");
    await user.type(screen.getByLabelText("Made from"), "Enamelled steel");
    await user.type(screen.getByLabelText("What should shoppers type?"), "Name to print");
    await user.type(screen.getByLabelText("Title on Google"), "Blue enamel mug");
    await user.click(screen.getByRole("button", { name: "material" }));
    await user.click(addButton());
    await screen.findByRole("heading", { name: "Enamel mug is in your shop" });
    expect(saves(api).at(-1)?.body).toMatchObject({
      collectionIds: ["c1"], specifications: { Material: "Enamelled steel" }, seoTitle: "Blue enamel mug", description: "Made from:",
      personalisation: [{ label: "Name to print", required: false, maxLength: 30 }], variants: [{ sku: "MUG-01", weightGrams: 350 }],
    });
  });

  it("says why it was not saved and stays on the page", async () => {
    mockApi(); failSave = true; const user = userEvent.setup();
    show();
    await user.type(screen.getByLabelText("Name"), "Enamel mug");
    await user.type(screen.getByLabelText("What shoppers pay"), "12");
    await user.click(addButton());
    expect(await screen.findByText(/Your plan allows 50 products/)).toBeVisible();
    expect(screen.getByLabelText("Name")).toHaveValue("Enamel mug");
  });

  it("offers an unfinished product back", async () => {
    mockApi(); const user = userEvent.setup();
    const first = show();
    await user.type(screen.getByLabelText("Name"), "Half a mug");
    await waitFor(() => expect(window.localStorage.getItem("jelly-product-draft:store-demo")).toContain("Half a mug"));
    first.unmount();
    show();
    await user.click(screen.getByRole("button", { name: "Carry on" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Half a mug");
  });

  it("folds the optional parts into rows on a phone, and opens them for a problem", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("767"), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }));
    mockApi(); const user = userEvent.setup();
    show();
    const row = screen.getByRole("button", { name: /Does it come in sizes or colours\?.*Just one, 1 in stock/ });
    expect(row).toHaveAttribute("aria-expanded", "false");
    await user.click(addButton());
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    expect(row).toHaveAttribute("aria-expanded", "false"); // the problem is elsewhere, so this stays folded
    await user.click(row);
    const stock = screen.getByLabelText("How many do you have?");
    await user.clear(stock); await user.type(stock, "2.5");
    await user.type(screen.getByLabelText("Name"), "Enamel mug");
    await user.type(screen.getByLabelText("What shoppers pay"), "12");
    await user.click(row);
    expect(stock).not.toBeVisible();
    await user.click(addButton());
    await waitFor(() => expect(stock).toHaveFocus());
    expect(stock).toBeVisible();
  });

  it("has no accessibility problems, empty, filled in or finished", async () => {
    mockApi(); const user = userEvent.setup();
    const { container } = show();
    const scan = async () => (await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations.map((item) => `${item.id}: ${item.nodes[0].html.slice(0, 120)}`);
    expect(await scan()).toEqual([]);
    await user.click(addButton());
    await user.type(screen.getByLabelText("Name"), "Enamel mug");
    await user.type(screen.getByLabelText("What shoppers pay"), "12");
    await user.click(screen.getByRole("button", { name: /Yes, it does/ }));
    await user.click(await screen.findByRole("button", { name: "Something else" }));
    for (const label of ["Collection", "Materials and care", "How it looks on Google"]) await user.click(screen.getByRole("button", { name: label }));
    await screen.findByRole("button", { name: "Kitchen" });
    expect(await scan()).toEqual([]);
  });
});
