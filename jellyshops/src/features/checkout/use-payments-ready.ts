"use client";

import { useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_STORE_EDITOR_API_URL ?? "http://localhost:3001";

/**
 * Can this shop take card payments? Asked once when checkout opens, so a shopper learns before typing their details
 * rather than at the payment step. `null` while asking or when the answer could not be read (the checkout then works
 * as before and the payment step still has the final say).
 */
export function usePaymentsReady(storeId: string | undefined, fetcher: typeof fetch = fetch): boolean | null {
  const [ready, setReady] = useState<{ storeId: string; value: boolean } | null>(null);
  useEffect(() => {
    if (!storeId) return;
    let active = true;
    fetcher(`${API_URL}/api/public/stores/${encodeURIComponent(storeId)}/payments-ready`)
      .then((response) => (response.ok ? response.json() as Promise<{ ready?: unknown }> : null))
      .then((body) => { if (active && body && typeof body.ready === "boolean") setReady({ storeId, value: body.ready }); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [storeId, fetcher]);
  return ready && ready.storeId === storeId ? ready.value : null;
}
