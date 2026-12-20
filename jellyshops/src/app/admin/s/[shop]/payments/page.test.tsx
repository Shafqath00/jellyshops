import { render, screen } from "@testing-library/react";
import { expectNoRawCodes } from "@/test/raw-codes";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultManualPayments } from "@/features/manual-payments/api";
import PaymentsPage from "./page";

vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-demo", currency: "INR", country: "IN" };
  const session = { access_token: "jelly-demo-merchant" };
  return { useAuth: () => ({ activeStore, session }), authApiOrigin: () => "http://api.test" };
});

afterEach(() => vi.unstubAllGlobals());

describe("PaymentsPage", () => {
  it("shows the merchant Stripe readiness panel", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes("manual-payments") ? { methods: defaultManualPayments(), available: true } : {
      connected: true, checkoutReady: true, cardPaymentsStatus: "active", payoutsStatus: "active", closed: false,
    }), { headers: { "content-type": "application/json" } })));

    render(<PaymentsPage />);

    expect(screen.getByRole("heading", { name: /payments & payouts/i })).toBeVisible();
    expect(await screen.findByRole("heading", { name: /payment readiness/i })).toBeVisible();
    expect(await screen.findByRole("heading", { name: /other ways to pay/i })).toBeVisible();
    expectNoRawCodes();
  });
});
