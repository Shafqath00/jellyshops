import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/admin/toast";
import { OrderAlertsBell } from "@/components/layout/order-alerts-bell";
import { OwnerAlertSettings } from "./owner-alert-settings";
import { alertTime, alertTotal } from "./use-order-alerts";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/s/shop", useRouter: () => ({ push: vi.fn() }), useParams: () => ({ shop: "shop" }) }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-1", slug: "shop" };
  const session = { access_token: "token" };
  return { useAuth: () => ({ activeStore, session }), authApiOrigin: () => "http://api.local" };
});

const alert = (orderId: string, seen = false) => ({ orderId, number: `JS-${orderId}`, totalMinor: 2500, currency: "GBP", customerName: "Sam Buyer", createdAt: new Date(Date.now() - 5 * 60_000).toISOString(), seen });
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("new-order bell", () => {
  let list: { available: boolean; alerts: ReturnType<typeof alert>[]; unseen: number };
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    list = { available: true, alerts: [alert("2"), alert("1", true)], unseen: 1 };
    fetchMock = vi.fn((url: string, init?: RequestInit) => (init?.method === "POST" ? json({ seen: 1 }) : json(list)));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("shows how many orders are unread, lists them, and marks them read when opened", async () => {
    const { container } = render(<ToastProvider><OrderAlertsBell /></ToastProvider>);
    const button = await screen.findByRole("button", { name: "New orders: 1 unread" });
    expect(button).toHaveTextContent("1");
    await userEvent.click(button);
    expect(screen.getByRole("link", { name: "Order JS-2, new, Sam Buyer, 5 minutes ago, £25.00" })).toHaveAttribute("href", "/admin/s/shop/orders/2");
    expect(screen.getByRole("link", { name: "Order JS-1, Sam Buyer, 5 minutes ago, £25.00" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("http://api.local/api/stores/store-1/order-alerts/seen", expect.objectContaining({ method: "POST" }));
    expect(screen.getByRole("button", { name: "New orders" })).not.toHaveTextContent("1");
    const results = await axe.run(container, { runOnly: ["wcag2a", "wcag2aa"], rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });

  it("announces an order paid while the admin is open, but not the ones already there", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ToastProvider><OrderAlertsBell /></ToastProvider>);
    await screen.findByRole("button", { name: "New orders: 1 unread" });
    expect(screen.queryByText(/New order JS-/)).not.toBeInTheDocument();
    list = { available: true, alerts: [alert("3"), ...list.alerts], unseen: 2 };
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(await screen.findByText("New order JS-3 · £25.00")).toBeInTheDocument();
    expect(screen.queryByText("New order JS-2 · £25.00")).not.toBeInTheDocument();
  });

  it("stays hidden until the backend has alerts", async () => {
    list = { available: false, alerts: [], unseen: 0 };
    render(<ToastProvider><OrderAlertsBell /></ToastProvider>);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /New orders/ })).not.toBeInTheDocument();
  });
});

describe("new-order email settings", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("saves who gets the email, empty meaning the sign-in email", async () => {
    const saved: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method === "PUT") { saved.push(JSON.parse(String(init.body))); return json({ available: true, emailEnabled: true, emailTo: "orders@example.test", ownerEmail: "owner@example.test" }); }
      return json({ available: true, emailEnabled: true, emailTo: null, ownerEmail: "owner@example.test" });
    }));
    render(<ToastProvider><OwnerAlertSettings /></ToastProvider>);
    expect(await screen.findByRole("checkbox", { name: "Email me when an order is paid" })).toBeChecked();
    expect(screen.getByText("Leave empty to use owner@example.test.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Send to"), "orders@example.test");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saved).toEqual([{ emailEnabled: true, emailTo: "orders@example.test" }]));
  });

  it("is left out before the backend is ready", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({ available: false, emailEnabled: true, emailTo: null, ownerEmail: null })));
    const fetchMock = vi.mocked(fetch);
    render(<OwnerAlertSettings />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText("New orders")).not.toBeInTheDocument());
  });
});

describe("alert wording", () => {
  it("formats totals and times plainly", () => {
    const now = Date.parse("2026-11-30T12:00:00Z");
    expect(alertTotal({ totalMinor: 123456, currency: "GBP" })).toBe("£1,234.56");
    expect(alertTime("2026-11-30T11:59:40Z", now)).toBe("Just now");
    expect(alertTime("2026-11-30T11:55:00Z", now)).toBe("5 minutes ago");
    expect(alertTime("2026-11-30T09:00:00Z", now)).toBe("3 hours ago");
    expect(alertTime("2026-11-29T12:00:00Z", now)).toBe("yesterday");
    expect(alertTime("2026-11-01T12:00:00Z", now)).toBe("1 Nov");
  });
});
