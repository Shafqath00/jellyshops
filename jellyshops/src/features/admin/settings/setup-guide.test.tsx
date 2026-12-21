import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { LaunchStatus } from "@/features/launch/api";
import type { StoreSettings } from "./use-store-settings";
import { SetupGuide, settingsSummary, setupSteps } from "./setup-guide";

vi.mock("@/features/admin/admin-routing", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("@/features/launch/api", async importOriginal => ({
  ...await importOriginal<typeof import("@/features/launch/api")>(),
  useLaunchStatus: () => ({ api: { goLive }, status, reload: vi.fn() }),
}));

const goLive = vi.fn();
const shop: StoreSettings = {
  id: "a", name: "Shop A", slug: "shop-a", country: "GB", currency: "GBP", timezone: "Europe/London",
  shippingMinor: 0, shippingCopy: "", contactEmail: null, revision: 0, vatAvailable: true, setupReviewAvailable: true,
};
const status: LaunchStatus = {
  state: "setting-up", ready: false, launchedAt: null,
  checks: (["business", "payments", "shipping", "policies"] as const).map(id => ({
    id, done: id !== "shipping", label: id, href: "/admin/settings/" + id, why: "", action: "", blocking: false,
  })),
};

beforeEach(() => localStorage.clear());

it("continues to tax review, then confirms free delivery and remembers hiding by shop", async () => {
  const user = userEvent.setup();
  const { rerender, unmount } = render(<SetupGuide shop={shop} />);
  expect(screen.getByText("3 of 6 complete")).toBeVisible();
  expect(screen.getByRole("link", { name: "Continue setup" })).toHaveAttribute("href", "/admin/settings/taxes");
  rerender(<SetupGuide shop={{ ...shop, taxReviewed: true }} />);
  expect(screen.getByRole("link", { name: "Continue setup" })).toHaveAttribute("href", "/admin/settings/shipping");
  rerender(<SetupGuide shop={{ ...shop, deliveryReviewed: true, taxReviewed: true }} />);
  expect(screen.getByText("5 of 6 complete")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Hide guide" }));
  unmount();
  const again = render(<SetupGuide shop={shop} />);
  expect(screen.queryByRole("progressbar")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Show setup guide" }));
  expect(screen.getByRole("progressbar")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Hide guide" }));
  again.unmount();
  render(<SetupGuide shop={{ ...shop, id: "b" }} />);
  expect(screen.getByRole("progressbar")).toBeVisible();
});

it("opens the existing confirmation dialog without publishing", async () => {
  render(<SetupGuide shop={shop} />);
  await userEvent.click(screen.getByRole("button", { name: "Review launch" }));
  expect(await screen.findByRole("dialog")).toBeVisible();
  expect(goLive).not.toHaveBeenCalled();
});

it("skips shipping when launch checks exclude delivery and shows the effective account mode", () => {
  const steps = setupSteps({ ...shop, accountMode: "required" }, { ...status, checks: status.checks.filter(check => check.id !== "shipping") });
  expect(steps.some(step => step.title === "Shipping and delivery")).toBe(false);
  expect(steps.find(step => step.title === "Customer accounts")?.detail).toBe("Sign-in required");
  expect(settingsSummary({ ...shop, shippingMinor: 400, freeShippingOverMinor: 5000 }, "/admin/settings/shipping")).toBe("£4.00 · Free from £50.00");
});
