"use client";

import { useState } from "react";
import { AdminPage, Banner, Card, CardSkeleton, Field, ResourceForm, useToast } from "@/components/admin";
import { useStoreSettings, type StoreSettings } from "@/features/admin/settings/use-store-settings";
import { DELIVERY_COUNTRY_CHOICES, countryName } from "@/features/admin/settings/delivery-countries";

type Draft = { charge: string; info: string; freeOn: boolean; freeOver: string; abroad: boolean; international: string; countries: string[] };
type Problems = Partial<Record<"charge" | "freeOver" | "international" | "countries", string>>;

const pounds = (minor: number | null | undefined) => (minor === null || minor === undefined ? "" : (minor / 100).toFixed(2));
const AMOUNT = /^\d+(\.\d{1,2})?$/;

function draftOf(settings: StoreSettings): Draft {
  return {
    charge: pounds(settings.shippingMinor), info: settings.shippingCopy,
    freeOn: settings.freeShippingOverMinor != null, freeOver: pounds(settings.freeShippingOverMinor),
    abroad: settings.internationalShippingMinor != null, international: pounds(settings.internationalShippingMinor),
    countries: settings.deliveryCountries ?? [],
  };
}

/** Problems in the owner's words, or the amounts to save. */
function check(draft: Draft): { problems: Problems; minor?: { charge: number; freeOver: number | null; international: number | null } } {
  const problems: Problems = {};
  const read = (value: string) => (AMOUNT.test(value.trim()) ? Math.round(Number(value) * 100) : null);
  const charge = read(draft.charge);
  if (charge === null) problems.charge = "Enter an amount such as 4.99, or 0 for free delivery.";
  const freeOver = draft.freeOn ? read(draft.freeOver) : null;
  if (draft.freeOn && (freeOver === null || freeOver <= 0)) problems.freeOver = "Enter the order amount for free delivery, such as 50.";
  const international = draft.abroad ? read(draft.international) : null;
  if (draft.abroad && international === null) problems.international = "Enter the charge for delivery abroad, such as 12.00.";
  if (draft.abroad && draft.countries.length === 0) problems.countries = "Choose at least one country, or switch off delivery abroad.";
  return Object.keys(problems).length ? { problems } : { problems, minor: { charge: charge!, freeOver, international } };
}

export default function ShippingSettingsPage() {
  const { settings, error, save, reload } = useStoreSettings();
  const toast = useToast();
  const [draft, setDraft] = useState<{ revision: number; value: Draft } | null>(null);
  const [problems, setProblems] = useState<Problems>({});
  const base = settings ? draftOf(settings) : null;
  const current = draft && settings && draft.revision === settings.revision ? draft.value : base;
  const dirty = Boolean(current && base && JSON.stringify(current) !== JSON.stringify(base));
  const set = (patch: Partial<Draft>) => { setProblems({}); if (settings && current) setDraft({ revision: settings.revision, value: { ...current, ...patch } }); };
  const money = (minor: number) => settings ? new Intl.NumberFormat("en-GB", { style: "currency", currency: settings.currency }).format(minor / 100) : "";
  // Backends without the delivery migration don't send these fields; the extra cards wait until they do.
  const ratesAvailable = settings?.deliveryRatesAvailable === true;
  const home = settings ? countryName(settings.country) : "";

  return <AdminPage title="Shipping and delivery" width="narrow" back={{ href: "/admin/settings", label: "Settings" }} description="What customers pay for delivery, where you deliver, and what they read about it at checkout.">
    {error && <Banner tone="critical" title="Could not load your settings" action={<button type="button" className="jk-button" onClick={reload}>Try again</button>}>{error}</Banner>}
    {!settings || !current ? !error && <CardSkeleton label="Loading shipping settings" /> :
      <ResourceForm dirty={dirty} onDiscard={() => { setDraft(null); setProblems({}); }} onSubmit={async () => {
        const result = check(current);
        if (!result.minor) { setProblems(result.problems); throw new Error("Some details need a look. They're marked below."); }
        await save({
          shippingMinor: result.minor.charge, shippingCopy: current.info.trim(),
          ...(ratesAvailable ? { freeShippingOverMinor: result.minor.freeOver, internationalShippingMinor: result.minor.international, deliveryCountries: current.abroad ? current.countries : [] } : {}),
        });
        setDraft(null); toast("Shipping saved");
      }}>
        <Card title={`Delivery in ${home}`} description="What customers in your own country pay for delivery.">
          <Field id="ship-charge" label={`Charge per order (${settings.currency})`} error={problems.charge} help={Number(current.charge) === 0 ? "Delivery is free." : `Customers pay ${money(Math.round(Number(current.charge) * 100) || 0)} for delivery.`}>
            <input id="ship-charge" inputMode="decimal" value={current.charge} onChange={(event) => set({ charge: event.target.value })} />
          </Field>
          {ratesAvailable && Number(current.charge) !== 0 && <>
            <label className="jk-check"><input type="checkbox" checked={current.freeOn} onChange={(event) => set({ freeOn: event.target.checked })} /> Free delivery on bigger orders</label>
            {current.freeOn && <Field id="ship-free-over" label={`Free when the items come to (${settings.currency})`} error={problems.freeOver} help={AMOUNT.test(current.freeOver.trim()) && Number(current.freeOver) > 0 ? `Orders of ${money(Math.round(Number(current.freeOver) * 100))} or more get free delivery in ${home}. Discount codes don't count towards it.` : "For example 50."}>
              <input id="ship-free-over" inputMode="decimal" value={current.freeOver} onChange={(event) => set({ freeOver: event.target.value })} />
            </Field>}
          </>}
        </Card>
        {ratesAvailable && <Card title="Delivery to other countries" description={`Customers can only order to ${home} unless you add other countries here.`}>
          <label className="jk-check"><input type="checkbox" checked={current.abroad} onChange={(event) => set({ abroad: event.target.checked })} /> I deliver to other countries</label>
          {current.abroad && <>
            <Field id="ship-international" label={`Charge per order abroad (${settings.currency})`} error={problems.international} help="One charge for every country you choose below.">
              <input id="ship-international" inputMode="decimal" value={current.international} onChange={(event) => set({ international: event.target.value })} />
            </Field>
            <fieldset className="jk-country-picker" aria-describedby={problems.countries ? "ship-countries-error" : undefined}>
              <legend>Countries you deliver to</legend>
              <div className="jk-country-grid">
                {DELIVERY_COUNTRY_CHOICES.filter((code) => code !== settings.country).map((code) => <label key={code} className="jk-check">
                  <input type="checkbox" checked={current.countries.includes(code)} onChange={(event) => set({ countries: event.target.checked ? [...current.countries, code] : current.countries.filter((item) => item !== code) })} /> {countryName(code)}
                </label>)}
              </div>
              {problems.countries && <p id="ship-countries-error" className="jk-field-error" role="alert">{problems.countries}</p>}
            </fieldset>
            <p className="jk-muted">Prices stay in {settings.currency}. Customers abroad may pay import charges when their order arrives.</p>
          </>}
        </Card>}
        <Card title="Delivery information" description="Shown to customers on your store, for example delivery times or packaging.">
          <Field id="ship-info" label="Delivery details"><textarea id="ship-info" rows={4} maxLength={500} value={current.info} placeholder="For example: Delivered in 2 to 4 working days. Free returns within 30 days." onChange={(event) => set({ info: event.target.value })} /></Field>
        </Card>
        <Banner tone="info">Prices by weight, a different charge for each country, local delivery and collection in store are not available yet.</Banner>
      </ResourceForm>}
  </AdminPage>;
}
