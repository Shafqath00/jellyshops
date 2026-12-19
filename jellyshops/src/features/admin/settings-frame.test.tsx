import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
let pathname = "/admin/settings/shipping";
vi.mock("@/features/admin/admin-routing", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
  useAdminPathname: () => pathname,
  useAdminRouter: () => ({ push, replace: vi.fn() }),
}));

import { SettingsFrame } from "./settings-frame";

describe("settings frame", () => {
  beforeEach(() => { push.mockClear(); window.localStorage.clear(); });

  it("shows the list beside the page and marks the open page", () => {
    render(<SettingsFrame><h1>Shipping page</h1></SettingsFrame>);
    const nav = screen.getByRole("navigation", { name: "Settings" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Shipping and delivery" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Payments" })).toHaveAttribute("href", "/admin/settings/payments");
    expect(screen.getByRole("heading", { name: "Shipping page" })).toBeInTheDocument();
  });

  it("marks General while Settings itself opens", () => {
    pathname = "/admin/settings";
    render(<SettingsFrame><p>opening</p></SettingsFrame>);
    expect(screen.getByRole("link", { name: "General" })).toHaveAttribute("aria-current", "page");
    pathname = "/admin/settings/shipping";
  });

  it("changes page from the small-screen menu", async () => {
    render(<SettingsFrame><p>page</p></SettingsFrame>);
    await userEvent.selectOptions(screen.getByLabelText("Settings page"), "/admin/settings/taxes");
    expect(push).toHaveBeenCalledWith("/admin/settings/taxes");
  });
});
