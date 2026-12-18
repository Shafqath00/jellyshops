"use client";

import { useTransition } from "react";
import { ShopStatus } from "@/components/admin/shop-status";

export default function AdminError({ retry }: { retry: () => void }) {
  const [busy, startTransition] = useTransition();
  return <ShopStatus
    title={busy ? "Opening this page" : "We couldn’t open this page"}
    description={busy ? "Loading your shop data…" : "Try again in a moment. If the problem continues, refresh the page."}
    busy={busy}
    onRetry={() => startTransition(retry)}
  />;
}
