import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/admin";
import { ManualOrderCard } from "./manual-order-card";

vi.mock("@/features/auth/providers/auth-provider", () => ({
  useAuth: () => ({ activeStore: { id: "store-1" }, session: { access_token: "token" } }),
  authApiOrigin: () => "http://api.test",
}));
afterEach(() => vi.unstubAllGlobals());

const base = { paidMinor: 12950, currency: "GBP", orderId: "order-1", paymentMethod: "bank_transfer", status: "AWAITING_PAYMENT", paymentStatus: "PENDING", amountDue: "£129.50", canManage: true, onChanged: vi.fn() };
const renderCard = (props = {}) => render(<ToastProvider><ManualOrderCard {...base} {...props} /></ToastProvider>);

describe("manual order card", () => {
  it("draws nothing for a card order", () => {
    const { container } = renderCard({ paymentMethod: "card" });
    expect(container.querySelector(".jk-card")).toBeNull();
  });

  it("says what is owed and marks the order paid after a confirmation", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    const onChanged = vi.fn();
    renderCard({ onChanged });
    expect(screen.getByText(/£129\.50/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mark as paid" }));
    await userEvent.click(await screen.findByRole("button", { name: "Mark as paid", hidden: false }).then(() => screen.getAllByRole("button", { name: "Mark as paid" }).at(-1)!));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toContain("/orders/order-1/manual/mark-paid");
  });

  it("records a refund the shop paid back itself", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    renderCard({ paymentStatus: "PAID", status: "CONFIRMED", canRefund: true });
    await userEvent.click(screen.getByRole("button", { name: "Record a refund" }));
    await userEvent.type(screen.getByLabelText(/Amount paid back/), "20.50");
    await userEvent.click(screen.getByRole("button", { name: "Record refund" }));
    await waitFor(() => expect(fetcher).toHaveBeenCalled());
    const call = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toContain("/manual/refund");
    expect(JSON.parse(String(call[1].body))).toMatchObject({ amountMinor: 2050 });
  });

  it("only offers Cancel while the order is still awaiting payment", () => {
    renderCard({ status: "SHIPPED", paymentMethod: "cash_on_delivery" });
    expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
    expect(screen.getByRole("button", { name: "Mark as paid" })).toBeInTheDocument();
  });

  it("is read-only without permission and has no accessibility problems", async () => {
    const { container } = renderCard({ canManage: false });
    expect(screen.queryByRole("button", { name: "Mark as paid" })).toBeNull();
    const result = await axe.run(container, { runOnly: ["wcag2a", "wcag2aa", "best-practice"], rules: { "color-contrast": { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});
