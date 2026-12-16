import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LaunchRequestError, type LaunchStatus } from "./api";

const status = vi.fn();
const goLive = vi.fn();
const stableApi = { status: (...args: unknown[]) => status(...args), goLive: (...args: unknown[]) => goLive(...args) };
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), useLaunchApi: () => stableApi }));
vi.mock("@/features/admin/admin-routing", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/features/auth/providers/auth-provider", () => ({ useAuth: () => ({ activeStore: { id: "s1" } }), authApiOrigin: () => "http://api" }));

import { LaunchCard } from "./launch-card";

const check = (id: LaunchStatus["checks"][number]["id"], done: boolean, label: string) => ({ id, done, label, why: `${label} why`, href: `/admin/${id}`, action: `Fix ${id}`, blocking: id === "samples" });
const state = (extra: Partial<LaunchStatus> = {}): LaunchStatus => ({
  state: "setting-up", launchedAt: null, ready: false,
  checks: [check("samples", false, "Take the sample products off sale"), check("payments", false, "Connect payments"), check("policies", true, "Publish your shop policies")],
  ...extra,
});

beforeEach(() => { status.mockReset(); goLive.mockReset(); });
afterEach(cleanup);

describe("LaunchCard", () => {
  it("shows nothing once the shop is live", async () => {
    status.mockResolvedValue(state({ state: "live" }));
    const { container } = render(<LaunchCard />);
    await waitFor(() => expect(status).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("asks what to do with samples, sends the choice and reports the result", async () => {
    status.mockResolvedValue(state());
    goLive.mockResolvedValue({ state: "live", launchedAt: "2026-12-17T10:00:00Z", pagesPublished: 4, pagesToWrite: [], samplesArchived: 24, passwordSwitchedOff: true });
    render(<LaunchCard />);
    expect(await screen.findByText("1 of 3 things done. You can open now and finish the rest afterwards.")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Go live" }));
    const dialog = await screen.findByRole("dialog", { name: "Go live" });
    expect(dialog).toBeVisible();
    expect(screen.getByRole("link", { name: "Fix payments" })).toHaveAttribute("href", "/admin/payments");
    expect(screen.queryByRole("link", { name: "Fix samples" })).toBeNull();
    expect(screen.getByLabelText(/Take them off sale/)).toBeChecked();
    const violations = (await axe.run(dialog, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations.map((violation) => violation.id);
    expect(violations).toEqual([]);

    await userEvent.click(screen.getByLabelText(/Keep them/));
    await userEvent.click(within(dialog).getByRole("button", { name: "Go live" }));
    await waitFor(() => expect(goLive).toHaveBeenCalledWith({ samples: "keep" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(status).toHaveBeenCalledTimes(2);
  });

  it("shows the server's reason when Go live is refused", async () => {
    status.mockResolvedValue(state({ checks: [check("payments", true, "Connect payments")], ready: true }));
    goLive.mockRejectedValue(new LaunchRequestError("Your design can't be published yet: A section is broken.", 422, "LAUNCH_PUBLISH_FAILED"));
    render(<LaunchCard />);
    expect(await screen.findByText("Your shop is ready to open")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Go live" }));
    const dialog = await screen.findByRole("dialog", { name: "Go live" });
    expect(screen.queryByText(/sample products/)).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "Go live" }));
    expect(await screen.findByText(/A section is broken/)).toBeVisible();
    expect(goLive).toHaveBeenCalledWith({});
  });
});
