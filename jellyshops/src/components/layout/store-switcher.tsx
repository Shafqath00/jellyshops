"use client";
import Link from "@/features/admin/admin-routing";
import { useEffect, useId, useMemo, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronsUpDown, LoaderCircle, Plus, Search, Settings } from "lucide-react";
import type { MerchantStore } from "@/features/auth/providers/auth-provider";
import { storeStatus, type StoreStatus } from "@/features/admin/store-status";
import { storeInitial } from "./account-menu";
import { RailTooltip } from "./admin-nav";

/** Above this many stores the menu gets a search box. */
export const STORE_SEARCH_FROM = 6;

function StatusPill({ status }: { status: StoreStatus }) {
  return <span className={`admin-store-status jk-tone-${status.tone}`}>{status.label}</span>;
}

function StoreAvatar({ store, status, size = "md" }: { store: MerchantStore; status?: StoreStatus | null; size?: "md" | "sm" }) {
  return <span className="admin-store-avatar" data-size={size} aria-hidden="true">
    {storeInitial(store.name)}
    {status?.prominent && <span className={`admin-store-avatar-dot jk-tone-${status.tone}`} />}
  </span>;
}

/**
 * The active store, always on show at the top of the sidebar: its initial, name and plan status. The menu lists the
 * person's stores (search from six), switches between them, and offers "Create new store" and the store's settings.
 * `compact` is the icon rail: avatar only, with the name in a tooltip and the menu opening to the side.
 */
export function StoreSwitcher({ store, stores, onSwitch, compact = false, onNavigate }: {
  store: MerchantStore;
  stores: MerchantStore[];
  onSwitch: (storeId: string) => void;
  compact?: boolean;
  onNavigate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const searchId = useId();
  const status = storeStatus(store.billing);
  // Switching ends when the active store becomes the one asked for (or after a while, if the switch was cancelled).
  const switching = pending && pending !== store.id ? stores.find((item) => item.id === pending) ?? null : null;
  useEffect(() => {
    if (!switching) return;
    const timer = window.setTimeout(() => setPending(null), 8000);
    return () => window.clearTimeout(timer);
  }, [switching]);

  const others = useMemo(() => {
    const words = query.trim().toLowerCase();
    return stores.filter((item) => item.id !== store.id && (!words || item.name.toLowerCase().includes(words) || item.slug.includes(words)));
  }, [query, store.id, stores]);
  const searchable = stores.length >= STORE_SEARCH_FROM;

  const choose = (item: MerchantStore) => {
    if (item.id === store.id) return;
    setPending(item.id);
    onNavigate?.();
    onSwitch(item.id);
  };

  const label = switching ? `Opening ${switching.name}…` : `Store: ${store.name}${status ? ` (${status.label})` : ""}. Switch or create a store`;
  const trigger = <DropdownMenu.Trigger asChild>
    <button type="button" className="admin-store-switch" data-compact={compact || undefined} aria-label={label} aria-busy={switching ? true : undefined}>
      {switching ? <span className="admin-store-avatar" aria-hidden="true"><LoaderCircle size={16} className="admin-spin" /></span> : <StoreAvatar store={store} status={compact ? status : null} />}
      {!compact && <span className="admin-store-switch-text">
        <span className="admin-store-switch-name">{switching ? `Opening ${switching.name}…` : store.name}</span>
        {!switching && status?.prominent && <StatusPill status={status} />}
      </span>}
      {!compact && <ChevronsUpDown size={16} aria-hidden="true" className="admin-store-switch-chevron" />}
    </button>
  </DropdownMenu.Trigger>;

  return <DropdownMenu.Root open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery(""); }} modal={false}>
    {compact ? <RailTooltip label={store.name} hint={status?.prominent ? status.label : undefined}>{trigger}</RailTooltip> : trigger}
    <DropdownMenu.Portal>
      <DropdownMenu.Content className="admin-rail-flyout admin-store-menu" side={compact ? "right" : "bottom"} align="start" sideOffset={compact ? 10 : 6} collisionPadding={8}>
        <DropdownMenu.Label className="admin-rail-flyout-label">Current store</DropdownMenu.Label>
        <DropdownMenu.Item className="admin-store-option is-active" aria-current="true" onSelect={() => setOpen(false)}>
          <StoreAvatar store={store} size="sm" />
          <span className="admin-store-option-text"><span className="admin-store-option-name">{store.name}</span>{status && <StatusPill status={status} />}</span>
          <Check size={16} aria-hidden="true" className="admin-store-option-check" />
        </DropdownMenu.Item>

        {stores.length > 1 && <>
          <DropdownMenu.Separator className="admin-rail-flyout-separator" />
          <DropdownMenu.Label className="admin-rail-flyout-label">Switch to</DropdownMenu.Label>
          {searchable && <div className="admin-store-search">
            <Search size={14} aria-hidden="true" />
            <label htmlFor={searchId} className="sr-only">Find a store</label>
            <input id={searchId} type="search" placeholder="Find a store" value={query} autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
              // Typing goes to the box; only the arrows and Escape reach the menu.
              onKeyDown={(event) => { if (!["ArrowDown", "ArrowUp", "Escape", "Tab"].includes(event.key)) event.stopPropagation(); }} />
          </div>}
          <div className="admin-store-list">
            {others.map((item) => {
              const itemStatus = storeStatus(item.billing);
              return <DropdownMenu.Item key={item.id} className="admin-store-option" onSelect={() => choose(item)}>
                <StoreAvatar store={item} size="sm" />
                <span className="admin-store-option-text"><span className="admin-store-option-name">{item.name}</span>{itemStatus && <StatusPill status={itemStatus} />}</span>
              </DropdownMenu.Item>;
            })}
            {others.length === 0 && <p className="admin-store-empty">No store matches “{query.trim()}”.</p>}
          </div>
        </>}

        <DropdownMenu.Separator className="admin-rail-flyout-separator" />
        <DropdownMenu.Item asChild>
          <Link href="/admin/stores/new" className="admin-rail-flyout-item" onClick={onNavigate}><Plus size={16} aria-hidden="true" />Create new store</Link>
        </DropdownMenu.Item>
        <DropdownMenu.Item asChild>
          <Link href="/admin/settings" className="admin-rail-flyout-item" onClick={onNavigate}><Settings size={16} aria-hidden="true" />Store settings</Link>
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>;
}
