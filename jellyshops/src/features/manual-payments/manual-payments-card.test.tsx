import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/admin";
import { defaultManualPayments, manualPaymentsProblem } from "./api";
import { ManualPaymentsCard } from "./manual-payments-card";

vi.mock("@/features/auth/providers/auth-provider", () => ({
  useAuth: () => ({ activeStore: { id: "store-1", currency: "GBP" }, session: { access_token: "token" } }),
  authApiOrigin: () => "http://api.test",
}));

afterEach(() => vi.unstubAllGlobals());

function stubServer(initial = defaultManualPayments()) {
  const saved: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "PUT") { const body = JSON.parse(String(init.body)); saved.push(body); return new Response(JSON.stringify({ methods: body, available: true })); }
    return new Response(JSON.stringify({ methods: initial, available: true }));
  }));
  return saved;
}
const renderCard = () => render(<ToastProvider><ManualPaymentsCard /></ToastProvider>);

describe("manual payment methods card", () => {
  it("asks for bank details before bank transfer can be saved", () => {
    const methods = defaultManualPayments();
    methods.bank_transfer.enabled = true;
    expect(manualPaymentsProblem(methods)).toMatchObject({ method: "bank_transfer", field: "instructions" });
    methods.bank_transfer.instructions = "Sort code 00-00-00";
    expect(manualPaymentsProblem(methods)).toBeNull();
  });

  it("switches a method on, shows its fields and saves them", async () => {
    const saved = stubServer();
    const user = userEvent.setup();
    const { container } = renderCard();
    await screen.findByRole("heading", { name: /other ways to pay/i });
    const save = screen.getByRole("button", { name: /save payment methods/i });
    expect(save).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: /bank transfer/i }));
    await user.click(save);
    expect(await screen.findByText(/add your bank details/i)).toBeVisible();
    expect(saved).toHaveLength(0);

    await user.type(screen.getByLabelText(/your bank details/i), "Sort code 00-00-00");
    expect((await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations.map((violation) => violation.id)).toEqual([]);
    await user.click(screen.getByRole("button", { name: /save payment methods/i }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect((saved[0] as { bank_transfer: { enabled: boolean; instructions: string } }).bank_transfer).toMatchObject({ enabled: true, instructions: "Sort code 00-00-00" });
  });

  it("sends the cash on delivery charge in minor units", async () => {
    const saved = stubServer();
    const user = userEvent.setup();
    renderCard();
    await screen.findByRole("heading", { name: /other ways to pay/i });
    await user.click(screen.getByRole("checkbox", { name: /cash on delivery/i }));
    await user.type(screen.getByLabelText(/extra charge/i), "2.50");
    await user.click(screen.getByRole("button", { name: /save payment methods/i }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect((saved[0] as { cash_on_delivery: { feeMinor: number } }).cash_on_delivery.feeMinor).toBe(250);
  });
});
