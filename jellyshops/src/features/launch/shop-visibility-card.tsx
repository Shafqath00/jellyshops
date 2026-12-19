"use client";

import { useEffect, useState } from "react";
import { Eye, Lock } from "lucide-react";
import { Card, StatusBadge, buttonClass } from "@/components/admin";
import Link from "@/features/admin/admin-routing";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";
import { useLaunchStatus } from "./api";

/**
 * Who can see the shop right now, in one place on Store designs (Shopify's Private / Public switch). Before Go live
 * only the owner can (visitors see "Opening soon"); once live the shop is open, unless it has a password on.
 * Going live happens on Home, where the checks are; the password lives in Site preferences.
 */
export function ShopVisibilityCard() {
  const { status } = useLaunchStatus();
  const { activeStore, session } = useAuth();
  const storeId = activeStore?.id, token = session?.access_token;
  const [passwordOn, setPasswordOn] = useState<boolean | null>(null);

  useEffect(() => {
    if (!storeId || !token) return;
    let active = true;
    fetch(`${authApiOrigin()}/api/stores/${encodeURIComponent(storeId)}/storefront/access`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.ok ? response.json() : null)
      .then((body: { enabled?: boolean } | null) => { if (active) setPasswordOn(body ? body.enabled === true : null); })
      .catch(() => { if (active) setPasswordOn(null); });
    return () => { active = false; };
  }, [storeId, token]);

  if (!status) return null;
  const live = status.state === "live";
  const state = !live
    ? { tone: "warning" as const, badge: "Private", title: "Only you can see your shop", text: "Visitors see an \u201COpening soon\u201D page. Use View store to look at it yourself.", icon: Lock,
        action: <Link href="/admin" className={buttonClass("primary")}>Finish setup and go live</Link> }
    : passwordOn
      ? { tone: "info" as const, badge: "Live, password protected", title: "Shoppers need your password", text: "Your shop is live, but shoppers see a password page first.", icon: Lock,
          action: <Link href="/admin/settings/preferences/privacy" className={buttonClass("secondary")}>Change password settings</Link> }
      : { tone: "success" as const, badge: "Live", title: "Your shop is open to everyone", text: "Shoppers can browse and buy.", icon: Eye,
          action: <Link href="/admin/settings/preferences/privacy" className={buttonClass("secondary")}>Add a password</Link> };
  return <Card>
    <div className="jk-visibility">
      <state.icon size={20} aria-hidden="true" className="jk-visibility-icon" />
      <div className="jk-visibility-text">
        <h2 className="jk-visibility-title">{state.title} <StatusBadge tone={state.tone}>{state.badge}</StatusBadge></h2>
        <p className="jk-muted">{state.text}</p>
      </div>
      <div className="jk-visibility-action">{state.action}</div>
    </div>
  </Card>;
}
