import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LaunchRequestError, type LaunchApi, type LaunchStatus } from "./api";
import { GoLiveDialog } from "./go-live-dialog";

vi.mock("@/features/admin/admin-routing", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const goLive = vi.fn();
const api: LaunchApi = { status: vi.fn(), goLive: (input) => goLive(input) };
const check = (id: LaunchStatus["checks"][number]["id"], done: boolean, label: string) => ({ id, done, label, why: `${label} why`, href: `/admin/${id}`, action: `Fix ${id}`, blocking: id === "samples" });
const state = (checks: LaunchStatus["checks"]): LaunchStatus => ({ state: "setting-up", launchedAt: null, ready: false, checks });
const show = (status: LaunchStatus, onDone = vi.fn()) => render(<GoLiveDialog api={api} status={status} open onClose={vi.fn()} onDone={onDone} />);

beforeEach(() => { goLive.mockReset(); });
afterEach(cleanup);

describe("Go live", () => {
  it("shows only what stops orders, folds the rest and keeps Go live off until it is done", async () => {
    show(state([check("samples", true, "Samples"), check("plan", true, "Choose a plan"), check("payments", false, "Connect payments"), check("policies", false, "Publish your shop policies"), check("business", true, "Business")]));
    const dialog = await screen.findByRole("dialog", { name: "One thing before you open" });
    const needed = within(dialog).getByRole("list", { name: "Needed before you open" });
    expect(within(needed).getByText("Connect payments")).toBeVisible();
    expect(within(needed).queryByText("Publish your shop policies")).toBeNull();
    expect(screen.getByRole("link", { name: /Fix payments/ })).toHaveAttribute("href", "/admin/payments");
    expect(screen.getByText("1 thing can wait until after you open")).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Go live" })).toBeDisabled();
    const violations = (await axe.run(dialog, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations.map((violation) => violation.id);
    expect(violations).toEqual([]);
  });

  it("shows unchanged starter offers in their own notice, not folded away, and still lets the shop open", async () => {
    show(state([check("samples", true, "Samples"), check("plan", true, "Choose a plan"), check("payments", true, "Connect payments"), check("offers", false, "Check the offers in your design"), check("policies", false, "Publish your shop policies")]));
    const dialog = await screen.findByRole("dialog");
    const notice = within(dialog).getByRole("note");
    expect(within(notice).getByText("Check the offers in your design")).toBeVisible();
    expect(within(notice).getByRole("link", { name: /Fix offers/ })).toHaveAttribute("href", "/admin/offers");
    // Only the policies check is folded away; the offers notice is not counted with it.
    expect(screen.getByText("1 thing can wait until after you open")).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Go live" })).toBeEnabled();
    const violations = (await axe.run(dialog, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations.map((violation) => violation.id);
    expect(violations).toEqual([]);
  });

  it("asks what to do with samples and sends the choice", async () => {
    const onDone = vi.fn();
    goLive.mockResolvedValue({ state: "live", launchedAt: "2026-12-17T10:00:00Z", pagesPublished: 4, pagesToWrite: [], samplesArchived: 24, passwordSwitchedOff: true });
    show(state([check("samples", false, "Samples"), check("plan", true, "Plan"), check("payments", true, "Payments")]), onDone);
    const dialog = await screen.findByRole("dialog", { name: "Ready to open your shop" });
    expect(screen.getByLabelText(/Take them off sale/)).toBeChecked();
    await userEvent.click(screen.getByLabelText(/Keep them/));
    await userEvent.click(within(dialog).getByRole("button", { name: "Go live" }));
    await waitFor(() => expect(goLive).toHaveBeenCalledWith({ samples: "keep" }));
    expect(onDone).toHaveBeenCalled();
  });

  it("shows the server's reason when Go live is refused", async () => {
    goLive.mockRejectedValue(new LaunchRequestError("Your design can't be published yet: A section is broken.", 422, "LAUNCH_PUBLISH_FAILED"));
    show(state([check("plan", true, "Plan"), check("payments", true, "Payments")]));
    const dialog = await screen.findByRole("dialog", { name: "Ready to open your shop" });
    expect(screen.getByText("Everything on your setup list is done.")).toBeVisible();
    await userEvent.click(within(dialog).getByRole("button", { name: "Go live" }));
    expect(await screen.findByText(/A section is broken/)).toBeVisible();
    expect(goLive).toHaveBeenCalledWith({});
  });
});
