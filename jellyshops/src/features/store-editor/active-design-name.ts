"use client";

import { useEffect, useState } from "react";
import type { DesignList, StoreEditorApi } from "./api/client";

/** Sent by the design copies panel whenever it learns the open design's name (after a rename, for example). */
export const DESIGN_NAME_EVENT = "jelly:design-name";

export function announceDesignName(library: DesignList | undefined): void {
  if (library && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DESIGN_NAME_EVENT, { detail: library.activeName }));
}

/**
 * The name of the design open in the editor ("Original design", "Summer sale"…), for the top bar.
 * Undefined while loading, when the backend has no design copies, or when the request fails.
 */
export function useActiveDesignName(api: StoreEditorApi, storeId: string | undefined, generation: number | undefined): string | undefined {
  const [name, setName] = useState<{ storeId: string; value: string }>();
  useEffect(() => {
    if (!storeId || !api.listDesigns) return;
    let live = true;
    api.listDesigns(storeId).then((library) => { if (live) setName({ storeId, value: library.activeName }); }).catch(() => undefined);
    return () => { live = false; };
  }, [api, storeId, generation]);
  useEffect(() => {
    if (!storeId) return;
    const listener = (event: Event) => {
      const value = (event as CustomEvent<unknown>).detail;
      if (typeof value === "string" && value.trim()) setName({ storeId, value });
    };
    window.addEventListener(DESIGN_NAME_EVENT, listener);
    return () => window.removeEventListener(DESIGN_NAME_EVENT, listener);
  }, [storeId]);
  return name && name.storeId === storeId ? name.value : undefined;
}
