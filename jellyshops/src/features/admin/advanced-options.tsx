"use client";
import { useCallback, useSyncExternalStore } from "react";

/**
 * "Show advanced options everywhere": one preference for the whole admin, off by default. It only reveals things:
 * the advanced menu entries (bulk import, extra fields, developer access) and every collapsed "More options" group.
 * Nothing is ever hidden from people who need it, and every page stays reachable by its address.
 * Kept in this browser (localStorage), so it follows the person on this device rather than the shop.
 */
export const ADVANCED_OPTIONS_KEY = "jelly-admin-advanced";
const EVENT = "jelly:advanced-options";

function read(): boolean {
  try { return window.localStorage.getItem(ADVANCED_OPTIONS_KEY) === "1"; } catch { return false; }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onChange); };
}

export function useAdvancedOptions(): [boolean, (next: boolean) => void] {
  const advanced = useSyncExternalStore(subscribe, read, () => false);
  const set = useCallback((next: boolean) => {
    try { if (next) window.localStorage.setItem(ADVANCED_OPTIONS_KEY, "1"); else window.localStorage.removeItem(ADVANCED_OPTIONS_KEY); } catch { /* private mode: the choice lasts until reload */ }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [advanced, set];
}

/** Keeps the items an everyday merchant needs; the advanced ones only when the preference is on. */
export function everyday<T extends { advanced?: boolean }>(items: T[], advanced: boolean): T[] {
  return advanced ? items : items.filter((item) => !item.advanced);
}
