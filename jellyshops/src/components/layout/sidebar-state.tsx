"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";

/**
 * Admin sidebar layout. Three screen bands:
 * - desktop (1280px and up): full sidebar or icon rail, the owner's choice, remembered on this device;
 * - tablet (768-1279px): icon rail; expanding it lays the full sidebar over the page until closed;
 * - phone (below 768px): no sidebar, a drawer opened from the top bar.
 * The shell only renders in the browser (after sign-in), so the saved choice is read before the first paint.
 */
export const SIDEBAR_STORAGE_KEY = "jelly-admin-sidebar";
export type SidebarBand = "desktop" | "tablet" | "phone";
export type SidebarMode = "full" | "rail" | "drawer";

const QUERIES: Record<Exclude<SidebarBand, "phone">, string> = { desktop: "(min-width: 1280px)", tablet: "(min-width: 768px)" };

function readBand(): SidebarBand {
  if (typeof window === "undefined" || !window.matchMedia) return "desktop";
  if (window.matchMedia(QUERIES.desktop).matches) return "desktop";
  return window.matchMedia(QUERIES.tablet).matches ? "tablet" : "phone";
}
function subscribeBand(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const lists = Object.values(QUERIES).map((query) => window.matchMedia(query));
  lists.forEach((list) => list.addEventListener("change", onChange));
  return () => lists.forEach((list) => list.removeEventListener("change", onChange));
}

export function readSidebarCollapsed(): boolean {
  try { return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "collapsed"; } catch { return false; }
}

/** Mode for a band: pure, so it can be tested on its own. */
export function sidebarMode(band: SidebarBand, collapsed: boolean, overlayOpen: boolean): SidebarMode {
  if (band === "phone") return "drawer";
  if (band === "tablet") return overlayOpen ? "full" : "rail";
  return collapsed ? "rail" : "full";
}

/** Ctrl/Cmd+B, but never while typing (Ctrl+B is bold in text editors). */
export function isSidebarShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return false;
  if (event.key.toLowerCase() !== "b") return false;
  const target = event.target as HTMLElement | null;
  return !(target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)));
}

type SidebarState = {
  band: SidebarBand;
  mode: SidebarMode;
  /** True while the tablet overlay is open. */
  overlay: boolean;
  toggle: () => void;
  closeOverlay: () => void;
};

const SidebarContext = createContext<SidebarState | null>(null);

export function SidebarProvider({ children, onPhoneToggle }: { children: React.ReactNode; onPhoneToggle?: () => void }) {
  const band = useSyncExternalStore(subscribeBand, readBand, () => "desktop" as SidebarBand);
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  const [overlayRequested, setOverlay] = useState(false);
  // The overlay only exists on tablets; turning the screen to another band drops it.
  const overlay = band === "tablet" && overlayRequested;
  const mode = sidebarMode(band, collapsed, overlay);

  const toggle = useCallback(() => {
    if (band === "phone") { onPhoneToggle?.(); return; }
    if (band === "tablet") { setOverlay((open) => !open); return; }
    setCollapsed((value) => {
      const next = !value;
      try { window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "collapsed" : "expanded"); } catch { /* the choice still applies until reload */ }
      return next;
    });
  }, [band, onPhoneToggle]);
  const closeOverlay = useCallback(() => setOverlay(false), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isSidebarShortcut(event)) { event.preventDefault(); toggle(); }
      else if (event.key === "Escape" && overlay) setOverlay(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggle, overlay]);

  const value = useMemo(() => ({ band, mode, overlay, toggle, closeOverlay }), [band, mode, overlay, toggle, closeOverlay]);
  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

const fallback: SidebarState = { band: "desktop", mode: "full", overlay: false, toggle: () => {}, closeOverlay: () => {} };
/** Outside the provider (tests, the drawer) the sidebar is simply full. */
export function useSidebar(): SidebarState {
  return useContext(SidebarContext) ?? fallback;
}

export function shortcutLabel(): string {
  if (typeof navigator === "undefined") return "Ctrl B";
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘ B" : "Ctrl B";
}
