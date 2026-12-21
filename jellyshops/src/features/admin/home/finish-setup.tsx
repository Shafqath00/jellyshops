"use client";
import { useState } from "react";
import Link from "@/features/admin/admin-routing";
import { ArrowRight, BadgePercent, Building2, CreditCard, FileText, Package, PackageX, Truck, Wallet, type LucideIcon } from "lucide-react";
import { buttonClass } from "@/components/admin";
import type { LaunchCheck } from "@/features/launch/api";
import "./home.css";

const LOOK: Record<LaunchCheck["id"], { icon: LucideIcon; tone: string }> = {
  samples: { icon: PackageX, tone: "peach" },
  payments: { icon: CreditCard, tone: "blue" },
  plan: { icon: Wallet, tone: "violet" },
  products: { icon: Package, tone: "lime" },
  policies: { icon: FileText, tone: "pink" },
  business: { icon: Building2, tone: "mint" },
  shipping: { icon: Truck, tone: "peach" },
  offers: { icon: BadgePercent, tone: "violet" },
};

/** The checks still worth doing, most important first (needed to take orders, then the rest), at most four. */
export function openChecks(checks: LaunchCheck[], limit = 4): LaunchCheck[] {
  return checks.filter((check) => !check.done).sort((a, b) => Number(b.blocking) - Number(a.blocking)).slice(0, limit);
}

/**
 * "Finish setting up" for a shop that is already open: one picture card per thing left, each with one sentence and
 * one button (Shopify's Home cards). Nothing is drawn once everything is done.
 */
export function FinishSetup({ checks }: { checks: LaunchCheck[] }) {
  const [expanded, setExpanded] = useState(false);
  const open = openChecks(checks, expanded ? checks.length : 4);
  const left = checks.filter((check) => !check.done).length;
  if (!open.length) return null;
  return <section className="jk-finish" aria-labelledby="jk-finish-title">
    <div className="jk-finish-head">
      <h2 id="jk-finish-title" className="jk-section-title">Finish setting up</h2>
      <p>{left === 1 ? "One thing left" : `${left} things left`}. Each takes a few minutes.</p>
    </div>
    <ul className="jk-finish-grid" data-count={Math.min(open.length, 4)}>{open.map((check) => {
      const look = LOOK[check.id] ?? LOOK.products;
      return <li key={check.id} className="jk-finish-card">
        <span className={`jk-finish-icon is-${look.tone}`} aria-hidden="true"><look.icon size={22} /></span>
        <h3>{check.label}</h3>
        <p>{check.why}</p>
        <Link href={check.href} className={buttonClass("secondary")}>{check.action}<ArrowRight size={14} aria-hidden="true" /></Link>
      </li>;
    })}</ul>
    {left > 4 && <div><button type="button" className={buttonClass("secondary")} aria-expanded={expanded}
      onClick={() => setExpanded(value => !value)}>{expanded ? "Show fewer tasks" : `Show all ${left} tasks`}</button></div>}
  </section>;
}

/** Instead of zero figures and empty charts: what will show here, and a nudge to share the shop. */
export function FirstSaleCard({ shopUrl }: { shopUrl: string }) {
  return <section className="jk-card jk-first-sale" aria-labelledby="jk-first-sale-title">
    <span className="jk-finish-icon is-lime" aria-hidden="true"><Wallet size={22} /></span>
    <div>
      <h2 id="jk-first-sale-title">Your sales will show here</h2>
      <p>After your first order you&rsquo;ll see sales, orders and your average order, day by day. Share your shop link to get there.</p>
    </div>
    <a href={shopUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>View your shop<ArrowRight size={14} aria-hidden="true" /></a>
  </section>;
}
