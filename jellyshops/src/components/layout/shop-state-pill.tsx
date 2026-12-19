"use client";
import Link from "@/features/admin/admin-routing";
import { useLaunchStatus, type LaunchStatus } from "@/features/launch/api";

const WORDS: Record<LaunchStatus["state"], { label: string; title: string }> = {
  "setting-up": { label: "Setting up", title: "Your shop is not open to shoppers yet. See what's left on Home." },
  ready: { label: "Ready to launch", title: "Everything needed is done. Go live from Home." },
  live: { label: "Live", title: "Your shop is open to shoppers." },
};

/**
 * Where the shop is on its way to opening, shown at the top of every admin page (like Shopify's "Not ready to sell").
 * Clicking it opens Home, where the setup steps and Go live are. Shows nothing while loading or if the check fails.
 */
export function ShopStatePill() {
  const { status } = useLaunchStatus();
  if (!status) return null;
  const words = WORDS[status.state];
  return <Link href="/admin" className="admin-state-pill" data-state={status.state} title={words.title} aria-label={`Shop status: ${words.label}`}>
    <span className="admin-state-dot" aria-hidden="true" />
    <span className="admin-state-label">{words.label}</span>
  </Link>;
}
