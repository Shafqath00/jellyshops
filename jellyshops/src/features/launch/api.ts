"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";

/** Mirrors backend/src/launch (LaunchCheck, LaunchStatus, GoLiveResult). */
export interface LaunchCheck {
  id: "samples" | "payments" | "plan" | "products" | "policies" | "business" | "shipping" | "offers";
  label: string;
  why: string;
  href: string;
  action: string;
  done: boolean;
  blocking: boolean;
}
export interface LaunchStatus { state: "setting-up" | "ready" | "live"; launchedAt: string | null; checks: LaunchCheck[]; ready: boolean }
export interface GoLiveResult { state: "live"; launchedAt: string; pagesPublished: number; pagesToWrite: string[]; samplesArchived: number; passwordSwitchedOff: boolean }

export class LaunchRequestError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

export interface LaunchApi {
  status(): Promise<LaunchStatus>;
  /** `samples` must be given while sample products are for sale: "archive" takes them off sale, "keep" leaves them. */
  goLive(input: { samples?: "archive" | "keep" }): Promise<GoLiveResult>;
}

export function createLaunchApi(origin: string, storeId: string, token: string, fetcher: typeof fetch = fetch): LaunchApi {
  const base = `${origin}/api/stores/${encodeURIComponent(storeId)}/launch`;
  const auth = { Authorization: `Bearer ${token}` };
  async function read<T>(response: Response): Promise<T> {
    const body = await response.json().catch(() => ({})) as T & { error?: { message?: string; code?: string } };
    if (!response.ok) throw new LaunchRequestError(body.error?.message ?? "Something went wrong. Check your connection and try again.", response.status, body.error?.code);
    return body;
  }
  return {
    status: () => fetcher(`${base}/checks`, { headers: auth }).then((response) => read<LaunchStatus>(response)),
    goLive: (input) => fetcher(base, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(input) }).then((response) => read<GoLiveResult>(response)),
  };
}

export function useLaunchApi(): LaunchApi | null {
  const { activeStore, session } = useAuth();
  const storeId = activeStore?.id, token = session?.access_token;
  return useMemo(() => storeId && token ? createLaunchApi(authApiOrigin(), storeId, token) : null, [storeId, token]);
}

/** Checks that must be done before Go live opens the shop: without them shoppers cannot buy (samples need an answer). */
export const REQUIRED_CHECKS: ReadonlyArray<LaunchCheck["id"]> = ["samples", "plan", "payments"];
export const isRequired = (check: LaunchCheck) => REQUIRED_CHECKS.includes(check.id);

const LAUNCH_CHANGED = "jelly:launch-changed";
/** Tell every `useLaunchStatus` on the page to load again (after Go live, or a step that changes a check). */
export function announceLaunchChange() { window.dispatchEvent(new Event(LAUNCH_CHANGED)); }

/** The shop's launch checks, loaded once per store; `reload` after something changes (for example after Go live). */
export function useLaunchStatus() {
  const api = useLaunchApi();
  const [state, setState] = useState<{ api: LaunchApi | null; status: LaunchStatus | null; failed: boolean }>({ api: null, status: null, failed: false });
  const latestRef = useRef(api);
  useEffect(() => { latestRef.current = api; }, [api]);
  const reload = useCallback(() => {
    if (!api) return;
    // A late reply for a shop the owner has since left must not replace the current shop's answer.
    api.status().then(
      (status) => { if (latestRef.current === api) setState({ api, status, failed: false }); },
      () => { if (latestRef.current === api) setState({ api, status: null, failed: true }); });
  }, [api]);
  useEffect(() => { reload(); }, [reload]);
  // Other parts of the admin (the top bar's shop state) reload when one of them changes the launch state.
  useEffect(() => {
    window.addEventListener(LAUNCH_CHANGED, reload);
    return () => window.removeEventListener(LAUNCH_CHANGED, reload);
  }, [reload]);
  const current = state.api === api ? state : { status: null, failed: false };
  return { api, status: current.status, failed: current.failed, loading: Boolean(api) && !current.status && !current.failed, reload };
}
