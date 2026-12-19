import { render, screen, waitFor } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, it, vi } from "vitest";

let state = "setting-up";
vi.mock("./api", () => ({ useLaunchStatus: () => ({ status: { state, checks: [], ready: false, launchedAt: null } }) }));
vi.mock("@/features/auth/providers/auth-provider", () => ({ authApiOrigin: () => "http://api.test", useAuth: () => ({ activeStore: { id: "s1" }, session: { access_token: "t" } }) }));
vi.mock("@/features/admin/admin-routing", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
const { ShopVisibilityCard } = await import("./shop-visibility-card");
const answer = (enabled: boolean) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ enabled }), { status: 200 })));
afterEach(() => vi.unstubAllGlobals());

it("says a shop that has not gone live is private and points to finishing setup", async () => {
  state = "setting-up"; answer(false);
  const { container } = render(<ShopVisibilityCard />);
  expect(screen.getByText("Only you can see your shop")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Finish setup and go live" }).getAttribute("href")).toBe("/admin");
  expect((await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
});

it("says a live shop is open, or password protected when a password is on", async () => {
  state = "live"; answer(false);
  const open = render(<ShopVisibilityCard />);
  expect(screen.getByText("Your shop is open to everyone")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Add a password" })).toBeTruthy();
  open.unmount();
  answer(true);
  render(<ShopVisibilityCard />);
  await waitFor(() => expect(screen.getByText("Shoppers need your password")).toBeTruthy());
});
