import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axe from "axe-core";
import { ShopProvider } from "@/contexts/shop-context";
import { GuidedProductBuilder } from "./guided-product-builder";
import { blockingFields, canVisit, stepLabel, stepProblem } from "./steps";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), forward: vi.fn() }), useParams: () => ({}), usePathname: () => "/admin/products/new" }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-demo", currency: "GBP", country: "GB", name: "Demo", slug: "demo" };
  const session = { access_token: "jelly-demo-merchant" };
  return { authApiOrigin: () => "http://localhost:3001", useAuth: () => ({ activeStore, session }) };
});
vi.setConfig({ testTimeout: 20_000 });

function mockApi() {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const address = String(url);
    if (address.includes("/taxonomy/categories")) return new Response(JSON.stringify({ categories: [], templates: [] }));
    if (address.includes("/catalog/collections")) return new Response(JSON.stringify({ nodes: [], nextCursor: null }));
    if (address.includes("/digital-products/")) return new Response(JSON.stringify({ fulfillmentType: "DIGITAL", assets: [] }));
    if (address.includes("/custom-data/metafield-values")) return new Response(JSON.stringify({ values: [] }));
    if (address.includes("/custom-data/metafields")) return new Response(JSON.stringify([]));
    if (address.includes("/media")) return new Response(JSON.stringify({ nodes: [] }));
    const input = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ ...input, id: "new-product", storeId: "store-demo", media: [], tags: [], variants: input.variants.map((variant: object) => ({ ...variant, id: "v1", quantity: 6, available: true })), available: true }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const productCalls = (mock: ReturnType<typeof mockApi>) => mock.mock.calls.filter(([url]) => String(url).includes("/catalog/products"));
const renderFlow = () => render(<ShopProvider><GuidedProductBuilder /></ShopProvider>);
const next = () => screen.getByRole("button", { name: /^(continue|review)$/i });

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("guided steps", () => {
  it("lets Continue stop only on a step's own up-front fields", () => {
    expect(blockingFields("basics", false)).toEqual(["title"]);
    expect(blockingFields("price", false)).toEqual(["price", "compareAtPrice"]);
    expect(blockingFields("stock", true)).toEqual([]);
    expect(stepProblem("price", { price: "Enter a price.", cost: "bad" }, false)).toBe("price");
    expect(stepProblem("price", { cost: "bad" }, false)).toBeNull();
  });
  it("names the sixth step after the kind of product and only opens steps already reached", () => {
    expect(stepLabel("stock", true)).toBe("Stock and delivery");
    expect(stepLabel("stock", false)).toBe("Download file");
    expect(canVisit(2, 3)).toBe(true);
    expect(canVisit(4, 3)).toBe(false);
  });
});

describe("GuidedProductBuilder", () => {
  it("asks one question at a time and refuses to go on without a name", async () => {
    mockApi();
    const user = userEvent.setup();
    renderFlow();
    expect(screen.getByRole("heading", { name: "What are you selling?" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Step 1: Basics, current" })).toHaveAttribute("aria-current", "step");
    await user.click(next());
    expect(await screen.findByText("Give your product a name.")).toBeVisible();
    expect(screen.getByLabelText("Product name")).toHaveFocus();
    expect(screen.getByRole("heading", { name: "What are you selling?" })).toBeVisible();
    await user.type(screen.getByLabelText("Product name"), "Linen shirt");
    expect(screen.queryByText("Give your product a name.")).toBeNull();
    expect(within(screen.getByRole("complementary", { name: "Live preview" })).getByText("Linen shirt")).toBeVisible();
    await user.click(next());
    expect(await screen.findByRole("heading", { name: "Add a few photos" })).toBeVisible();
  });

  it("walks to the review and publishes the product", async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();
    renderFlow();
    await user.type(screen.getByLabelText("Product name"), "Linen shirt");
    await user.click(next());
    await user.click(screen.getByRole("button", { name: "Skip" }));
    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(await screen.findByRole("heading", { name: "What does it cost?" })).toBeVisible();
    await user.click(next());
    expect(await screen.findByText("Enter a price.")).toBeVisible();
    await user.type(screen.getByLabelText(/^Price/), "45");
    await user.click(screen.getByRole("switch", { name: /on sale/i }));
    await user.type(screen.getByLabelText("Original price"), "60");
    expect(within(screen.getByRole("complementary", { name: "Live preview" })).getByText("Sale")).toBeVisible();
    await user.click(next());
    expect(await screen.findByRole("heading", { name: "Does it come in sizes or colours?" })).toBeVisible();
    await user.click(next());
    await user.type(screen.getByLabelText("How many do you have?"), "12");
    await user.click(screen.getByRole("button", { name: "Review" }));
    expect(await screen.findByRole("heading", { name: "Looks good?" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByRole("heading", { name: "Your product is live" })).toBeVisible();
    const [call] = productCalls(fetchMock);
    expect(JSON.parse(String(call[1]?.body))).toMatchObject({ title: "Linen shirt", status: "ACTIVE", variants: [{ priceMinor: 4500, compareAtPriceMinor: 6000, quantity: 12 }] });
  });

  it("saves as a draft when chosen, and goes back to earlier steps from the step dots", async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();
    renderFlow();
    await user.type(screen.getByLabelText("Product name"), "Mug");
    await user.click(next());
    await user.click(screen.getByRole("button", { name: "Skip" }));
    await user.click(screen.getByRole("button", { name: "Skip" }));
    await user.type(screen.getByLabelText(/^Price/), "8");
    await user.click(next());
    await user.click(next());
    await user.click(screen.getByRole("button", { name: "Review" }));
    await user.click(screen.getByRole("button", { name: "Step 1: Basics, done" }));
    expect(await screen.findByRole("heading", { name: "What are you selling?" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Step 7: Review, visited" }));
    await user.click(screen.getByRole("radio", { name: "Keep as draft" }));
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByRole("heading", { name: "Saved as a draft" })).toBeVisible();
    expect(JSON.parse(String(productCalls(fetchMock)[0][1]?.body)).status).toBe("DRAFT");
  });

  it("keeps extras behind one panel per step and turns step 6 into the file step for downloads", async () => {
    mockApi();
    const user = userEvent.setup();
    renderFlow();
    await user.type(screen.getByLabelText("Product name"), "Pattern");
    await user.click(screen.getByRole("radio", { name: /A download/ }));
    await user.click(next());
    await user.click(screen.getByRole("button", { name: "Skip" }));
    await user.click(screen.getByRole("button", { name: "Skip" }));
    await user.click(screen.getByRole("button", { name: /add cost/i }));
    const panel = await screen.findByRole("dialog");
    await user.type(within(panel).getByLabelText(/What it costs you/), "2");
    await user.click(within(panel).getByRole("button", { name: "Done" }));
    await user.type(screen.getByLabelText(/^Price/), "12");
    expect(screen.getByText(/You make/)).toBeVisible();
    await user.click(next());
    await user.click(next());
    expect(await screen.findByRole("heading", { name: "The file shoppers get" })).toBeVisible();
    expect(screen.getByRole("button", { name: /Step 6: Download file, current/ })).toBeVisible();
  });

  it("offers an unfinished product back after the page is closed", async () => {
    mockApi();
    const user = userEvent.setup();
    const first = renderFlow();
    await user.type(screen.getByLabelText("Product name"), "Candle");
    await waitFor(() => expect(window.localStorage.getItem("jelly-product-draft:store-demo")).toContain("Candle"));
    first.unmount();
    renderFlow();
    await user.click(await screen.findByRole("button", { name: "Carry on" }));
    expect(screen.getByLabelText("Product name")).toHaveValue("Candle");
  });

  it("has no accessibility problems on the first step", async () => {
    mockApi();
    const { container } = renderFlow();
    await screen.findByRole("heading", { name: "What are you selling?" });
    const results = await axe.run(container, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "best-practice"] }, rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(results.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);
  });
});
