import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Tooltip from "@radix-ui/react-tooltip";
import axe from "axe-core";
import { vi, it, expect, beforeEach, describe } from "vitest";
import { AdminNav } from "./admin-nav";
import { SIDEBAR_STORAGE_KEY, SidebarProvider, isSidebarShortcut, sidebarMode, useSidebar } from "./sidebar-state";

const push = vi.fn();
const pathname = "/admin/products/collections";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push }), useParams: () => ({}) }));

function setWidth(width: number) {
  window.matchMedia = ((query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    return { matches: width >= min, media: query, addEventListener: () => {}, removeEventListener: () => {} } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
}

function Probe() {
  const { mode, toggle } = useSidebar();
  return <><output data-testid="mode">{mode}</output><button type="button" onClick={toggle}>toggle</button><input aria-label="Notes" /></>;
}

beforeEach(() => { window.localStorage.clear(); push.mockClear(); setWidth(1440); });

describe("sidebarMode", () => {
  it("follows the saved choice on desktop, a rail on tablets and a drawer on phones", () => {
    expect(sidebarMode("desktop", false, false)).toBe("full");
    expect(sidebarMode("desktop", true, false)).toBe("rail");
    expect(sidebarMode("tablet", false, false)).toBe("rail");
    expect(sidebarMode("tablet", false, true)).toBe("full");
    expect(sidebarMode("phone", true, true)).toBe("drawer");
  });
});

describe("isSidebarShortcut", () => {
  it("takes Ctrl or Cmd+B but not while typing", () => {
    const input = document.createElement("input");
    const fire = (init: KeyboardEventInit, target: EventTarget = document.body) => {
      const event = new KeyboardEvent("keydown", init);
      Object.defineProperty(event, "target", { value: target });
      return isSidebarShortcut(event);
    };
    expect(fire({ key: "b", ctrlKey: true })).toBe(true);
    expect(fire({ key: "B", metaKey: true })).toBe(true);
    expect(fire({ key: "b" })).toBe(false);
    expect(fire({ key: "b", ctrlKey: true, shiftKey: true })).toBe(false);
    expect(fire({ key: "b", ctrlKey: true }, input)).toBe(false);
  });
});

describe("SidebarProvider", () => {
  it("collapses with the shortcut, remembers it and restores it on the next load", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<SidebarProvider><Probe /></SidebarProvider>);
    expect(screen.getByTestId("mode")).toHaveTextContent("full");
    await user.keyboard("{Control>}b{/Control}");
    expect(screen.getByTestId("mode")).toHaveTextContent("rail");
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("collapsed");
    unmount();
    render(<SidebarProvider><Probe /></SidebarProvider>);
    expect(screen.getByTestId("mode")).toHaveTextContent("rail");
  });

  it("leaves Ctrl+B alone inside a text field", async () => {
    const user = userEvent.setup();
    render(<SidebarProvider><Probe /></SidebarProvider>);
    await user.click(screen.getByLabelText("Notes"));
    await user.keyboard("{Control>}b{/Control}");
    expect(screen.getByTestId("mode")).toHaveTextContent("full");
  });

  it("starts as a rail on tablets and opens over the page without saving, closing on Escape", async () => {
    setWidth(820);
    const user = userEvent.setup();
    render(<SidebarProvider><Probe /></SidebarProvider>);
    expect(screen.getByTestId("mode")).toHaveTextContent("rail");
    await user.click(screen.getByRole("button", { name: "toggle" }));
    expect(screen.getByTestId("mode")).toHaveTextContent("full");
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.getByTestId("mode")).toHaveTextContent("rail");
  });

  it("opens the drawer on phones", async () => {
    setWidth(390);
    const onPhoneToggle = vi.fn();
    render(<SidebarProvider onPhoneToggle={onPhoneToggle}><Probe /></SidebarProvider>);
    expect(screen.getByTestId("mode")).toHaveTextContent("drawer");
    act(() => { screen.getByRole("button", { name: "toggle" }).click(); });
    expect(onPhoneToggle).toHaveBeenCalledOnce();
  });
});

describe("AdminNav as a rail", () => {
  const renderRail = () => render(<Tooltip.Provider delayDuration={0}><AdminNav rail /></Tooltip.Provider>);

  it("keeps every item reachable by name and marks where you are", () => {
    renderRail();
    expect(screen.getByRole("navigation", { name: "Merchant navigation" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Discounts" })).toHaveAttribute("href", "/admin/discounts");
    expect(screen.getByRole("button", { name: "Products" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Customers" })).not.toHaveAttribute("aria-current");
    // Sub-pages live in the flyout, not in the rail itself.
    expect(screen.queryByRole("list", { name: "Products" })).toBeNull();
  });

  it("opens a group's pages from the keyboard and marks the current one", async () => {
    const user = userEvent.setup();
    renderRail();
    screen.getByRole("button", { name: "Products" }).focus();
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Collections" })).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByRole("menuitem", { name: "All products" })).toHaveAttribute("href", "/admin/products");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Products" })).toHaveFocus();
  });

  it("names an item in a tooltip on keyboard focus", async () => {
    const user = userEvent.setup();
    renderRail();
    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Home");
  });

  it("has no accessibility problems", async () => {
    const { container } = renderRail();
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});
