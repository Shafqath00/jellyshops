"use client";

import { SettingsSkeleton } from "@/components/admin/loading";
import { useState } from "react";
import { DEFAULT_VAT_RATE, MAX_VAT_RATE, includedVat, normaliseVatNumber, vatNumberProblem } from "@jelly/storefront-schema";
import { AdminPage, Banner, Card, Field, ResourceForm, useToast } from "@/components/admin";
import { useStoreSettings, type StoreSettings } from "@/features/admin/settings/use-store-settings";

type Draft = { registered: boolean; number: string; rate: string };
type Problems = Partial<Record<"number" | "rate", string>>;

const draftOf = (settings: StoreSettings): Draft => ({ registered: Boolean(settings.vatRegistered), number: settings.vatNumber ?? "", rate: String(settings.vatRatePercent ?? DEFAULT_VAT_RATE) });

function check(draft: Draft): Problems {
  const problems: Problems = {};
  const numberProblem = vatNumberProblem(draft.number);
  if (draft.registered && numberProblem) problems.number = numberProblem;
  const rate = Number(draft.rate);
  if (draft.registered && (!/^\d+(\.\d{1,2})?$/.test(draft.rate.trim()) || rate <= 0 || rate > MAX_VAT_RATE)) problems.rate = "Enter the VAT rate as a number, such as 20.";
  return problems;
}

/** Settings > Taxes and VAT: whether the shop charges VAT, its number and its rate. Prices always include VAT. */
export default function TaxSettingsPage() {
  const { settings, error, save, reload } = useStoreSettings();
  const toast = useToast();
  const [draft, setDraft] = useState<{ revision: number; value: Draft } | null>(null);
  const [problems, setProblems] = useState<Problems>({});
  const base = settings ? draftOf(settings) : null;
  const current = draft && settings && draft.revision === settings.revision ? draft.value : base;
  const dirty = Boolean(current && base && JSON.stringify(current) !== JSON.stringify(base));
  const set = (patch: Partial<Draft>) => { setProblems({}); if (settings && current) setDraft({ revision: settings.revision, value: { ...current, ...patch } }); };
  const money = (minor: number) => settings ? new Intl.NumberFormat("en-GB", { style: "currency", currency: settings.currency }).format(minor / 100) : "";
  const rate = Number(current?.rate) || 0;

  return <AdminPage title="Taxes and VAT" width="narrow" description="Tell us if you're VAT registered. Your prices already include VAT, so what customers pay stays the same.">
    {error && <Banner tone="critical" title="Could not load your settings" action={<button type="button" className="jk-button" onClick={reload}>Try again</button>}>{error}</Banner>}
    {!settings || !current ? !error && <SettingsSkeleton groups={[1]} label="Loading tax settings" /> : !settings.vatAvailable ? (
      <Banner tone="info" title="VAT settings are on their way">They will appear here once your shop has been updated. Until then, receipts show no VAT.</Banner>
    ) : (
      <ResourceForm dirty={dirty} onDiscard={() => { setDraft(null); setProblems({}); }} onSubmit={async () => {
        const found = check(current);
        if (Object.keys(found).length) { setProblems(found); throw new Error("Some details need a look. They're marked below."); }
        await save({ vatRegistered: current.registered, vatNumber: current.number.trim() ? normaliseVatNumber(current.number) : null, vatRatePercent: Number(current.rate) || DEFAULT_VAT_RATE });
        setDraft(null); toast("Tax settings saved");
      }}>
        <Card title="VAT" description="In the UK you must register for VAT once your sales pass the VAT threshold. If you're not sure, ask an accountant or check GOV.UK.">
          <label className="jk-check"><input type="checkbox" checked={current.registered} onChange={(event) => set({ registered: event.target.checked })} /> My business is VAT registered</label>
          {!dirty && !current.registered && settings.setupReviewAvailable && !settings.taxReviewed &&
            <div><button type="submit" className="jk-button">Confirm I’m not VAT registered</button></div>}
          {current.registered && <>
            <Field id="vat-number" label="VAT number" error={problems.number} help="Shown on receipts, invoices and at the bottom of your store. You can leave it empty while your registration is being processed.">
              <input id="vat-number" autoComplete="off" spellCheck={false} placeholder="GB123456789" value={current.number} onChange={(event) => set({ number: event.target.value })} />
            </Field>
            <Field id="vat-rate" label="VAT rate (%)" error={problems.rate} help={rate > 0 ? `On a ${money(12000)} order, ${money(includedVat(12000, rate))} is VAT. Most goods in the UK are 20%.` : "Most goods in the UK are 20%."}>
              <input id="vat-rate" inputMode="decimal" value={current.rate} onChange={(event) => set({ rate: event.target.value })} />
            </Field>
          </>}
        </Card>
        <Banner tone="info">One rate applies to every product and to delivery. Zero-rated items (such as children&apos;s clothes or books), prices without VAT and other countries&apos; taxes are not available yet.</Banner>
      </ResourceForm>
    )}
  </AdminPage>;
}
