"use client";
import { useMemo } from "react";
import type { BrandKitDocument, BrandSlotValue, KitDefinition } from "@jelly/storefront-schema";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";

/** Mirrors backend/src/brand-kit/service.ts (StoredBrandKit). */
export interface BrandKitState {
  available: boolean;
  themeId: string | null;
  kit: KitDefinition | null;
  document: BrandKitDocument;
  revision: number;
  /** Required slots still empty, as slot ids. */
  missing: string[];
}

export class BrandKitRequestError extends Error {
  constructor(message: string, public status: number, public code?: string, public issues: Array<{ path: string; message: string }> = []) { super(message); }
}

export interface BrandKitApi {
  get(): Promise<BrandKitState>;
  /** Saves every slot given; a slot left out is cleared. Returns the new state. */
  save(revision: number, slots: Record<string, BrandSlotValue>): Promise<BrandKitState>;
}

export function createBrandKitApi(origin: string, storeId: string, token: string, fetcher: typeof fetch = fetch): BrandKitApi {
  const url = `${origin}/api/stores/${encodeURIComponent(storeId)}/brand-kit`;
  const auth = { Authorization: `Bearer ${token}` };
  async function read(response: Response): Promise<BrandKitState> {
    const body = await response.json().catch(() => ({})) as BrandKitState & { error?: { message?: string; code?: string; issues?: Array<{ path: string; message: string }> } };
    if (!response.ok) throw new BrandKitRequestError(body.error?.message ?? "Something went wrong. Check your connection and try again.", response.status, body.error?.code, body.error?.issues);
    return body;
  }
  return {
    get: () => fetcher(url, { headers: auth }).then(read),
    save: (revision, slots) => fetcher(url, { method: "PUT", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ revision, slots }) }).then(read),
  };
}

export function useBrandKitApi(): BrandKitApi | null {
  const { activeStore, session } = useAuth();
  const storeId = activeStore?.id, token = session?.access_token;
  return useMemo(() => storeId && token ? createBrandKitApi(authApiOrigin(), storeId, token) : null, [storeId, token]);
}
