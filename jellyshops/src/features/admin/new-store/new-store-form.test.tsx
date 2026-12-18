import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoRawCodes } from "@/test/raw-codes";
import { NewStoreForm } from "./new-store-form";
import { addressAlternatives, newStoreProblems, slugFromName } from "./new-store-api";

const push = vi.fn();
const refreshMerchant = vi.fn(async () => {});
const setActiveStoreId = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), useParams: () => ({}) }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-a", country: "GB" };
  const getAccessToken = async () => "token";
  return { useAuth: () => ({ activeStore, getAccessToken, refreshMerchant, setActiveStoreId }), authApiOrigin: () => "http://api.local" };
});
afterEach(() => { vi.unstubAllGlobals(); push.mockReset(); setActiveStoreId.mockReset(); });
vi.setConfig({ testTimeout: 20000 });

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("new store rules", () => {
  it("makes a web address from the name and explains problems in plain words", () => {
    expect(slugFromName("Express Bed Café")).toBe("express-bed-cafe");
    expect(newStoreProblems({ name: "", slug: "ab", country: "GB", design: "" })).toEqual({ name: "Enter a store name.", slug: "Use 3 to 40 characters." });
    expect(newStoreProblems({ name: "Pay", slug: "paypal", country: "GB", design: "" }).slug).toBe("This address isn't available. Try another.");
  });

  it("offers valid alternatives to a taken address", () => {
    expect(addressAlternatives("willow", "GB")).toEqual(["willow-shop", "willow-store", "shop-willow", "willow-gb", "the-willow", "willow-co"]);
  });
});

describe("Create new store", () => {
  it("asks one question at a time, never asks for a design, and starts the store on Minimal", async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes("/availability")) return json({ available: true });
      if (url.endsWith("/api/stores")) return json({ store: { id: "store-new", slug: "second-shop", name: "Second shop", body: init?.body } }, 201);
      if (url.includes("/install")) return json({ installed: true }, 201);
      return json({ error: { message: "no" } }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    const { container } = render(<NewStoreForm />);
    expect(screen.getByText("Step 1 of 3")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Enter a name for your store.")).toBeVisible();
    await user.type(screen.getByLabelText("What's your store called?"), "Second shop{Enter}");

    expect(await screen.findByText("Step 2 of 3")).toBeVisible();
    expect(screen.getByLabelText("Choose your web address")).toHaveValue("second-shop");
    expect(await screen.findByText(/Available: jellyshop.io\/second-shop/)).toBeVisible();
    await user.keyboard("{Enter}");

    expect(await screen.findByText("Step 3 of 3")).toBeVisible();
    expect(screen.queryByText(/design/i)).toBeNull();
    const countryButton = screen.getByRole("button", { name: "Where is your business based? United Kingdom" });
    expect(countryButton).toHaveTextContent("United Kingdom");
    await user.click(countryButton);
    await user.keyboard("states");
    await user.keyboard("{Enter}");
    expect(screen.getByText("Prices will be in USD.")).toBeVisible();
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Create store" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/s/second-shop?welcome=1"));
    const create = fetchMock.mock.calls.find(([url]) => url.endsWith("/api/stores"));
    expect(JSON.parse(String(create?.[1]?.body))).toEqual({ name: "Second shop", slug: "second-shop", country: "US", currency: "USD" });
    expect(fetchMock).toHaveBeenCalledWith("http://api.local/api/stores/store-new/storefront/starters/jelly-signature/install", expect.objectContaining({ method: "POST" }));
    expect(setActiveStoreId).toHaveBeenCalledWith("store-new");
    expectNoRawCodes();
  });

  it("shows free alternatives to a taken address and goes back to it if the address is taken while creating", async () => {
    const taken = new Set(["taken", "taken-shop"]);
    const fetchMock = vi.fn((url: string) => {
      if (url.includes("/availability")) return json({ available: !taken.has(new URL(url).searchParams.get("slug") ?? "") });
      if (url.endsWith("/api/stores")) return json({ error: { code: "STORE_SLUG_TAKEN", message: "That store address is already in use." } }, 409);
      return json({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<NewStoreForm />);
    await user.type(screen.getByLabelText("What's your store called?"), "Taken{Enter}");
    expect(await screen.findByText(/Taken: jellyshop.io\/taken/)).toBeVisible();
    await user.keyboard("{Enter}");
    expect(screen.getByText("Step 2 of 3")).toBeVisible();
    const suggestion = await screen.findByRole("button", { name: "taken-store" });
    expect(screen.queryByRole("button", { name: "taken-shop" })).toBeNull();
    await user.click(suggestion);
    expect(await screen.findByText(/Available: jellyshop.io\/taken-store/)).toBeVisible();
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("button", { name: "Create store" }));
    expect(await screen.findByText("Step 2 of 3")).toBeVisible();
    expect(screen.getByText(/Taken: jellyshop.io\/taken-store/)).toBeVisible();
    expect(push).not.toHaveBeenCalled();
  });
});
