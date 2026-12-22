"use client";
import { MascotLoader } from "@/features/mascot/mascot-loader";
import { useEffect, useState } from "react";
import { AdminPage, Banner } from "@/components/admin";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";
import { shopPreviewAddress } from "@/features/launch/shop-preview";
import { useAdminRouter } from "@/features/admin/admin-routing";

/**
 * "View your shop" from anywhere in the admin. Before the shop goes live visitors see "Opening soon", so this asks
 * for a preview link first and then opens the shop in this tab. A shop that has never published has nothing to show
 * yet, so its owner sees the design in the designer instead.
 */
export default function ViewShopPage() {
  const { activeStore, session } = useAuth();
  const [failed, setFailed] = useState(false);
  const router = useAdminRouter();
  const storeId = activeStore?.id, slug = activeStore?.slug, token = session?.access_token;
  useEffect(() => {
    if (!storeId || !slug || !token) return;
    let cancelled = false;
    shopPreviewAddress({ apiOrigin: authApiOrigin(), storeId, slug, token, here: window.location.href })
      .then(({ address, published }) => {
        if (cancelled) return;
        if (published) window.location.replace(address);
        else router.replace("/admin/online-store/editor");
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [storeId, slug, token, router]);
  return <AdminPage width="narrow" title="Opening your shop" back={{ href: "/admin", label: "Home" }}>
    {failed ? <Banner tone="critical">Couldn&apos;t open your shop. Check your connection and try again.</Banner> : <MascotLoader label="Opening your shop" className="py-16" />}
  </AdminPage>;
}
