"use client";

import { adminPagePath } from "@/features/admin/admin-paths";
import { DashboardSkeleton } from "@/components/admin/loading";
import { useEffect } from "react";
import Link, { useAdminRouter as useRouter } from "@/features/admin/admin-routing";
import { ShopStatus } from "@/components/admin/shop-status";
import { usePathname } from "next/navigation";
import { useAuth } from "@/features/auth/providers/auth-provider";

/**
 * Where to come back to after signing in. On the admin host the browser shows "/orders" for what the app calls
 * "/admin/orders" (see features/admin/admin-routing.tsx); sign-in only returns to /admin and /s/ addresses.
 */
export function adminReturnPath(pathname: string): string {
  if (pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/s/")) return pathname;
  return pathname === "/" ? "/admin" : `/admin${pathname}`;
}

export function AdminAuthGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const { configured, loading, merchantLoading, merchantStatus, merchantError, refreshMerchant, session, stores } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (configured && !loading && !session) {
      router.replace(`/login?next=${encodeURIComponent(adminReturnPath(pathname))}`);
    }

    if (
      configured &&
      session &&
      !merchantLoading &&
      merchantStatus === "ready" &&
      stores.length === 0
    ) {
      router.replace("/onboarding");
    }
  }, [
    configured,
    loading,
    merchantLoading,
    merchantStatus,
    pathname,
    router,
    session,
    stores.length,
  ]);

  if (!configured) {
    return <main><ShopStatus fullPage title="Merchant sign-in is unavailable"
      description="Set up the public Supabase URL and anonymous key to open the merchant studio.">
      <Link href="/" className="jk-button jk-button-primary">Back to Jellyshop</Link>
    </ShopStatus></main>;
  }

  if (session && (merchantStatus === "error" || (merchantLoading && merchantError !== null))) {
    return <main><ShopStatus fullPage busy={merchantLoading}
      title={merchantLoading ? "Reconnecting to your stores" : "Could not load your stores"}
      description={merchantLoading ? "Checking the connection again…" : "Check your internet connection and retry. If you’re already online, try again in a moment."}
      onRetry={() => { void refreshMerchant().catch(() => {}); }}
    /></main>;
  }

  if (loading || merchantLoading || !session || stores.length === 0) {
    return <main><DashboardSkeleton shell path={adminPagePath(adminReturnPath(pathname))} /></main>;
  }

  return <>{children}</>;
}
