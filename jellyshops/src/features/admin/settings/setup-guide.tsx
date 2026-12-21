"use client";

import { useState } from "react";
import { CheckCircle2, ChevronRight, Circle, ExternalLink } from "lucide-react";
import { storeUrl } from "@jelly/storefront-schema";
import { Button, Card, buttonClass, useToast } from "@/components/admin";
import Link from "@/features/admin/admin-routing";
import { useLaunchStatus, type LaunchStatus } from "@/features/launch/api";
import { GoLiveDialog } from "@/features/launch/go-live-dialog";
import { countryName } from "./delivery-countries";
import type { StoreSettings } from "./use-store-settings";

type Step = { title: string; detail: string; done: boolean; href: string };
const accountLabels = { optional: "Guests and signed-in customers", guest: "Guests only", required: "Sign-in required" };

export function deliverySummary(shop: StoreSettings) {
  const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: shop.currency });
  const amount = (minor: number) => money.format(minor / 100);
  const threshold = shop.freeShippingOverMinor;
  if (!shop.shippingMinor) return "Free delivery in " + countryName(shop.country);
  return threshold ? `${amount(shop.shippingMinor)} · Free from ${amount(threshold)}` : `${amount(shop.shippingMinor)} per order`;
}

export function settingsSummary(shop: StoreSettings, href: string) {
  switch (href) {
    case "/admin/settings/general": return [shop.name, countryName(shop.country), shop.currency].join(" · ");
    case "/admin/settings/shipping": return deliverySummary(shop);
    case "/admin/settings/customer-accounts": return accountLabels[shop.accountMode ?? "optional"];
    case "/admin/settings/taxes": return shop.vatRegistered ? `VAT registered · ${shop.vatRatePercent ?? 20}%` : shop.taxReviewed ? "Not VAT registered" : undefined;
  }
}

export function setupSteps(shop: StoreSettings, status: LaunchStatus): Step[] {
  const done = (id: string) => status.checks.some(check => check.id === id && check.done);
  const tax = !shop.vatAvailable || !shop.setupReviewAvailable || shop.taxReviewed || shop.vatRegistered;
  const shipping = status.checks.find(check => check.id === "shipping");
  const steps: Step[] = [
    { title: "Store details", detail: done("business") ? shop.name : "Add your business address and contact email", done: done("business"), href: "/admin/settings/general" },
    { title: "Payments and taxes", detail: !done("payments") ? "Connect payments" : tax ? "Payments connected" : "Review your VAT settings",
      done: done("payments") && Boolean(tax), href: done("payments") && !tax ? "/admin/settings/taxes" : "/admin/payments" },
  ];
  if (shipping) {
    const reviewed = shipping.done || Boolean(shop.deliveryReviewed);
    steps.push({ title: "Shipping and delivery", detail: (reviewed ? "" : "Review · ") + deliverySummary(shop), done: reviewed, href: shipping.href });
  }
  steps.push(
    { title: "Customer accounts", detail: accountLabels[shop.accountMode ?? "optional"], done: true, href: "/admin/settings/customer-accounts" },
    { title: "Site preferences", detail: done("policies") ? "Shop policies published" : "Review and publish your shop policies",
      done: done("policies"), href: "/admin/settings/preferences/policies" },
  );
  return steps;
}

export function SetupGuide({ shop }: { shop: StoreSettings }) {
  const launch = useLaunchStatus();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const key = "jelly-settings-guide:" + shop.id;
  const [choice, setChoice] = useState<string | null>(() => {
    try { return localStorage.getItem(key); } catch { return null; }
  });
  function toggle(show: boolean) {
    const value = show ? "show" : "hide";
    setChoice(value);
    try { localStorage.setItem(key, value); } catch { /* Keep the current page usable in private browsing. */ }
  }
  const { status, api } = launch;
  if (launch.failed) return <div className="jk-row"><span className="jk-muted">Setup progress is unavailable.</span><Button size="small" onClick={launch.reload}>Try again</Button></div>;
  if (!status || !api) return launch.loading ? <p className="jk-muted" role="status">Checking your shop…</p> : null;
  const live = status.state === "live";
  const steps = setupSteps(shop, status);
  const count = steps.filter(step => step.done).length + Number(live);
  const total = steps.length + 1;
  const next = steps.find(step => !step.done);
  const visible = choice ? choice === "show" : !live;
  const preview = <a className="jk-row jk-row-link" href={storeUrl(shop.slug)} target="_blank" rel="noreferrer">
    {live ? "View shop" : "Preview shop"} <ExternalLink size={14} aria-hidden="true" />
  </a>;

  if (!visible) return <div className="jk-row">
    <Button variant="quiet" size="small" onClick={() => toggle(true)}>Show setup guide</Button>
    {preview}
  </div>;

  return <Card title={live ? "Shop setup" : "Finish setting up your shop"} actions={
    <Button variant="quiet" size="small" onClick={() => toggle(false)}>Hide guide</Button>}>
    <div className="jk-row">
      <progress className="jk-progress" aria-label="Shop setup" max={total} value={count} />
      <span className="jk-muted">{count} of {total} complete</span>
    </div>
    <ul className="jk-list">
      {steps.map(step => <li key={step.title}>
        <Link className="jk-summary-row items-center" href={step.href}>
          <StepTitle done={step.done} title={step.title} detail={step.detail} />
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </li>)}
      <li className="jk-summary-row items-center flex-wrap">
        <StepTitle done={live} title="Preview and launch" detail={live ? "Shop launched" : "Check your storefront before opening"} />
        {preview}
      </li>
    </ul>
    {(next || !live) && <div className="jk-row">
      {next && <Link className={buttonClass("primary")} href={next.href}>Continue setup</Link>}
      {!live && <Button variant={next ? "quiet" : "primary"} onClick={() => setOpen(true)}>Review launch</Button>}
    </div>}
    {open && <GoLiveDialog api={api} status={status} open onClose={() => setOpen(false)}
      onDone={() => { setOpen(false); launch.reload(); toast("Your shop is live"); }} />}
  </Card>;
}

function StepTitle({ done, title, detail }: Omit<Step, "href">) {
  const Icon = done ? CheckCircle2 : Circle;
  return <span className="flex min-w-0 items-center gap-3">
    <Icon size={17} className="shrink-0" aria-hidden="true" />
    <span><span className="sr-only">{done ? "Complete" : "To do"} · </span>
      <span className="jk-strong">{title}</span><span className="jk-cell-sub">{detail}</span>
    </span>
  </span>;
}
