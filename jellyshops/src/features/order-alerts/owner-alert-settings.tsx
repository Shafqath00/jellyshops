"use client";
import { LoadingMascot } from "@/features/mascot/mascot-loader";
import { useEffect, useState } from "react";
import { Banner, Button, Card, Field, SkeletonBlock, useToast } from "@/components/admin";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";

interface Settings { available: boolean; emailEnabled: boolean; emailTo: string | null; ownerEmail: string | null }

/**
 * Settings > Order emails: whether the owner is emailed when an order is paid, and where to. Empty address = the
 * owner's sign-in email. Hidden until the backend has the alert tables.
 */
export function OwnerAlertSettings() {
  const { session, activeStore } = useAuth();
  const token = session?.access_token;
  const storeId = activeStore?.id;
  const toast = useToast();
  const [loaded, setLoaded] = useState<{ storeId: string; settings: Settings } | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [emailTo, setEmailTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const endpoint = storeId ? `${authApiOrigin()}/api/stores/${encodeURIComponent(storeId)}/order-alerts/settings` : "";

  useEffect(() => {
    if (!token || !storeId || !endpoint) return;
    let active = true;
    void fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => (response.ok ? response.json() as Promise<Settings> : null))
      .then((settings) => {
        if (!active || !settings) return;
        setLoaded({ storeId, settings });
        setEnabled(settings.emailEnabled);
        setEmailTo(settings.emailTo ?? "");
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [endpoint, storeId, token]);

  const settings = loaded && loaded.storeId === storeId ? loaded.settings : null;
  if (settings && !settings.available) return null;

  async function save() {
    if (!token || !storeId) return;
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch(endpoint, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ emailEnabled: enabled, emailTo: emailTo.trim() || null }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body?.error?.message === "string" ? body.error.message : "Could not save. Try again.");
      setLoaded({ storeId, settings: body as Settings });
      toast("New-order email settings saved");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const fallback = settings?.ownerEmail ?? "your sign-in email";
  return <form className="jk-form" onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <Card title="New orders" description="We email you as soon as an order is paid. New orders also show on the bell at the top of the admin." actions={settings ? <Button type="submit" variant="primary" disabled={busy}>Save</Button> : undefined}>
      {problem && <Banner tone="critical" onDismiss={() => setProblem("")}>{problem}</Banner>}
      {settings ? <div className="jk-stack-sm">
        <label className="jk-row"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /><span>Email me when an order is paid</span></label>
        <Field id="owner-alert-email" label="Send to" help={`Leave empty to use ${fallback}.`}>
          <input id="owner-alert-email" type="email" value={emailTo} placeholder={settings.ownerEmail ?? ""} disabled={!enabled} maxLength={254} onChange={(event) => setEmailTo(event.target.value)} />
        </Field>
      </div> : <div className="jk-stack-sm jelly-loading" role="status" aria-label="Loading new-order email settings"><LoadingMascot label="Loading new-order email settings" size="small" /><SkeletonBlock width="40%" height={14} /><SkeletonBlock height={34} /></div>}
    </Card>
  </form>;
}
