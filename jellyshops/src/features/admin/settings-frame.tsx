"use client";
import { useAdminPathname, useAdminRouter } from "@/features/admin/admin-routing";
import { useState, type ReactNode } from "react";
import { settingsGroupsFor } from "./settings-sections";
import { useAdvancedOptions } from "./advanced-options";
import { SettingsResults, SettingsSearchBox, searchSettings } from "./settings-search";

/** The settings page opened by Settings itself, before the owner picks a topic. */
export const FIRST_SETTINGS_PAGE = "/admin/settings/general";

/** A settings item stays highlighted on its own sub-pages (Site preferences tabs, URL redirects, bulk SEO editor). */
export function isCurrentSetting(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Every settings page sits beside one grouped list. Picking an item changes the page on the right;
 * on smaller screens the list becomes a "Settings page" menu above the page.
 */
export function SettingsFrame({ children }: { children: ReactNode }) {
  const pathname = useAdminPathname();
  const router = useAdminRouter();
  const [advanced] = useAdvancedOptions();
  const groups = settingsGroupsFor(advanced);
  const items = groups.flatMap((group) => group.items);
  const [query, setQuery] = useState("");
  const found = searchSettings(groups, query);
  const firstMatch = found.groups[0]?.items[0]?.href ?? found.topics[0]?.href;
  const current = items.find((item) => isCurrentSetting(pathname, item.href))?.href ?? (pathname === "/admin/settings" ? FIRST_SETTINGS_PAGE : "");

  return <div className="jk-settings">
    <nav className="jk-settings-nav" aria-label="Settings">
      <p className="jk-settings-title">Settings</p>
      <SettingsSearchBox value={query} onChange={setQuery} onSubmit={() => { if (firstMatch) { router.push(firstMatch); setQuery(""); } }} />
      <SettingsResults found={found} query={query} current={current} onPick={() => setQuery("")} />
    </nav>
    <div className="jk-settings-picker">
      <SettingsSearchBox value={query} onChange={setQuery} onSubmit={() => { if (firstMatch) { router.push(firstMatch); setQuery(""); } }} />
      {query ? <div className="jk-settings-phone-results"><SettingsResults found={found} query={query} current={current} onPick={() => setQuery("")} /></div> : <>
      <label htmlFor="settings-picker">Settings page</label>
      <select id="settings-picker" value={current} onChange={(event) => router.push(event.target.value)}>
        {!current && <option value="">Choose a page</option>}
        {groups.map((group) => <optgroup key={group.label} label={group.label}>
          {group.items.map((item) => <option key={item.href} value={item.href}>{item.label}</option>)}
        </optgroup>)}
      </select></>}
    </div>
    <div className="jk-settings-page">{children}</div>
  </div>;
}
