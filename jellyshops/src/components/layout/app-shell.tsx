"use client";
import Link, { toShopAdmin, useAdminPathname, useAdminRouter } from "@/features/admin/admin-routing";
import { useEffect, useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { ExternalLink, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { AdminNav, RailTooltip } from "./admin-nav";
import { AdminSearch } from "./admin-search";
import { AccountMenu } from "./account-menu";
import { OrderAlertsBell } from "./order-alerts-bell";
import { StoreSwitcher } from "./store-switcher";
import type { MerchantStore } from "@/features/auth/providers/auth-provider";
import { AdminThemeToggle } from "./admin-theme-toggle";
import { BrandLogo } from "./brand-logo";
import { LiveLogo } from "./live-logo";
import { ShopStatePill } from "./shop-state-pill";
import { SidebarProvider, shortcutLabel, useSidebar } from "./sidebar-state";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ToastProvider } from "@/components/admin/toast";
import { FeatureGuide, GuideButton } from "@/features/admin/guide/feature-guide";

type Store = MerchantStore;

/** Admin pages shown full screen, outside the admin frame. */
const FOCUS_PAGES = new Set(["/admin/stores/new"]);

/**
 * Admin frame (Jelly look): sidebar on the stone page and a rounded canvas whose header row holds page search and
 * store actions. The sidebar is full or an icon rail (Ctrl/Cmd+B, remembered) from 1280px, a rail that can open
 * over the page from 768px, and a drawer below that (sidebar-state.tsx). Styles: app/admin/admin-shell.css.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { activeStore: store, stores, session, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useAdminRouter();
  const pathname = useAdminPathname();
  useEffect(() => {
    document.documentElement.classList.add("admin-ui");
    return () => document.documentElement.classList.remove("admin-ui");
  }, []);
  if (!store) return null;
  // Focused pages (creating a store) are drawn on their own, without the sidebar and top bar.
  if (FOCUS_PAGES.has(pathname)) return <ToastProvider>{children}</ToastProvider>;
  // Each shop has its own admin address: switching opens that shop's admin home.
  // Each shop has its own admin address. Switching only navigates there: the shop gate makes the active store follow
  // the address (and remembers it), so the store and the page never disagree. Changing the active store first made
  // the gate snap it back to the old address's store before the navigation landed. The editor can still hold the
  // switch for unsaved work through the same event the auth provider sends.
  const switchStore = (storeId: string) => {
    const target = stores.find((item) => item.id === storeId);
    if (!target) return;
    const go = () => router.push(toShopAdmin(target.slug, "/admin"));
    const event = new CustomEvent("jelly:before-store-change", { cancelable: true, detail: { commit: go } });
    if (window.dispatchEvent(event)) go();
  };
  return <ToastProvider><Tooltip.Provider delayDuration={250} skipDelayDuration={150}>
    <SidebarProvider onPhoneToggle={() => setMenuOpen(true)}>
      <ShellFrame store={store} stores={stores} switchStore={switchStore} menuOpen={menuOpen} setMenuOpen={setMenuOpen}
        topbarEnd={<>
          <ShopStatePill />
          <GuideButton />
          <OrderAlertsBell />
          <AdminThemeToggle className="admin-topbar-button" />
          <Link href="/admin/online-store/view" className="admin-topbar-button" aria-label="View store" title="View store"><ExternalLink size={16} aria-hidden="true" /><span className="admin-topbar-label">View store</span></Link>
          <AccountMenu storeSlug={store.slug} email={session?.user.email ?? undefined} onSignOut={() => { void signOut(); }} />
        </>}>{children}</ShellFrame>
    </SidebarProvider>
  </Tooltip.Provider></ToastProvider>;
}

function ShellFrame({ store, stores, switchStore, menuOpen, setMenuOpen, topbarEnd, children }: {
  store: Store; stores: Store[]; switchStore: (id: string) => void; menuOpen: boolean; setMenuOpen: (open: boolean) => void;
  topbarEnd: React.ReactNode; children: React.ReactNode;
}) {
  const { mode, overlay, toggle, closeOverlay } = useSidebar();
  const { session } = useAuth();
  const guideKey = `jelly-tour:v1:${session?.user.id}:${store.id}`;
  const pathname = useAdminPathname();
  const rail = mode === "rail";
  // Transitions start after the first paint, so a remembered rail never animates in on load.
  const [ready, setReady] = useState(false);
  useEffect(() => { const frame = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(frame); }, []);
  // Changing page closes the drawer and the tablet overlay.
  useEffect(() => { setMenuOpen(false); closeOverlay(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleLabel = rail ? "Expand sidebar" : "Collapse sidebar";
  const toggleButton = <RailTooltip label={toggleLabel} hint={shortcutLabel()}>
    <button type="button" className="admin-sidebar-toggle" aria-label={toggleLabel} aria-expanded={!rail} aria-controls="admin-sidebar" onClick={toggle}>
      {rail ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
    </button>
  </RailTooltip>;

  return <div className="admin-shell" data-sidebar={mode} data-overlay={overlay || undefined} data-ready={ready || undefined}>
    <aside id="admin-sidebar" className="admin-sidebar" aria-label="Sidebar">
      <div className="admin-sidebar-head">
        {rail
          ? <RailTooltip label="Home"><Link href="/admin" className="admin-brand admin-sidebar-brand" aria-label="Jellyshop home"><BrandLogo height={30} variant="icon" /></Link></RailTooltip>
          : <Link href="/admin" className="admin-brand admin-sidebar-brand" aria-label="Jellyshop home"><LiveLogo /></Link>}
        {toggleButton}
      </div>
      <div className="admin-sidebar-store"><StoreSwitcher store={store} stores={stores} onSwitch={switchStore} compact={rail} /></div>
      <AdminNav rail={rail} />
    </aside>
    {overlay && <button type="button" className="admin-sidebar-backdrop" aria-label="Close sidebar" tabIndex={-1} onClick={closeOverlay} />}
    <div className="admin-workspace">
      <header className="admin-topbar">
        <div className="admin-topbar-start">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild><button type="button" aria-label="Open navigation" className="admin-topbar-button admin-menu-button"><Menu size={20} /></button></SheetTrigger>
            <SheetContent side="left" className="admin-drawer">
              <SheetTitle className="admin-drawer-head">
                <BrandLogo height={36} variant="adaptive" />
                <span className="sr-only">Jellyshop</span>
              </SheetTitle>
              <SheetDescription className="sr-only">Find a page in your store admin.</SheetDescription>
              <div className="admin-sidebar-store"><StoreSwitcher store={store} stores={stores} onSwitch={switchStore} onNavigate={() => setMenuOpen(false)} /></div>
              <AdminNav onNavigate={() => setMenuOpen(false)} />
            </SheetContent>
          </Sheet>
          <Link href="/admin" className="admin-brand admin-brand-compact" aria-label="Jellyshop home">
            <BrandLogo className="admin-brand-name" height={32} variant="adaptive" />
            <BrandLogo className="admin-brand-icon" height={32} variant="icon" />
          </Link>
          <div className="admin-topbar-store"><StoreSwitcher store={store} stores={stores} onSwitch={switchStore} compact /></div>
        </div>
        <div className="admin-topbar-center"><AdminSearch /></div>
        <div className="admin-topbar-end">{topbarEnd}</div>
      </header>
      <FeatureGuide key={guideKey} storageKey={guideKey} />
      <main className="admin-content">{children}</main>
    </div>
  </div>;
}
