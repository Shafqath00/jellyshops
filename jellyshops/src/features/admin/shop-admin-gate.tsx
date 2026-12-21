"use client";

import { ShopStatus } from "@/components/admin/shop-status";
import { DashboardSkeleton } from "@/components/admin/loading";
import { Fragment, useEffect, type ReactNode } from "react";
import { BillingNotices } from "@/features/billing/billing-notices";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { toShopAdmin, useShopSlug } from "./admin-routing";

/**
 * Admin pages for one shop (`/admin/s/<shop>/...`). The shop comes from the address: the merchant must be a member,
 * and the active store follows the address. A shop the merchant can't open looks the same whether it exists or not.
 * The backend still checks access on every request; this only decides what to draw.
 */
export function ShopAdminGate({ children }: { children: ReactNode }) {
  const shop = useShopSlug();
  const { stores, activeStore, setActiveStoreId, merchantStatus } = useAuth();
  const match = stores.find((store) => store.slug === shop);

  useEffect(() => {
    if (match && activeStore?.id !== match.id) setActiveStoreId(match.id);
  }, [activeStore?.id, match, setActiveStoreId]);

  if (merchantStatus !== "ready") return <AdminLoading />;
  if (!match) return <NoShopAccess />;
  if (activeStore?.id !== match.id) return <AdminLoading />;
  // A fresh tree per shop, so nothing from the last shop's pages carries over.
  return <Fragment key={match.id}><BillingNotices />{children}</Fragment>;
}

function AdminLoading() {
  return <DashboardSkeleton />;
}

/** "You don't have access to this shop": never says whether the shop exists. */
export function NoShopAccess() {
  const { session, stores, signOut } = useAuth();
  const email = session?.user.email;
  const switchAccount = async () => {
    const next = typeof window === "undefined" ? "/admin" : window.location.pathname + window.location.search;
    await signOut();
    window.location.assign(`/login?next=${encodeURIComponent(next)}`);
  };
  return (
    <ShopStatus title="You don't have access to this shop"
      description={<>{email && <>You&apos;re signed in as <strong>{email}</strong>. </>}Ask the shop owner to invite you, or sign in with another account.</>}>
        <div className="jk-row">
          <button type="button" className="jk-button jk-button-primary" onClick={switchAccount}>Switch account</button>
        </div>
        {stores.length > 0 && <div className="jk-stack-sm">
          <h2 className="jk-subtitle">Your shops</h2>
          <ul className="jk-rows">{stores.map((store) => <li key={store.id} className="jk-rows-item"><a href={toShopAdmin(store.slug, "/admin")}>{store.name}</a></li>)}</ul>
        </div>}
    </ShopStatus>
  );
}

/**
 * `/admin` with no shop, and old addresses like `/admin/orders`: open the shop the merchant last used (the first one
 * otherwise), keeping the rest of the address.
 */
export function OpenLastShop({ path }: { path: string }) {
  const { activeStore, merchantStatus } = useAuth();
  useEffect(() => {
    if (merchantStatus !== "ready" || !activeStore) return;
    const search = typeof window === "undefined" ? "" : window.location.search + window.location.hash;
    window.location.replace(toShopAdmin(activeStore.slug, `${path}${search}`));
  }, [activeStore, merchantStatus, path]);
  return <AdminLoading />;
}
