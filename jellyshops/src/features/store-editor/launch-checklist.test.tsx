import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LaunchChecklistDialog } from "./components/launch-checklist-dialog";
import { launchChecklist, launchItemsMissing } from "./launch-checklist";

vi.mock("next/navigation", () => ({ useParams: () => ({ shop: "harbour" }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/admin/s/harbour" }));

const allDone = { details: true, products: true, publication: true, shipping: true, payments: true, business: true, policies: true };

describe("launchChecklist", () => {
  it("is complete for a shop with everything set up and a trial running", () => {
    const items = launchChecklist(allDone, { status: "trialing", trialEndsAt: null, graceEndsAt: null });
    expect(launchItemsMissing(items)).toBe(false);
  });

  it("lists payments first and asks for a plan when the trial has ended", () => {
    const items = launchChecklist({ ...allDone, payments: false }, { status: "expired", trialEndsAt: "2026-11-01T00:00:00Z", graceEndsAt: null });
    expect(items.filter((item) => !item.done).map((item) => item.id)).toEqual(["payments", "plan"]);
  });

  it("treats a shop with no plan record (set up before plans) as able to trade", () => {
    expect(launchChecklist(allDone, undefined).find((item) => item.id === "plan")?.done).toBe(true);
  });

  it("counts a missing setup reply as not done", () => {
    expect(launchChecklist(undefined, undefined).filter((item) => !item.done).map((item) => item.id)).toEqual(["payments", "products", "policies", "business", "shipping"]);
  });
});

describe("LaunchChecklistDialog", () => {
  const items = launchChecklist({ ...allDone, policies: false, payments: false }, undefined);

  it("names what is missing with a link to fix each, and lets the owner publish anyway", async () => {
    const onFix = vi.fn();
    const onPublishAnyway = vi.fn();
    render(<LaunchChecklistDialog items={items} open onFix={onFix} onPublishAnyway={onPublishAnyway} />);
    expect(screen.getByRole("dialog", { name: "Before you go live" })).toBeVisible();
    expect(screen.getByText(/2 things are still to do/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Set up payments" })).toHaveAttribute("href", "/admin/s/harbour/payments");
    expect(screen.getByRole("link", { name: "Review policies" })).toHaveAttribute("href", "/admin/s/harbour/settings/preferences/policies");
    expect(screen.queryByRole("link", { name: "Add a product" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Publish anyway" }));
    expect(onPublishAnyway).toHaveBeenCalledTimes(1);
    expect(onFix).not.toHaveBeenCalled();
  });

  it("goes back to editing on Not yet", async () => {
    const onFix = vi.fn();
    render(<LaunchChecklistDialog items={items} open onFix={onFix} onPublishAnyway={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Not yet" }));
    expect(onFix).toHaveBeenCalled();
  });
});
