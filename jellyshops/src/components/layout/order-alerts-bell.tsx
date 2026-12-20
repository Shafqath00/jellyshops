"use client";
import Link, { useAdminRouter } from "@/features/admin/admin-routing";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { useToast } from "@/components/admin/toast";
import { alertTime, alertTotal, useOrderAlerts, type OrderAlert } from "@/features/order-alerts/use-order-alerts";

const countLabel = (count: number) => (count > 99 ? "99+" : String(count));

/**
 * New-order bell in the admin top bar: a count of paid orders nobody has opened yet, the newest ones in a menu, and
 * a short message when an order is paid while the admin is open. Opening the menu marks them read. Hidden when the
 * backend isn't ready or this person can't see orders.
 */
export function OrderAlertsBell() {
  const toast = useToast();
  const router = useAdminRouter();
  const announce = useCallback((alert: OrderAlert) => {
    toast(`New order ${alert.number} · ${alertTotal(alert)}`, { action: { label: "Open", onAction: () => router.push(`/admin/orders/${encodeURIComponent(alert.orderId)}`) } });
  }, [router, toast]);
  const { state, markSeen } = useOrderAlerts(announce);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => { document.removeEventListener("keydown", close); document.removeEventListener("pointerdown", close); };
  }, [open]);

  if (!state) return null;
  const unread = state.unseen;
  const label = unread ? `New orders: ${unread} unread` : "New orders";
  const toggle = () => {
    if (!open && unread) markSeen();
    setOpen((value) => !value);
  };

  return <div className="admin-account admin-alerts" ref={ref}>
    <button type="button" className="admin-topbar-button admin-alerts-trigger" aria-expanded={open} aria-controls={id} aria-label={label} title={label} onClick={toggle}>
      <Bell size={17} aria-hidden="true" />
      {unread > 0 && <span className="admin-alerts-count" aria-hidden="true">{countLabel(unread)}</span>}
    </button>
    {open && <div className="admin-account-menu admin-alerts-menu" id={id} role="region" aria-label="New orders">
      <div className="admin-alerts-head"><strong>New orders</strong><Link href="/admin/orders" onClick={() => setOpen(false)}>View all</Link></div>
      {state.alerts.length === 0
        ? <p className="admin-alerts-empty">No new orders yet. When someone orders, you&apos;ll see it here and get an email.</p>
        : <ul className="admin-alerts-list">{state.alerts.map((alert) => <li key={alert.orderId}>
          <Link href={`/admin/orders/${encodeURIComponent(alert.orderId)}`} className="admin-account-item admin-alerts-item" aria-label={[`Order ${alert.number}`, alert.seen ? "" : "new", alert.customerName, alertTime(alert.createdAt), alertTotal(alert)].filter(Boolean).join(", ")} onClick={() => setOpen(false)}>
            <span className="admin-alerts-dot" data-unread={!alert.seen || undefined} aria-hidden="true" />
            <span className="admin-alerts-text">
              <strong>Order {alert.number}</strong>
              <span>{[alert.customerName, alert.awaitingPayment ? "Awaiting payment" : "", alertTime(alert.createdAt)].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="admin-alerts-total">{alertTotal(alert)}</span>
          </Link>
        </li>)}</ul>}
      <Link href="/admin/settings/notifications" className="admin-alerts-settings" onClick={() => setOpen(false)}>Email settings for new orders</Link>
    </div>}
  </div>;
}
