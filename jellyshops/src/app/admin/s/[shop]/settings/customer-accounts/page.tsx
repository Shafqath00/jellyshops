"use client";

import Link from "@/features/admin/admin-routing";
import { useState } from "react";
import { AdminPage, Banner, Card, ResourceForm, useToast } from "@/components/admin";
import { SettingsSkeleton } from "@/components/admin/loading";
import { useStoreSettings } from "@/features/admin/settings/use-store-settings";
import type { AccountMode } from "@/lib/domain";

const choices = [
  ["optional", "Guests and signed-in customers", "Customers can sign in to see orders and saved addresses, or check out as guests."],
  ["guest", "Guests only", "Hide sign-in and registration. Customers can still track orders through their private order links."],
  ["required", "Signed-in customers only", "Anyone can browse and fill a bag. Customers must sign in or create an account before checkout."],
] as const;

export default function CustomerAccountsPage() {
  const { settings, error, reload, save } = useStoreSettings();
  const toast = useToast();
  const [draft, setDraft] = useState<{ id: string; mode: AccountMode }>();
  const saved = settings?.accountMode ?? "optional";
  const mode = draft && draft.id === settings?.id ? draft.mode : saved;
  return <AdminPage title="Customer accounts" width="narrow"
    description="Choose how customers sign in and place orders.">
    {error ? <Banner tone="critical" title="Could not load settings" action={<button className="jk-button" onClick={reload}>Try again</button>}>{error}</Banner>
      : !settings ? <SettingsSkeleton groups={[3]} label="Loading customer accounts" />
      : <ResourceForm dirty={mode !== saved} onDiscard={() => setDraft(undefined)} onSubmit={async () => {
        await save({ accountMode: mode });
        setDraft(undefined);
        toast("Customer accounts saved");
      }}>
        <Card title="Who can check out?">
          <div role="radiogroup" aria-label="Who can check out?" className="jk-stack-sm">
            {choices.map(([value, label, help]) => <label key={value} className="jk-check">
              <input type="radio" name="accountMode" checked={mode === value} aria-label={label} aria-describedby={value + "-help"}
                onChange={() => setDraft({ id: settings.id, mode: value })} />
              <span><strong>{label}</strong>{value === "optional" && <span className="jk-muted"> · Recommended</span>}
                <span className="jk-muted block" id={value + "-help"}>{help}</span>
              </span>
            </label>)}
          </div>
          {mode === "guest" && saved !== mode && <Banner tone="info">Existing customers will lose access to their accounts until you turn sign-in back on. Their records and orders will be kept.</Banner>}
        </Card>
        <p className="jk-muted">Manage individual accounts in <Link className="jk-row-link underline" href="/admin/customers">Customers</Link>.</p>
      </ResourceForm>}
  </AdminPage>;
}
