import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BrandKitState } from "./api";

const save = vi.fn();
const get = vi.fn();
const stableApi = { get: (...args: unknown[]) => get(...args), save: (...args: unknown[]) => save(...args) };
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), useBrandKitApi: () => stableApi }));
vi.mock("@/features/auth/providers/auth-provider", () => ({ useAuth: () => ({ activeStore: { id: "s1", name: "Linden Beds" } }), authApiOrigin: () => "http://api" }));
vi.mock("@/features/content-admin/shared", () => ({ useContentApi: () => ({ listImages: async () => [], media: undefined }) }));
vi.mock("@/features/admin/admin-routing", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { MakeItYours } from "./make-it-yours";

const kitState = (extra: Partial<BrandKitState> = {}): BrandKitState => ({
  available: true, themeId: "jelly-resthaven", revision: 3, missing: ["tagline"],
  document: { version: 1, slots: {} },
  kit: { slots: [
    { id: "tagline", kind: "text", label: "Your shop in one line", help: "Shown big at the top.", example: "Bright bedrooms.", max: 20, required: true },
    { id: "promise", kind: "list", label: "Four reasons", count: 2 },
  ] },
  ...extra,
});
const axeClean = async () => (await axe.run(document.querySelector(".jk-miy-form") ?? document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations.map((violation) => violation.id);

beforeEach(() => { save.mockReset(); get.mockReset(); });
afterEach(cleanup);

describe("Make it yours", () => {
  it("asks one question at a time and saves what is typed", async () => {
    get.mockResolvedValue(kitState());
    save.mockResolvedValue(kitState({ revision: 4 }));
    render(<MakeItYours />);
    expect(await screen.findByText("Step 1 of 2")).toBeTruthy();
    expect(screen.getByText(/For example: Bright bedrooms/)).toBeTruthy();
    expect(await axeClean()).toEqual([]);
    await userEvent.type(screen.getByLabelText(/Your shop in one line/), "Beds, kindly");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(save).toHaveBeenCalledWith(3, { tagline: "Beds, kindly" });
    expect(await screen.findByText("Step 2 of 2")).toBeTruthy();
  });

  it("says in plain words when an answer is too long and when something is still needed at the end", async () => {
    get.mockResolvedValue(kitState());
    save.mockResolvedValue(kitState());
    render(<MakeItYours />);
    await userEvent.type(await screen.findByLabelText(/Your shop in one line/), "This line is much too long");
    expect(screen.getByText(/too long/)).toBeTruthy();
    await userEvent.clear(screen.getByLabelText(/Your shop in one line/));
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await userEvent.click(screen.getByRole("button", { name: "Finish" }));
    expect(await screen.findByText("Still needed before you go live")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Your shop in one line" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add your first product" }).getAttribute("href")).toBe("/admin/products/new");
    expect(await axeClean()).toEqual([]);
  });

  it("explains a design with no guided setup, and a store that isn't ready", async () => {
    get.mockResolvedValue(kitState({ kit: null }));
    const first = render(<MakeItYours />);
    expect(await screen.findByText(/doesn.t have a guided setup yet/)).toBeTruthy();
    first.unmount();
    get.mockResolvedValue(kitState({ available: false }));
    render(<MakeItYours />);
    expect(await screen.findByText("Not ready yet")).toBeTruthy();
  });

  it("autosaves a moment after typing stops and shows a failure", async () => {
    get.mockResolvedValue(kitState());
    save.mockRejectedValue(new Error("We couldn't save that."));
    render(<MakeItYours />);
    await userEvent.type(await screen.findByLabelText(/Your shop in one line/), "Hi");
    expect(save).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText("We couldn't save that.")).toBeTruthy(), { timeout: 4000 });
  });
});
