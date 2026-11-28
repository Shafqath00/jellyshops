import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Tooltip from "@radix-ui/react-tooltip";
import axe from "axe-core";
import { vi, it, expect, describe } from "vitest";
import { StoreSwitcher } from "./store-switcher";
import { storeStatus } from "@/features/admin/store-status";
import { PricingNote } from "@/features/admin/new-store/new-store-form";
import type { MerchantStore } from "@/features/auth/providers/auth-provider";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push: vi.fn() }), useParams: () => ({}) }));

const NOW = Date.parse("2026-11-28T12:00:00Z");
const store = (id: string, name: string, billing?: MerchantStore["billing"]): MerchantStore => ({ id, name, slug: id, currency: "GBP", country: "GB", role: "OWNER", billing });
const express = store("express-bed", "Express Bed", { status: "trialing", trialEndsAt: new Date(NOW + 9 * 864e5).toISOString(), graceEndsAt: null });
const harbour = store("harbour", "Harbour Goods", { status: "past_due", trialEndsAt: null, graceEndsAt: null });
const tide = store("tide", "Tide & Clay", { status: "active", trialEndsAt: null, graceEndsAt: null });

function renderSwitcher(props: Partial<React.ComponentProps<typeof StoreSwitcher>> = {}) {
  const onSwitch = vi.fn();
  const view = render(<Tooltip.Provider delayDuration={0}><StoreSwitcher store={express} stores={[express, harbour, tide]} onSwitch={onSwitch} {...props} /></Tooltip.Provider>);
  return { ...view, onSwitch };
}

describe("storeStatus", () => {
  it("says how long a trial has left and flags stores that need attention", () => {
    expect(storeStatus(express.billing, NOW)).toEqual({ label: "Trial · 9 days left", tone: "info", prominent: true });
    expect(storeStatus({ status: "trialing", trialEndsAt: new Date(NOW + 864e5).toISOString(), graceEndsAt: null }, NOW)?.label).toBe("Trial · 1 day left");
    expect(storeStatus({ status: "trialing", trialEndsAt: new Date(NOW - 1000).toISOString(), graceEndsAt: null }, NOW)?.label).toBe("Trial ends today");
    expect(storeStatus(harbour.billing, NOW)).toMatchObject({ label: "Payment due", tone: "critical", prominent: true });
    expect(storeStatus(tide.billing, NOW)).toMatchObject({ label: "Active", prominent: false });
    expect(storeStatus({ status: "expired", trialEndsAt: null, graceEndsAt: null }, NOW)?.label).toBe("Needs a plan");
    expect(storeStatus({ status: "exempt", trialEndsAt: null, graceEndsAt: null }, NOW)).toBeNull();
    expect(storeStatus(undefined, NOW)).toBeNull();
  });
});

describe("StoreSwitcher", () => {
  it("always shows the active store's name and status on the button", () => {
    renderSwitcher();
    const button = screen.getByRole("button", { name: /Store: Express Bed/ });
    expect(button).toHaveTextContent("Express Bed");
    expect(button).toHaveTextContent(/Trial · \d+ days? left/);
  });

  it("lists the current store first, then the others with their status, and switches on Enter", async () => {
    const user = userEvent.setup();
    const { onSwitch } = renderSwitcher();
    screen.getByRole("button", { name: /Store: Express Bed/ }).focus();
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    const items = within(menu).getAllByRole("menuitem");
    expect(items[0]).toHaveTextContent("Express Bed");
    expect(items[0]).toHaveAttribute("aria-current", "true");
    expect(within(menu).getByRole("menuitem", { name: /Harbour Goods/ })).toHaveTextContent("Payment due");
    expect(within(menu).getByRole("menuitem", { name: /Create new store/ })).toHaveAttribute("href", "/admin/stores/new");
    expect(within(menu).getByRole("menuitem", { name: /Store settings/ })).toHaveAttribute("href", "/admin/settings");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    expect(onSwitch).toHaveBeenCalledWith("harbour");
    expect(screen.getByRole("button", { name: "Opening Harbour Goods…" })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("with one store still offers Create new store, and no search", async () => {
    const user = userEvent.setup();
    renderSwitcher({ stores: [express] });
    await user.click(screen.getByRole("button", { name: /Store: Express Bed/ }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByText("Switch to")).toBeNull();
    expect(within(menu).queryByRole("searchbox")).toBeNull();
    expect(within(menu).getByRole("menuitem", { name: /Create new store/ })).toBeInTheDocument();
  });

  it("adds a search box from six stores and filters by name", async () => {
    const user = userEvent.setup();
    const many = [express, ...["Alder", "Birch", "Cedar", "Damson", "Elder"].map((name) => store(name.toLowerCase(), `${name} Home`))];
    renderSwitcher({ stores: many });
    await user.click(screen.getByRole("button", { name: /Store: Express Bed/ }));
    const search = await screen.findByRole("searchbox", { name: "Find a store" });
    await user.type(search, "ced");
    const menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: /Cedar Home/ })).toBeInTheDocument();
    expect(within(menu).queryByRole("menuitem", { name: /Birch Home/ })).toBeNull();
    await user.clear(search);
    await user.type(search, "zzz");
    expect(within(menu).getByText(/No store matches/)).toBeInTheDocument();
  });

  it("shows only the avatar in the rail, with the name for screen readers and in a tooltip", async () => {
    const user = userEvent.setup();
    renderSwitcher({ compact: true });
    const button = screen.getByRole("button", { name: /Store: Express Bed/ });
    expect(button).not.toHaveTextContent("Express Bed ");
    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Express Bed");
  });

  it("has no accessibility problems, closed or open", async () => {
    const user = userEvent.setup();
    const { container } = renderSwitcher();
    const rules = { "color-contrast": { enabled: false } };
    expect((await axe.run(container, { rules })).violations.map((v) => v.id)).toEqual([]);
    await user.click(screen.getByRole("button", { name: /Store: Express Bed/ }));
    const menu = await screen.findByRole("menu");
    expect((await axe.run(menu, { rules })).violations.map((v) => v.id)).toEqual([]);
  });
});

describe("PricingNote", () => {
  const terms = { trialAvailable: true, trialDays: 14, prices: { currency: "GBP", monthMinor: 1500, yearMinor: 15000 }, storeCount: 1, storeLimit: 10 };
  it("states the price per store, the trial and that there is no free plan", () => {
    render(<PricingNote terms={terms} />);
    expect(screen.getByText(/£15 a month/)).toBeInTheDocument();
    expect(screen.getByText(/£150 a year/)).toHaveTextContent(/no free plan/);
    expect(screen.getByText(/14-day free trial/)).toBeInTheDocument();
  });
  it("says the store needs a plan from the start once the trial is used", () => {
    render(<PricingNote terms={{ ...terms, trialAvailable: false }} />);
    expect(screen.getByText(/already used your free trial/)).toBeInTheDocument();
    expect(screen.queryByText(/day free trial/)).toBeNull();
  });
});
