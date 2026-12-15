"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProductDraft } from "../draft";

/** An unfinished product kept in this browser, so closing the tab loses nothing. */
export interface DraftBackup { draft: ProductDraft; step: number; savedAt: string }

const keyFor = (storeId: string) => `jelly-product-draft:${storeId}`;

export function readDraftBackup(storeId: string | undefined): DraftBackup | null {
  if (!storeId || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(keyFor(storeId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DraftBackup;
    return parsed && typeof parsed.draft?.title === "string" && Number.isInteger(parsed.step) ? parsed : null;
  } catch { return null; }
}

/**
 * Keeps the product being added in localStorage while it has unsaved changes, and offers it back
 * when the page opens again. Cleared once the product is saved or the merchant starts fresh.
 */
export function useDraftBackup({ storeId, draft, step, active }: { storeId?: string; draft: ProductDraft; step: number; active: boolean }) {
  const [offer, setOffer] = useState<DraftBackup | null>(() => readDraftBackup(storeId));

  useEffect(() => {
    if (!storeId || !active) return;
    const timer = window.setTimeout(() => {
      try { window.localStorage.setItem(keyFor(storeId), JSON.stringify({ draft, step, savedAt: new Date().toISOString() } satisfies DraftBackup)); }
      catch { /* storage full or blocked: the product is still on screen */ }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [storeId, draft, step, active]);

  const clear = useCallback(() => {
    setOffer(null);
    if (storeId) try { window.localStorage.removeItem(keyFor(storeId)); } catch { /* ignore */ }
  }, [storeId]);

  return { offer, dismissOffer: () => setOffer(null), clear };
}
