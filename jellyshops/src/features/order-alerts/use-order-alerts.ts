"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";

/** One paid order in the admin's bell (backend `GET /api/stores/:id/order-alerts`). */
export interface OrderAlert {
  orderId: string; number: string; totalMinor: number; currency: string; customerName: string | null;
  createdAt: string; seen: boolean;
  /** Bank transfer, cash on delivery or pay in store: placed but not paid yet. */
  awaitingPayment?: boolean;
}
export interface OrderAlertState { alerts: OrderAlert[]; unseen: number }

/** How often the bell asks for new orders while the admin tab is open and in view. */
export const ORDER_ALERT_POLL_MS = 60_000;

/**
 * The bell's data for the active shop: the newest paid orders and how many nobody has opened yet. Asks again every
 * minute while the tab is in view, and when the tab comes back into view. Calls `onNew` for each order that was paid
 * after the first load (never for the orders already there), so the admin can show a message.
 * The state is null while loading, when the backend isn't ready, or when this person can't see orders.
 */
export function useOrderAlerts(onNew?: (alert: OrderAlert) => void) {
  const { activeStore, session } = useAuth();
  const storeId = activeStore?.id;
  const token = session?.access_token;
  const [loaded, setLoaded] = useState<{ storeId: string; state: OrderAlertState } | null>(null);
  const known = useRef<{ storeId: string; ids: Set<string> } | null>(null);
  const onNewRef = useRef(onNew);
  useEffect(() => { onNewRef.current = onNew; }, [onNew]);
  const endpoint = storeId ? `${authApiOrigin()}/api/stores/${encodeURIComponent(storeId)}/order-alerts` : "";

  useEffect(() => {
    if (!storeId || !token || !endpoint) return;
    let active = true;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        if (!response.ok) return;
        const body = await response.json() as { available?: boolean; alerts?: OrderAlert[]; unseen?: number };
        if (!active || !body.available) return;
        const alerts = Array.isArray(body.alerts) ? body.alerts : [];
        const previous = known.current?.storeId === storeId ? known.current.ids : null;
        if (previous) for (const alert of alerts) if (!alert.seen && !previous.has(alert.orderId)) onNewRef.current?.(alert);
        known.current = { storeId, ids: new Set([...(previous ?? []), ...alerts.map((alert) => alert.orderId)]) };
        setLoaded({ storeId, state: { alerts, unseen: Number(body.unseen ?? 0) } });
      } catch {
        // Offline or the server is busy: try again on the next round.
      }
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, ORDER_ALERT_POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [endpoint, storeId, token]);

  /** The bell was opened: nothing is unread any more (the dots stay until the next check). */
  const markSeen = useCallback(() => {
    if (!endpoint || !token || !storeId) return;
    setLoaded((current) => current && current.storeId === storeId ? { storeId, state: { ...current.state, unseen: 0 } } : current);
    void fetch(`${endpoint}/seen`, { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
  }, [endpoint, storeId, token]);

  return { state: loaded && loaded.storeId === storeId ? loaded.state : null, markSeen };
}

export function alertTotal(alert: Pick<OrderAlert, "totalMinor" | "currency">): string {
  try { return new Intl.NumberFormat("en-GB", { style: "currency", currency: alert.currency || "GBP" }).format(alert.totalMinor / 100); }
  catch { return (alert.totalMinor / 100).toFixed(2); }
}

/** "Just now", "5 minutes ago", "3 hours ago", "2 days ago", then the date. */
export function alertTime(iso: string, now = Date.now()): string {
  const when = new Date(iso).getTime();
  if (!Number.isFinite(when)) return "";
  const minutes = Math.round((now - when) / 60_000);
  if (minutes < 1) return "Just now";
  const words = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
  if (minutes < 60) return words.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return words.format(-hours, "hour");
  const days = Math.round(hours / 24);
  if (days < 7) return words.format(-days, "day");
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(when));
}
