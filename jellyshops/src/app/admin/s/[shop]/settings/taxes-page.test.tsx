import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import TaxSettingsPage from "./taxes/page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }), useParams: () => ({ shop: "jelly-beds" }), usePathname: () => "/admin/s/jelly-beds/settings/taxes" }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-a" };
  const session = { access_token: "token" };
  return { useAuth: () => ({ activeStore, session, refreshMerchant: async () => undefined }), authApiOrigin: () => "http://api.local" };
});
afterEach(() => { vi.unstubAllGlobals(); });

const settings = { id: "store-a", name: "Jelly Beds", slug: "jelly-beds", currency: "GBP", country: "GB", shippingMinor: 499, shippingCopy: "", contactEmail: null, timezone: "Europe/London", revision: 3, vatRegistered: false, vatNumber: null, vatRatePercent: 20, vatAvailable: true };
const stub = (current: Record<string, unknown> = settings) => {
  const fetchMock = vi.fn((_url: string, init?: RequestInit) => Promise.resolve(new Response(JSON.stringify({ settings: init?.method === "PATCH" ? { ...current, ...JSON.parse(String(init.body)), revision: 4 } : current }))));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};
const patchBody = (fetchMock: ReturnType<typeof stub>) => JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH")![1]!.body));

describe("Taxes and VAT settings", () => {
  it("turns VAT on with a checked number and rate, and explains what VAT a sample order holds", async () => {
    const fetchMock = stub();
    const user = userEvent.setup();
    render(<TaxSettingsPage />);
    await user.click(await screen.findByLabelText("My business is VAT registered"));
    expect(screen.getByText(/On a £120.00 order, £20.00 is VAT/)).toBeVisible();
    await user.type(screen.getByLabelText("VAT number"), "GB12345");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/9 digits/)).toBeVisible();
    await user.clear(screen.getByLabelText("VAT number"));
    await user.type(screen.getByLabelText("VAT number"), "gb 123 4567 89");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(patchBody(fetchMock)).toEqual({ revision: 3, vatRegistered: true, vatNumber: "GB123456789", vatRatePercent: 20 }));
  });

  it("explains that VAT settings are coming when the shop's backend can't save them yet", async () => {
    stub({ ...settings, vatAvailable: false });
    render(<TaxSettingsPage />);
    expect(await screen.findByText("VAT settings are on their way")).toBeVisible();
    expect(screen.queryByLabelText("My business is VAT registered")).toBeNull();
  });
});
