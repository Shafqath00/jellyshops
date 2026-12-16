import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LaunchChecklistDialog } from "./components/launch-checklist-dialog";
import { launchItemsMissing, type LaunchItem } from "./launch-checklist";

vi.mock("next/navigation", () => ({ useParams: () => ({ shop: "harbour" }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/admin/s/harbour" }));

const item = (id: LaunchItem["id"], done: boolean, label: string, href: string, action: string): LaunchItem => ({ id, done, label, why: "Because.", href, action, blocking: false });
const everything = (missing: LaunchItem["id"][]): LaunchItem[] => [
  item("payments", !missing.includes("payments"), "Connect payments", "/admin/payments", "Set up payments"),
  item("products", !missing.includes("products"), "Put at least one of your own products on sale", "/admin/products/new", "Add a product"),
  item("policies", !missing.includes("policies"), "Publish your shop policies", "/admin/settings/preferences/policies", "Review policies"),
];

describe("launchItemsMissing", () => {
  it("is false when everything is done and true when anything is not", () => {
    expect(launchItemsMissing(everything([]))).toBe(false);
    expect(launchItemsMissing(everything(["payments"]))).toBe(true);
  });
});

describe("LaunchChecklistDialog", () => {
  const items = everything(["payments", "policies"]);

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
