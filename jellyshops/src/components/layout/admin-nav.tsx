"use client";
import Link, { useAdminPathname, useAdminRouter } from "@/features/admin/admin-routing";
import { useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Tooltip from "@radix-ui/react-tooltip";
import { CreditCard, FileText, Home, Inbox, Percent, Settings, Store, Tag, Users, type LucideIcon } from "lucide-react";
import { SETTINGS_GROUPS } from "@/features/admin/settings-sections";
import { everyday, useAdvancedOptions } from "@/features/admin/advanced-options";

export type AdminDestination = { label: string; href: string; /** Shown only with "Show advanced options". */ advanced?: boolean };
export type AdminNavGroup = AdminDestination & { icon: LucideIcon; section?: string; children?: AdminDestination[] };

/** Every admin page the sidebar and the page search know about, in menu order. */
export const ADMIN_NAV: AdminNavGroup[] = [
  { label: "Home", href: "/admin", icon: Home },
  { label: "Orders", href: "/admin/orders", icon: Inbox, section: "Sell" },
  { label: "Products", href: "/admin/products", icon: Tag, children: [
    { label: "All products", href: "/admin/products" }, { label: "Collections", href: "/admin/products/collections" }, { label: "Inventory", href: "/admin/products/inventory" }, { label: "Reviews", href: "/admin/products/reviews" }, { label: "Import", href: "/admin/products/import", advanced: true }, { label: "Add photos in bulk", href: "/admin/products/photos", advanced: true },
  ] },
  { label: "Customers", href: "/admin/customers", icon: Users, children: [
    { label: "All customers", href: "/admin/customers" }, { label: "Messages", href: "/admin/customers/messages" },
  ] },
  { label: "Discounts", href: "/admin/discounts", icon: Percent },
  { label: "Content", href: "/admin/content/pages", icon: FileText, section: "Manage", children: [
    { label: "Pages", href: "/admin/content/pages" }, { label: "Blog posts", href: "/admin/content/blogs" }, { label: "Files", href: "/admin/content/files" }, { label: "Navigation", href: "/admin/content/menus" }, { label: "Custom content", href: "/admin/content/metaobjects", advanced: true },
  ] },
  { label: "Payments", href: "/admin/payments", icon: CreditCard },
  { label: "Online Store", href: "/admin/online-store", icon: Store, section: "Sales channels", children: [
    { label: "Store designs", href: "/admin/online-store" },
  ] },
];
export const ADMIN_SETTINGS: AdminNavGroup = { label: "Settings", href: "/admin/settings", icon: Settings };

/** Flat list for the page search: each child page, with the group it belongs to. */
export function adminDestinations(advanced = false) {
  const pages = [...ADMIN_NAV, ADMIN_SETTINGS].flatMap((group) => group.children
    ? everyday(group.children, advanced).map((child) => ({ ...child, group: group.label, icon: group.icon }))
    : [{ label: group.label, href: group.href, group: "", icon: group.icon }]);
  // Settings pages too, so "site preferences" or "billing" finds them from anywhere.
  const settings = everyday(SETTINGS_GROUPS.flatMap((group) => group.items), advanced)
    .filter((item) => !pages.some((page) => page.href === item.href))
    .map((item) => ({ label: item.label, href: item.href, group: "Settings", icon: ADMIN_SETTINGS.icon }));
  return [...pages, ...settings];
}

function isWithin(pathname: string, href: string) {
  return href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

/** The child page that best matches the address (longest match wins, so /admin/products/123 is "All products"). */
function activeChild(pathname: string, children: AdminDestination[]) {
  return children.filter((child) => isWithin(pathname, child.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/** Colour of each group's icon tile, in the Jelly style (one colour per area). */
const NAV_TONES: Record<string, string> = {
  "/admin": "lime", "/admin/orders": "blue", "/admin/products": "peach", "/admin/customers": "pink",
  "/admin/content/pages": "violet", "/admin/payments": "mint", "/admin/online-store": "lime", "/admin/settings": "neutral",
};

function NavIcon({ group }: { group: AdminNavGroup }) {
  return <span className="admin-nav-icon" data-tone={NAV_TONES[group.href] ?? "neutral"} aria-hidden="true"><group.icon size={15} /></span>;
}

/** Name shown beside the icon in rail mode (hover and keyboard focus). */
export function RailTooltip({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <Tooltip.Root>
    <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
    <Tooltip.Portal><Tooltip.Content side="right" sideOffset={10} className="admin-rail-tooltip">
      {label}{hint && <kbd>{hint}</kbd>}
    </Tooltip.Content></Tooltip.Portal>
  </Tooltip.Root>;
}

/**
 * Rail item with sub-pages: hovering (mouse) or pressing Enter, Space or the down arrow opens a menu beside it.
 * A mouse click on the icon itself goes to the group's main page, as the full sidebar does.
 */
function RailFlyout({ group, childHref, active, onNavigate }: { group: AdminNavGroup; childHref?: string; active: boolean; onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const router = useAdminRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pointer = useRef("");
  const hold = () => clearTimeout(timer.current);
  const later = (next: boolean, ms: number) => { hold(); timer.current = setTimeout(() => setOpen(next), ms); };
  const onEnter = (event: React.PointerEvent) => { if (event.pointerType === "mouse") later(true, 80); };
  const onLeave = (event: React.PointerEvent) => { if (event.pointerType === "mouse") later(false, 160); };
  return <DropdownMenu.Root open={open} onOpenChange={(next) => { hold(); setOpen(next); }} modal={false}>
    <DropdownMenu.Trigger asChild>
      <button type="button" aria-label={group.label} aria-current={active ? "page" : undefined}
        className={`admin-nav-link admin-rail-trigger ${active ? "is-open" : ""}`}
        onPointerEnter={onEnter} onPointerLeave={onLeave}
        onPointerDown={(event) => { pointer.current = event.pointerType; if (event.pointerType === "mouse") event.preventDefault(); }}
        onClick={(event) => {
          // A mouse click goes to the page; touch and keyboard open the menu (handled by the menu itself).
          if (pointer.current === "mouse" && event.detail > 0) { hold(); setOpen(false); onNavigate?.(); router.push(group.href); }
          pointer.current = "";
        }}>
        <NavIcon group={group} /><span className="admin-nav-label">{group.label}</span>
      </button>
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content side="right" align="start" sideOffset={10} className="admin-rail-flyout"
        onPointerEnter={hold} onPointerLeave={onLeave} onCloseAutoFocus={(event) => { if (pointer.current === "mouse") event.preventDefault(); }}>
        <DropdownMenu.Label className="admin-rail-flyout-label">{group.label}</DropdownMenu.Label>
        {group.children!.map((child) => <DropdownMenu.Item key={child.href} asChild>
          <Link href={child.href} onClick={onNavigate} aria-current={child.href === childHref ? "page" : undefined}
            className={`admin-rail-flyout-item ${child.href === childHref ? "is-active" : ""}`}>{child.label}</Link>
        </DropdownMenu.Item>)}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>;
}

/**
 * Sidebar navigation. Full: icon and name, and a group shows its pages only while you are inside it, so the
 * menu stays short and the open group always says where you are. Rail (`rail`): icons only, names in tooltips,
 * sub-pages in a menu beside the icon, section headings become thin dividers.
 */
export function AdminNav({ onNavigate, rail = false }: { onNavigate?: () => void; rail?: boolean }) {
  const pathname = useAdminPathname();
  const [advanced] = useAdvancedOptions();
  const item = (rawGroup: AdminNavGroup) => {
    const group = rawGroup.children ? { ...rawGroup, children: everyday(rawGroup.children, advanced) } : rawGroup;
    const childHref = group.children ? activeChild(pathname, group.children) : undefined;
    const open = Boolean(childHref) || (group.children ? isWithin(pathname, group.href) : false);
    const exact = !group.children && isWithin(pathname, group.href);
    const link = <Link href={group.href} onClick={onNavigate} aria-current={exact ? "page" : undefined} aria-label={rail ? group.label : undefined}
      className={`admin-nav-link ${exact ? "is-active" : ""} ${open ? "is-open" : ""}`}>
      <NavIcon group={group} /><span className="admin-nav-label">{group.label}</span>
    </Link>;
    return <li key={group.href}>
      {group.section && <p className="admin-nav-section"><span className="admin-nav-label">{group.section}</span></p>}
      {rail
        ? group.children ? <RailFlyout group={group} childHref={childHref} active={open} onNavigate={onNavigate} /> : <RailTooltip label={group.label}>{link}</RailTooltip>
        : link}
      {!rail && open && group.children && <ul className="admin-nav-children" aria-label={group.label}>
        {group.children.map((child) => <li key={child.href}>
          <Link href={child.href} onClick={onNavigate} aria-current={child.href === childHref ? "page" : undefined}
            className={`admin-nav-link admin-nav-child ${child.href === childHref ? "is-active" : ""}`}>{child.label}</Link>
        </li>)}
      </ul>}
    </li>;
  };
  return <nav aria-label="Merchant navigation" className="admin-sidebar-scroll">
    <ul className="admin-navigation">{ADMIN_NAV.map(item)}</ul>
    <ul className="admin-navigation admin-sidebar-footer">{item(ADMIN_SETTINGS)}</ul>
  </nav>;
}
