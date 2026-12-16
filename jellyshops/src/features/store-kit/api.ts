"use client";
import { useMemo } from "react";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";

/** Types mirror backend/src/store-kit/installer.ts. */
export interface SampleCounts { products: number; collections: number; pages: number; reviews: number; photos: number }
export interface StoreKitStatus {
  available: boolean;
  packs: Array<{ themeId: string; products: number; collections: number; pages: number; photos: number }>;
  currentThemeId: string | null;
  samples: SampleCounts;
  installedFrom: string[];
}
export interface InstallResult { themeId: string; done: boolean; added: SampleCounts; problems: string[] }

export class StoreKitRequestError extends Error { constructor(message: string, public status: number, public code?: string) { super(message); } }

export interface StoreKitApi {
  status(): Promise<StoreKitStatus>;
  /** Adds a design's sample content, calling again until it has all gone in. `onProgress` sees the running totals. */
  install(themeId: string, onProgress?: (added: SampleCounts) => void): Promise<InstallResult>;
  archiveSamples(): Promise<{ products: number; reviews: number }>;
}

const ZERO: SampleCounts = { products: 0, collections: 0, pages: 0, reviews: 0, photos: 0 };
/** A run stops after about 25 seconds; 20 runs is far more than any pack needs. */
const MAX_RUNS = 20;

export function createStoreKitApi(origin: string, storeId: string, token: string, fetcher: typeof fetch = fetch): StoreKitApi {
  const base = `${origin}/api/stores/${encodeURIComponent(storeId)}/store-kit`;
  const auth = { Authorization: `Bearer ${token}` };
  async function read<T>(response: Response): Promise<T> {
    const body = await response.json().catch(() => ({})) as T & { error?: { message?: string; code?: string } };
    if (!response.ok) throw new StoreKitRequestError(body.error?.message ?? "Something went wrong. Check your connection and try again.", response.status, body.error?.code);
    return body;
  }
  const post = <T,>(path: string, body?: unknown) => fetcher(base + path, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }).then((response) => read<T>(response));
  return {
    status: () => fetcher(base, { headers: auth }).then((response) => read<StoreKitStatus>(response)),
    async install(themeId, onProgress) {
      const total: SampleCounts = { ...ZERO };
      const problems: string[] = [];
      for (let run = 0; run < MAX_RUNS; run += 1) {
        const result = await post<InstallResult>("/install", { themeId });
        for (const key of Object.keys(total) as Array<keyof SampleCounts>) total[key] += result.added[key] ?? 0;
        for (const problem of result.problems) if (!problems.includes(problem)) problems.push(problem);
        onProgress?.({ ...total });
        if (result.done) return { themeId, done: true, added: total, problems };
      }
      return { themeId, done: false, added: total, problems };
    },
    archiveSamples: () => post<{ products: number; reviews: number }>("/archive-samples"),
  };
}

export function useStoreKitApi(): StoreKitApi | null {
  const { activeStore, session } = useAuth();
  const storeId = activeStore?.id, token = session?.access_token;
  return useMemo(() => storeId && token ? createStoreKitApi(authApiOrigin(), storeId, token) : null, [storeId, token]);
}

/** "24 products, 6 collections and 27 photos" (zeros left out). */
export function describeSamples(counts: Partial<SampleCounts>): string {
  const parts = ([["products", "product"], ["collections", "collection"], ["pages", "page"], ["reviews", "review"], ["photos", "photo"]] as const)
    .filter(([key]) => (counts[key] ?? 0) > 0)
    .map(([key, one]) => `${counts[key]} ${counts[key] === 1 ? one : key}`);
  if (parts.length <= 1) return parts[0] ?? "nothing";
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
