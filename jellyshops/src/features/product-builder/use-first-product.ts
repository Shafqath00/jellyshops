"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { createStoreEditorApi } from "@/features/store-editor/api/client";

const API_URL = process.env.NEXT_PUBLIC_STORE_EDITOR_API_URL ?? "http://localhost:3001";

/**
 * Whether the shop has none of its own products yet ("yes"), has some ("no"), or this is not known yet ("loading").
 * Sample products and archived ones do not count. If the list cannot be read the answer is "no": the one-page editor
 * is the safe choice, it does everything the steps do.
 */
export function useFirstProduct(): "loading" | "yes" | "no" {
  const { session, activeStore } = useAuth();
  const token = session?.access_token;
  const storeId = activeStore?.id;
  const api = useMemo(() => token ? createStoreEditorApi({ baseUrl: API_URL, token }) : null, [token]);
  const [answer, setAnswer] = useState<{ storeId: string; first: boolean } | null>(null);

  useEffect(() => {
    if (!api || !storeId) return;
    let active = true;
    api.listProducts(storeId)
      .then((page) => { if (active) setAnswer({ storeId, first: !page.nodes.some((product) => product.status !== "ARCHIVED" && !product.sampleOf) && !page.nextCursor }); })
      .catch(() => { if (active) setAnswer({ storeId, first: false }); });
    return () => { active = false; };
  }, [api, storeId]);

  if (!answer || answer.storeId !== storeId) return "loading";
  return answer.first ? "yes" : "no";
}
