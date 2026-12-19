"use client";
import { Search, X } from "lucide-react";
import Link from "@/features/admin/admin-routing";
import "./settings-search.css";
import type { SettingsGroup, SettingsLink } from "./settings-sections";

type Found = ReturnType<typeof searchSettings>;

/** Words people type that are not in a page's name or description ("logo" finds Site preferences > Branding). */
const KEYWORDS: Record<string, string> = {
  "/admin/settings/general": "name address email phone time zone currency business details shop address url slug web address",
  "/admin/settings/preferences": "seo google search listing title description",
  "/admin/settings/billing": "subscription trial price invoice pay jellyshop upgrade cancel",
  "/admin/settings/payments": "stripe card cards paypal klarna payout payouts bank money checkout",
  "/admin/settings/shipping": "postage delivery rates free shipping countries courier",
  "/admin/settings/taxes": "tax vat number rate hmrc",
  "/admin/settings/customer-accounts": "login sign in guest checkout accounts",
  "/admin/settings/notifications": "emails order confirmation receipts messages",
  "/admin/settings/profile": "me my name photo password account",
  "/admin/settings/custom-data": "metafields custom fields extra",
  "/admin/settings/developers": "api token tokens theme upload developer",
};

/** Parts of a page that are worth finding on their own (the Site preferences tabs and tools). */
export const SETTINGS_TOPICS: Array<{ label: string; href: string; parent: string; keywords: string }> = [
  { label: "Search listing", href: "/admin/settings/preferences", parent: "Site preferences", keywords: "seo google title description" },
  { label: "Logo, favicon and sharing image", href: "/admin/settings/preferences/branding", parent: "Site preferences", keywords: "branding logo favicon icon social image" },
  { label: "Policies", href: "/admin/settings/preferences/policies", parent: "Site preferences", keywords: "refund returns privacy terms shipping policy legal" },
  { label: "Tracking and analytics", href: "/admin/settings/preferences/tracking", parent: "Site preferences", keywords: "google analytics ga4 tag manager meta pixel facebook" },
  { label: "Store password and cookie banner", href: "/admin/settings/preferences/privacy", parent: "Site preferences", keywords: "password private hide store cookies consent gdpr spam" },
  { label: "URL redirects", href: "/admin/settings/preferences/redirects", parent: "Site preferences", keywords: "redirect old links 301 moved" },
  { label: "Bulk SEO editor", href: "/admin/settings/preferences/seo", parent: "Site preferences", keywords: "seo titles descriptions many products" },
];

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9£]+/).filter(Boolean);

/** True when every word typed starts a word in the text ("pay", "vat num"). */
export function matchesSearch(text: string, query: string) {
  const typed = words(query);
  if (!typed.length) return true;
  const have = words(text);
  return typed.every((word) => have.some((candidate) => candidate.startsWith(word)));
}

const linkText = (item: SettingsLink) => `${item.label} ${item.description} ${KEYWORDS[item.href] ?? ""}`;

/** The settings list cut down to what matches, plus any sub-topics that match. Empty query: everything, no topics. */
export function searchSettings(groups: SettingsGroup[], query: string) {
  if (!query.trim()) return { groups, topics: [] as typeof SETTINGS_TOPICS };
  const shown = groups.map((group) => ({ ...group, items: group.items.filter((item) => matchesSearch(linkText(item), query)) })).filter((group) => group.items.length > 0);
  const hrefs = new Set(groups.flatMap((group) => group.items.map((item) => item.href)));
  const topics = SETTINGS_TOPICS.filter((topic) => hrefs.has("/admin/settings/preferences") && matchesSearch(`${topic.label} ${topic.keywords}`, query));
  return { groups: shown, topics };
}

/** The search box above the settings list. Enter opens the first match. */
export function SettingsSearchBox({ value, onChange, onSubmit }: { value: string; onChange(value: string): void; onSubmit(): void }) {
  return <form role="search" className="jk-settings-search" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
    <Search size={15} aria-hidden="true" />
    <input type="search" aria-label="Search settings" placeholder="Search settings" value={value}
      onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape" && value) { event.preventDefault(); onChange(""); } }} />
    {value && <button type="button" className="jk-settings-search-clear" aria-label="Clear search" onClick={() => onChange("")}><X size={14} aria-hidden="true" /></button>}
  </form>;
}

/**
 * What the search found, as links: matching sub-topics first, then matching pages by group. Used beside the list on
 * wide screens and under the search box on phones. `current` marks the open page; `onPick` clears the search.
 */
export function SettingsResults({ found, query, current, onPick }: { found: Found; query: string; current?: string; onPick?(): void }) {
  if (query && !found.groups.length && !found.topics.length) {
    return <p className="jk-settings-none" role="status">Nothing matches &ldquo;{query}&rdquo;. Try another word, like &ldquo;delivery&rdquo; or &ldquo;logo&rdquo;.</p>;
  }
  return <>
    {found.topics.length > 0 && <div className="jk-settings-group">
      <h2>Inside pages</h2>
      {found.topics.map((topic) => <Link key={topic.href} href={topic.href} className="jk-settings-link is-topic" onClick={onPick}>
        <span>{topic.label}<span className="jk-settings-parent">{topic.parent}</span></span>
      </Link>)}
    </div>}
    {found.groups.map((group) => <div key={group.label} className="jk-settings-group">
      <h2>{group.label}</h2>
      {group.items.map((item) => <Link key={item.href} href={item.href} className="jk-settings-link" aria-current={item.href === current ? "page" : undefined} onClick={onPick}>
        <item.icon size={16} aria-hidden="true" />{item.label}
      </Link>)}
    </div>)}
  </>;
}
