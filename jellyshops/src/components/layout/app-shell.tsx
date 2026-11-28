"use client";
import Link, { toShopAdmin, useAdminPathname, useAdminRouter } from "@/features/admin/admin-routing";
import { useEffect, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Check, ExternalLink, Menu, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { AdminNav, RailTooltip } from "./admin-nav";
import { AdminSearch } from "./admin-search";
import { AccountMenu, storeInitial } from "./account-menu";
import { AdminThemeToggle } from "./admin-theme-toggle";
import { BrandLogo } from "./brand-logo";
import { SidebarProvider, shortcutLabel, useSidebar } from "./sidebar-state";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ToastProvider } from "@/components/admin/toast";
import { storeUrl } from "@jelly/storefront-schema";

type Store = { id: string; name: string; slug: string };

/**
 * Admin frame (Jelly look): sidebar on the stone page and a rounded canvas whose header row holds page search and
 * store actions. The sidebar is full or an icon rail (Ctrl/Cmd+B, remembered) from 1280px, a rail that can open
 * over the page from 768px, and a drawer below that (sidebar-state.tsx). Styles: app/admin/admin-shell.css.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { activeStore: store, stores, setActiveStoreId, session, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useAdminRouter();
  useEffect(() => {
    document.documentElement.classList.add("admin-ui");
    return () => document.documentElement.classList.remove("admin-ui");
  }, []);
  if (!store) return null;
  // Each shop has its own admin address: switching opens that shop's admin home.
  const switchStore = (storeId: string) => {
    const target = stores.find((item) => item.id === storeId);
    if (target) setActiveStoreId(storeId, () => router.push(toShopAdmin(target.slug, "/admin")));
  };
  return <ToastProvider><Tooltip.Provider delayDuration={250} skipDelayDuration={150}>
    <SidebarProvider onPhoneToggle={() => setMenuOpen(true)}>
      <ShellFrame store={store} stores={stores} switchStore={switchStore} menuOpen={menuOpen} setMenuOpen={setMenuOpen}
        topbarEnd={<>
          <AdminThemeToggle className="admin-topbar-button" />
          <Link href={storeUrl(store.slug)} className="admin-topbar-button" aria-label="View store" title="View store"><ExternalLink size={16} aria-hidden="true" /><span className="admin-topbar-label">View store</span></Link>
          <AccountMenu storeName={store.name} storeSlug={store.slug} email={session?.user.email ?? undefined} onSignOut={() => { void signOut(); }} />
        </>}>{children}</ShellFrame>
    </SidebarProvider>
  </Tooltip.Provider></ToastProvider>;
}

function ShellFrame({ store, stores, switchStore, menuOpen, setMenuOpen, topbarEnd, children }: {
  store: Store; stores: Store[]; switchStore: (id: string) => void; menuOpen: boolean; setMenuOpen: (open: boolean) => void;
  topbarEnd: React.ReactNode; children: React.ReactNode;
}) {
  const { mode, overlay, toggle, closeOverlay } = useSidebar();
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
          : <Link href="/admin" className="admin-brand admin-sidebar-brand" aria-label="Jellyshop home"><BrandLogo height={36} variant="adaptive" /></Link>}
        {toggleButton}
      </div>
      <AdminNav rail={rail} />
      {rail ? <RailStoreMenu store={store} stores={stores} switchStore={switchStore} /> : <StoreCard store={store} stores={stores} switchStore={switchStore} />}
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
              <AdminNav onNavigate={() => setMenuOpen(false)} />
              <StoreCard store={store} stores={stores} switchStore={switchStore} onNavigate={() => setMenuOpen(false)} />
            </SheetContent>
          </Sheet>
          <Link href="/admin" className="admin-brand admin-brand-compact" aria-label="Jellyshop home">
            <BrandLogo className="admin-brand-name" height={32} variant="adaptive" />
            <BrandLogo className="admin-brand-icon" height={32} variant="icon" />
          </Link>
        </div>
        <div className="admin-topbar-center"><AdminSearch /></div>
        <div className="admin-topbar-end">{topbarEnd}</div>
      </header>
      <main className="admin-content">{children}</main>
    </div>
  </div>;
}

function StoreCard({ store, stores, switchStore, onNavigate }: { store: Store; stores: Store[]; switchStore: (id: string) => void; onNavigate?: () => void }) {
  return <div className="admin-sidebar-footer"><div className="admin-store-card">
    <span className="admin-avatar" aria-hidden="true">{storeInitial(store.name)}</span>
    {stores.length > 1 ? <label className="min-w-0 flex-1"><span className="admin-store-card-label">Active store</span>
      <select aria-label="Switch store" value={store.id} onChange={(event) => switchStore(event.target.value)}>{stores.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> :
      <div><span className="admin-store-card-label">Active store</span><span className="admin-store-card-name">{store.name}</span></div>}
  </div><Link href="/admin/stores/new" className="admin-add-store" onClick={onNavigate}><Plus size={14} aria-hidden="true" />Add another store</Link></div>;
}

/** Rail version of the store card: the store's avatar, opening a menu to switch stores or add one. */
function RailStoreMenu({ store, stores, switchStore }: { store: Store; stores: Store[]; switchStore: (id: string) => void }) {
  return <div className="admin-sidebar-footer admin-rail-store">
    <DropdownMenu.Root modal={false}>
      <RailTooltip label={store.name}>
        <DropdownMenu.Trigger asChild>
          <button type="button" className="admin-rail-avatar" aria-label={`Active store: ${store.name}. Switch store`}>
            <span className="admin-avatar" aria-hidden="true">{storeInitial(store.name)}</span>
          </button>
        </DropdownMenu.Trigger>
      </RailTooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="right" align="end" sideOffset={10} className="admin-rail-flyout">
          <DropdownMenu.Label className="admin-rail-flyout-label">Stores</DropdownMenu.Label>
          {stores.map((item) => <DropdownMenu.Item key={item.id} className={`admin-rail-flyout-item ${item.id === store.id ? "is-active" : ""}`}
            onSelect={() => { if (item.id !== store.id) switchStore(item.id); }} aria-current={item.id === store.id ? "true" : undefined}>
            <span className="min-w-0 flex-1 truncate">{item.name}</span>{item.id === store.id && <Check size={14} aria-hidden="true" />}
          </DropdownMenu.Item>)}
          <DropdownMenu.Separator className="admin-rail-flyout-separator" />
          <DropdownMenu.Item asChild><Link href="/admin/stores/new" className="admin-rail-flyout-item"><Plus size={14} aria-hidden="true" />Add another store</Link></DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  </div>;
}
