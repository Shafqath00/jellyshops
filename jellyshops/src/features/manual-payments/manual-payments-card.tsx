"use client";
import { useEffect, useMemo, useState } from "react";
import { Banner, Button, Card, CardSkeleton, Field, useToast } from "@/components/admin";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { parseMoney, moneyText } from "@/features/discounts/form-state";
import { currencySymbol } from "@/features/product-builder/guided/guided-options";
import { defaultManualPayments, manualPaymentsProblem, METHOD_COPY, MANUAL_METHODS, useManualPaymentsApi, type ManualMethod, type ManualMethodSetting, type ManualPayments } from "./api";
import "./manual-payments.css";

/**
 * Settings > Payments: the ways shoppers can pay without a card. Each method is a switch with the words shoppers
 * will read. The owner marks such orders paid by hand once the money has arrived.
 */
export function ManualPaymentsCard() {
  const api = useManualPaymentsApi();
  const { activeStore } = useAuth();
  const toast = useToast();
  const symbol = useMemo(() => currencySymbol(activeStore?.currency ?? "GBP"), [activeStore?.currency]);
  const [saved, setSaved] = useState<ManualPayments | null>(null);
  const [draft, setDraft] = useState<ManualPayments>(defaultManualPayments);
  const [available, setAvailable] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ method: ManualMethod; field: string; message: string } | null>(null);
  const [fee, setFee] = useState("");
  const [limit, setLimit] = useState("");

  useEffect(() => {
    if (!api) return;
    let active = true;
    api.get().then((state) => {
      if (!active) return;
      setSaved(state.methods); setDraft(state.methods); setAvailable(state.available);
      setFee(moneyText(state.methods.cash_on_delivery.feeMinor ?? 0)); setLimit(moneyText(state.methods.cash_on_delivery.maxOrderMinor ?? null));
    }).catch((failure: Error) => { if (active) setLoadError(failure.message); });
    return () => { active = false; };
  }, [api]);

  if (loadError) return <Banner tone="critical" title="Could not load your payment methods">{loadError}</Banner>;
  if (!saved) return <CardSkeleton />;

  const change = (method: ManualMethod, patch: Partial<ManualMethodSetting>) => {
    setProblem(null);
    setDraft((current) => ({ ...current, [method]: { ...current[method], ...patch } }));
  };
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
    || fee !== moneyText(saved.cash_on_delivery.feeMinor ?? 0) || limit !== moneyText(saved.cash_on_delivery.maxOrderMinor ?? null);

  const save = async () => {
    if (!api) return;
    const feeMinor = parseMoney(fee), limitMinor = parseMoney(limit);
    if (Number.isNaN(feeMinor) || Number.isNaN(limitMinor)) {
      setProblem({ method: "cash_on_delivery", field: Number.isNaN(feeMinor) ? "fee" : "limit", message: "Enter an amount like 2.50." });
      return;
    }
    const next: ManualPayments = { ...draft, cash_on_delivery: { ...draft.cash_on_delivery, feeMinor: feeMinor ?? 0, maxOrderMinor: limitMinor } };
    const found = manualPaymentsProblem(next);
    if (found) { setProblem(found); return; }
    setBusy(true);
    try {
      const state = await api.save(next);
      setSaved(state.methods); setDraft(state.methods);
      setFee(moneyText(state.methods.cash_on_delivery.feeMinor ?? 0)); setLimit(moneyText(state.methods.cash_on_delivery.maxOrderMinor ?? null));
      toast("Payment methods saved");
    } catch (failure) {
      setProblem({ method: "bank_transfer", field: "server", message: (failure as Error).message });
    } finally { setBusy(false); }
  };

  const errorFor = (method: ManualMethod, field: string) => problem && problem.method === method && problem.field === field ? problem.message : undefined;

  return <Card title="Other ways to pay" description="Let shoppers pay without a card. You mark each order as paid once the money has arrived.">
    {!available && <Banner tone="warning" title="Not available yet">Manual payment methods are being switched on for your account. Try again later.</Banner>}
    <div className="jk-manual">
      {MANUAL_METHODS.map((method) => {
        const setting = draft[method];
        const id = `manual-${method}`;
        return <fieldset key={method} className="jk-manual-method" disabled={!available}>
          <legend className="jk-visually-hidden">{METHOD_COPY[method].name}</legend>
          <label className="jk-manual-switch" htmlFor={`${id}-enabled`}>
            <input id={`${id}-enabled`} type="checkbox" checked={setting.enabled} onChange={(event) => change(method, { enabled: event.target.checked })} />
            <span><strong>{METHOD_COPY[method].name}</strong><small>{METHOD_COPY[method].summary}</small></span>
          </label>
          {setting.enabled && <div className="jk-manual-fields">
            <Field id={`${id}-label`} label="Name shoppers see" error={errorFor(method, "label")}>
              <input id={`${id}-label`} className="jk-input" value={setting.label} maxLength={60} onChange={(event) => change(method, { label: event.target.value })} />
            </Field>
            <Field id={`${id}-instructions`} required={method === "bank_transfer"} label={method === "bank_transfer" ? "Your bank details" : "What shoppers are told"}
              help={method === "bank_transfer" ? "Shown at checkout and in the order email, for example your account name, sort code and account number." : "Shown at checkout and in the order email."}
              error={errorFor(method, "instructions")}>
              <textarea id={`${id}-instructions`} className="jk-input" rows={3} maxLength={500} value={setting.instructions} onChange={(event) => change(method, { instructions: event.target.value })} />
            </Field>
            {method === "bank_transfer" && <Field id={`${id}-hold`} label="Days to hold the stock" help="If the money has not arrived by then, the order is cancelled and the stock goes back on sale." error={errorFor(method, "holdDays")}>
              <input id={`${id}-hold`} className="jk-input jk-manual-short" inputMode="numeric" value={String(setting.holdDays ?? 5)} onChange={(event) => change(method, { holdDays: Number(event.target.value.replace(/\D/g, "")) || 0 })} />
            </Field>}
            {method === "cash_on_delivery" && <div className="jk-manual-row">
              <Field id={`${id}-fee`} label="Extra charge" help="Optional. Added to the order total." error={errorFor(method, "fee")}>
                <span className="jk-prefixed"><span className="jk-prefixed-text" aria-hidden="true">{symbol}</span><input id={`${id}-fee`} className="jk-input" inputMode="decimal" placeholder="0" value={fee} onChange={(event) => { setProblem(null); setFee(event.target.value); }} /></span>
              </Field>
              <Field id={`${id}-limit`} label="Largest order" help="Optional. Bigger orders must be paid another way." error={errorFor(method, "limit")}>
                <span className="jk-prefixed"><span className="jk-prefixed-text" aria-hidden="true">{symbol}</span><input id={`${id}-limit`} className="jk-input" inputMode="decimal" placeholder="No limit" value={limit} onChange={(event) => { setProblem(null); setLimit(event.target.value); }} /></span>
              </Field>
            </div>}
          </div>}
        </fieldset>;
      })}
    </div>
    {problem?.field === "server" && <Banner tone="critical">{problem.message}</Banner>}
    <div className="jk-manual-actions">
      <Button variant="primary" loading={busy} disabled={!dirty || !available} onClick={save}>Save payment methods</Button>
    </div>
  </Card>;
}
