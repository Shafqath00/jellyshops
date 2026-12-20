"use client";

import { useEffect, useState } from "react";
import type { ManualMethod } from "./api";

const API_URL = process.env.NEXT_PUBLIC_STORE_EDITOR_API_URL ?? "http://localhost:3001";

/** A manual way to pay as a shopper sees it (the shop's own words; never anything private). */
export interface ShopperMethod {
  method: ManualMethod;
  label: string;
  instructions: string;
  feeMinor: number;
  maxOrderMinor: number | null;
}

/**
 * The manual ways to pay this shop has switched on (bank transfer, cash on delivery, pay in store). `null` while asking
 * or when the answer could not be read; an older server has no such route, which reads the same as "none".
 */
export function useShopperMethods(storeId: string | undefined, fetcher: typeof fetch = fetch): ShopperMethod[] | null {
  const [found, setFound] = useState<{ storeId: string; methods: ShopperMethod[] } | null>(null);
  useEffect(() => {
    if (!storeId) return;
    let active = true;
    fetcher(`${API_URL}/api/public/stores/${encodeURIComponent(storeId)}/payment-methods`)
      .then((response) => (response.ok ? response.json() as Promise<{ methods?: unknown }> : null))
      .then((body) => { if (active) setFound({ storeId, methods: Array.isArray(body?.methods) ? body.methods as ShopperMethod[] : [] }); })
      .catch(() => { if (active) setFound({ storeId, methods: [] }); });
    return () => { active = false; };
  }, [storeId, fetcher]);
  return found && found.storeId === storeId ? found.methods : null;
}
