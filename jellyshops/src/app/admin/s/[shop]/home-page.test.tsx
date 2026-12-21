import { render, screen, waitFor } from "@testing-library/react";
import { expectNoRawCodes } from "@/test/raw-codes";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "./page";
import { changeText } from "@/features/admin/home/change-text";
import { niceMax } from "@/features/admin/home/sales-chart";

vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-a", name: "Jelly Beds", slug: "jelly-beds", currency: "GBP" };
  const session = { access_token: "token" };
  return { useAuth: () => ({ activeStore, session }), authApiOrigin: () => "http://api.local" };
});
afterEach(() => { vi.unstubAllGlobals(); });

const summary = {
  timezone: "Europe/London",
  setup: { details: true, products: true, publication: false, shipping: true, payments: true, business: true, policies: true },
  revenueMinor: 204800, orderCount: 5, publishedProductCount: 3,
  actionableOrders: [{ id: "o1", number: "JS-000004", status: "PROCESSING", customerSnapshot: { name: "Rahul Kumar" }, totalMinor: 162400, currency: "GBP", createdAt: "2026-10-26T20:42:00.000Z" }],
  lowStock: [{ productId: "p1", variantId: "v1", title: "Utah Ottoman Divan Bed", variantTitle: "Double / Without storage", sku: null, available: 0, quantity: 2 }],
};
const launchCheck = (id: string, done: boolean) => ({ id, done, label: `${id} label`, why: `${id} why`, href: `/admin/${id}`, action: `Fix ${id}`, blocking: id === "samples" });
const launchStatus = (state: "live" | "setting-up", checks = ["samples", "plan", "payments", "products", "policies", "business", "shipping"].map((id) => launchCheck(id, true))) => ({ state, launchedAt: null, ready: false, checks });
const reply = (url: string, launch = launchStatus("live")) => url.includes("/launch/checks") ? launch : url.includes("/sales") ? sales(Number(new URL(url).searchParams.get("days"))) : summary;
const sales = (days: number) => ({
  days, timezone: "Europe/London",
  current: { revenueMinor: 204800, paidOrders: 2, averageOrderMinor: 102400 },
  previous: { revenueMinor: 102400, paidOrders: 2, averageOrderMinor: 51200 },
  daily: Array.from({ length: days }, (_, index) => ({ date: `2026-11-${String(index + 1).padStart(2, "0")}`, revenueMinor: index === days - 1 ? 204800 : 0, paidOrders: index === days - 1 ? 2 : 0 })),
});

// The page test renders the whole dashboard and runs axe; it needs longer when the full suite runs in parallel.
vi.setConfig({ testTimeout: 20000 });

describe("Home", () => {
  it("shows what is left to set up, sales for the chosen period and what needs attention, in plain words", async () => {
    const user = userEvent.setup();
    const checks = ["samples", "plan", "payments", "products", "policies", "business"].map((id) => launchCheck(id, true)).concat(launchCheck("shipping", false));
    const fetchMock = vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(reply(url, launchStatus("live", checks))))));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<DashboardPage />);
    expect(await screen.findByRole("heading", { name: "Finish setting up" })).toBeVisible();
    expect(screen.getByText(/One thing left/)).toBeVisible();
    expectNoRawCodes();
    expect(screen.getByRole("heading", { name: "shipping label" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Fix shipping" })).toHaveAttribute("href", "/admin/shipping");
    expect(screen.getByRole("link", { name: /Orders to send/ })).toHaveTextContent("1");
    expect((await screen.findAllByText("£2,048.00"))[0]).toBeVisible();
    expect(screen.getAllByText("Up 100% on the 30 days before")).toHaveLength(2);
    expect(screen.getByText("Same as the 30 days before")).toBeVisible();
    expect(screen.getByText("Double / Without storage")).toBeVisible();
    expect(screen.getByText("Out of stock")).toBeVisible();
    expect(screen.getByText("Being prepared")).toBeVisible();
    expect(screen.queryByText("No SKU")).toBeNull();
    await user.selectOptions(screen.getByLabelText("Sales period"), "7");
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining("/admin-summary/sales?days=7"), expect.anything()));
    expect(await screen.findAllByText("Up 100% on the 7 days before", {}, { timeout: 3000 })).toHaveLength(2);
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});

describe("Home with no orders yet", () => {
  it("lets the merchant reach every remaining setup task", async () => {
    const checks = ["payments", "plan", "products", "policies", "business"].map(id => launchCheck(id, false));
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(reply(url, launchStatus("live", checks)))))));
    const user = userEvent.setup();
    render(<DashboardPage />);
    await user.click(await screen.findByRole("button", { name: "Show all 5 tasks" }));
    expect(screen.getByRole("link", { name: "Fix business" })).toHaveAttribute("href", "/admin/business");
    await user.click(screen.getByRole("button", { name: "Show fewer tasks" }));
    expect(screen.queryByRole("link", { name: "Fix business" })).toBeNull();
  });

  it("says where sales will show instead of zero figures and an empty chart", async () => {
    const quiet = { ...summary, revenueMinor: 0, orderCount: 0, actionableOrders: [], lowStock: [] };
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(url.includes("/launch/checks") ? launchStatus("live") : url.includes("/sales") ? sales(30) : quiet)))));
    render(<DashboardPage />);
    expect(await screen.findByRole("heading", { name: "Your sales will show here" })).toBeVisible();
    expect(screen.queryByLabelText("Sales period")).toBeNull();
    expect(screen.queryByText(/Down 100%/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Finish setting up" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Orders that need you" })).toBeNull();
  });
});

describe("Home before the shop is open", () => {
  it("shows one next step in order, hides the empty dashboard and lets a step be skipped", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn() });
    const fresh = { ...summary, orderCount: 0, actionableOrders: [], lowStock: [], setup: { details: true, products: false, publication: false, design: false, shipping: false, payments: false, business: false, policies: false } };
    const checks = [launchCheck("samples", true), launchCheck("plan", true), launchCheck("payments", false), launchCheck("products", false), launchCheck("policies", false), launchCheck("business", false), launchCheck("shipping", false)];
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(url.includes("/launch/checks") ? launchStatus("setting-up", checks) : url.includes("/sales") ? sales(30) : fresh)))));
    const user = userEvent.setup();
    const { container } = render(<DashboardPage />);
    expect(await screen.findByRole("heading", { name: "Choose your shop design" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Jump to Choose your shop design" }));
    expect(screen.getByRole("link", { name: "Customise design" })).toHaveFocus();
    expect(screen.getByRole("link", { name: /Customise design/ })).toHaveAttribute("href", "/admin/online-store");
    expect(screen.getByRole("progressbar", { name: "Setup progress" })).toHaveAttribute("aria-valuenow", "1");
    expect(screen.queryByText("Total sales")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Set up your store" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(await screen.findByRole("heading", { name: "Add your first product" })).toBeVisible();
    expect(screen.getByRole("link", { name: /Add a product/ })).toHaveAttribute("href", "/admin/products/new");
    expect(screen.getByRole("button", { name: "Jump to Add your first product" })).toBeVisible();
    expect(window.localStorage.setItem).toHaveBeenCalledWith("jelly-setup-skipped:store-a", "design");
    expect(screen.getByRole("link", { name: "Connect payments" })).toHaveAttribute("href", "/admin/payments");
    expect(screen.getByRole("button", { name: "Take a quick tour" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Go live" }));
    expect(await screen.findByRole("dialog")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Not yet" }));
    expect(await screen.findByRole("heading", { name: "Go live", level: 3 })).toBeVisible();
    expectNoRawCodes();
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});

describe("niceMax", () => {
  it("rounds the chart scale up to a value that halves cleanly", () => {
    expect(niceMax(204800)).toBe(400000);
    expect(niceMax(150)).toBe(200);
    expect(niceMax(4100)).toBe(5000);
    expect(niceMax(0)).toBe(0);
  });
});

describe("changeText", () => {
  it("compares with the period before in words", () => {
    expect(changeText(150, 100, "the 7 days before")).toBe("Up 50% on the 7 days before");
    expect(changeText(50, 100, "the 7 days before")).toBe("Down 50% on the 7 days before");
    expect(changeText(0, 0, "the 7 days before")).toBe("Same as the 7 days before");
    expect(changeText(10, 0, "the 7 days before")).toBe("New this period (nothing in the 7 days before)");
  });
});
