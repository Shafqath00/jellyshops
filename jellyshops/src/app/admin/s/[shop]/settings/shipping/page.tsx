"use client";

import { SettingsSkeleton } from "@/components/admin/loading";
import { useState } from "react";
import { AdminPage, Banner, Card, Field, ResourceForm, useToast } from "@/components/admin";
import { useStoreSettings, type StoreSettings } from "@/features/admin/settings/use-store-settings";
import { DELIVERY_COUNTRY_CHOICES, countryName } from "@/features/admin/settings/delivery-countries";
import { deliveryChargeFor, deliveryCountries, freeDeliveryShortfall, type DeliveryRates } from "@jelly/storefront-schema";

type Draft = { fixed: boolean; charge: string; info: string; freeOn: boolean; freeOver: string; abroad: boolean; international: string; countries: string[] };
type Problems = Partial<Record<"charge" | "freeOver" | "international" | "countries", string>>;

const amountText = (minor: number | null | undefined) => (minor === null || minor === undefined ? "" : (minor / 100).toFixed(2));
const AMOUNT = /^\d+(\.\d{1,2})?$/;

function draftOf(settings: StoreSettings): Draft {
  return {
    fixed: settings.shippingMinor > 0, charge: settings.shippingMinor ? amountText(settings.shippingMinor) : "", info: settings.shippingCopy,
    freeOn: settings.freeShippingOverMinor != null, freeOver: amountText(settings.freeShippingOverMinor),
    abroad: settings.internationalShippingMinor != null, international: amountText(settings.internationalShippingMinor),
    countries: settings.deliveryCountries ?? [],
  };
}

function readAmount(value: string) {
  const minor = Math.round(Number(value) * 100);
  return AMOUNT.test(value.trim()) && minor <= 2147483647 ? minor : null;
}

/** Problems in the owner's words, or the amounts to save. */
function check(draft: Draft): { problems: Problems; minor?: { charge: number; freeOver: number | null; international: number | null } } {
  const problems: Problems = {};
  const charge = draft.fixed ? readAmount(draft.charge) : 0;
  if (draft.fixed && !charge) problems.charge = "Enter a fee above zero or choose free delivery.";
  const freeOver = draft.fixed && draft.freeOn ? readAmount(draft.freeOver) : null;
  if (draft.fixed && draft.freeOn && (freeOver === null || freeOver <= 0)) problems.freeOver = "Enter the order amount for free delivery, such as 50.";
  const international = draft.abroad ? readAmount(draft.international) : null;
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
  const amounts = current && check(current).minor;
  const home = settings ? countryName(settings.country) : "";

  return <AdminPage title="Shipping and delivery" width="narrow" description="Set one fee per order. Digital-only orders skip delivery.">
    {error && <Banner tone="critical" title="Could not load your settings" action={<button type="button" className="jk-button" onClick={reload}>Try again</button>}>{error}</Banner>}
    {!settings || !current ? !error && <SettingsSkeleton groups={[2, 2]} label="Loading shipping settings" /> :
      <ResourceForm dirty={dirty} onDiscard={() => { setDraft(null); setProblems({}); }} onSubmit={async () => {
        const result = check(current);
        if (!result.minor) { setProblems(result.problems); throw new Error("Some details need a look. They're marked below."); }
        await save({
          shippingMinor: result.minor.charge, shippingCopy: current.info.trim(),
          ...(ratesAvailable ? { freeShippingOverMinor: result.minor.freeOver, internationalShippingMinor: result.minor.international, deliveryCountries: current.abroad ? current.countries : [] } : {}),
        });
        setDraft(null); toast("Shipping saved");
      }}>
        <Card title={`Delivery in ${home}`}>
          <div role="radiogroup" aria-label="Delivery fee" className="jk-stack-sm">
            <label className="jk-check"><input type="radio" name="rate" checked={!current.fixed} onChange={() => set({ fixed: false })} /> Free delivery</label>
            <label className="jk-check"><input type="radio" name="rate" checked={current.fixed} onChange={() => set({ fixed: true })} /> Fixed fee per order</label>
          </div>
          {!dirty && !current.fixed && settings.setupReviewAvailable && !settings.deliveryReviewed &&
            <div><button type="submit" className="jk-button">Confirm free delivery</button></div>}
          {current.fixed && <>
            <Field id="ship-charge" label={`Delivery fee (${settings.currency})`} error={problems.charge}>
              <input id="ship-charge" inputMode="decimal" placeholder="4.99" value={current.charge} onChange={(event) => set({ charge: event.target.value })} />
            </Field>
            {ratesAvailable && <label className="jk-check"><input type="checkbox" checked={current.freeOn} onChange={(event) => set({ freeOn: event.target.checked })} /> Offer free delivery on larger orders</label>}
            {ratesAvailable && current.freeOn && <Field id="ship-free-over" label={`Free delivery from (${settings.currency})`} error={problems.freeOver} help={amounts?.freeOver ? `Orders of ${money(amounts.freeOver)} or more qualify before discount codes.` : "We use the item subtotal before discount codes."}>
              <input id="ship-free-over" inputMode="decimal" placeholder="50" value={current.freeOver} onChange={(event) => set({ freeOver: event.target.value })} />
            </Field>}
          </>}
        </Card>
        {ratesAvailable && <Card title="International delivery">
          <label className="jk-check"><input type="checkbox" checked={current.abroad} onChange={(event) => set({ abroad: event.target.checked })} /> Deliver to other countries</label>
          {current.abroad && <>
            <Field id="ship-international" label={`Charge per order abroad (${settings.currency})`} error={problems.international} help="One fee for all selected countries. Domestic offers do not apply. Enter 0 for free delivery.">
              <input id="ship-international" inputMode="decimal" value={current.international} onChange={(event) => set({ international: event.target.value })} />
            </Field>
            <fieldset className="jk-country-picker" aria-describedby={problems.countries ? "ship-countries-error" : undefined}>
              <legend>Countries you deliver to</legend>
              <div className="jk-country-grid">
                {Array.from(new Set([...DELIVERY_COUNTRY_CHOICES, ...current.countries])).filter((code) => code !== settings.country).map((code) => <label key={code} className="jk-check">
                  <input type="checkbox" checked={current.countries.includes(code)} onChange={(event) => set({ countries: event.target.checked ? [...current.countries, code] : current.countries.filter((item) => item !== code) })} /> {countryName(code)}
                </label>)}
              </div>
              {problems.countries && <p id="ship-countries-error" className="jk-field-error" role="alert">{problems.countries}</p>}
            </fieldset>
            <p className="jk-muted">Prices stay in {settings.currency}. Customers abroad may pay import charges when their order arrives.</p>
          </>}
          {settings.deliveryCountries?.some(code => !current.abroad || !current.countries.includes(code)) && <Banner tone="info">
            Saving will stop delivery to {settings.deliveryCountries.filter(code => !current.abroad || !current.countries.includes(code)).map(countryName).join(", ")}.
          </Banner>}
        </Card>}
        <DeliveryPreview currency={settings.currency} money={money} rates={amounts ? {
          country: settings.country, domesticMinor: amounts.charge, freeOverMinor: amounts.freeOver,
          internationalMinor: amounts.international, countries: current.abroad ? current.countries : [],
        } : null} />
        <Card title="Delivery information" description="Shown in your shop and at checkout.">
          <Field id="ship-info" label="Delivery details"><textarea id="ship-info" rows={4} maxLength={500} value={current.info} placeholder="For example: Delivered in 2 to 4 working days. Free returns within 30 days." onChange={(event) => set({ info: event.target.value })} /></Field>
        </Card>
      </ResourceForm>}
  </AdminPage>;
}

function DeliveryPreview({ rates, currency, money }: {
  rates: DeliveryRates | null;
  currency: string;
  money: (minor: number) => string;
}) {
  const [sample, setSample] = useState("35");
  const [destination, setDestination] = useState("");
  const subtotal = readAmount(sample);
  const countries = rates ? deliveryCountries(rates) : [];
  const country = countries.includes(destination) ? destination : countries[0];
  const fee = rates && subtotal !== null ? deliveryChargeFor(rates, country, subtotal) : null;
  const left = rates && country === rates.country && subtotal !== null ? freeDeliveryShortfall(rates, subtotal) : null;

  return <Card title="Delivery preview" description="Try a sample order before saving.">
    <div className="jk-grid-2">
      <Field id="ship-sample" label={`Order value (${currency})`}>
        <input id="ship-sample" inputMode="decimal" value={sample} onChange={event => setSample(event.target.value)}
          onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
      </Field>
      {countries.length > 1 && <Field id="ship-destination" label="Destination">
        <select id="ship-destination" value={country} onChange={event => setDestination(event.target.value)}>
          {countries.map(code => <option key={code} value={code}>{countryName(code)}</option>)}
        </select>
      </Field>}
    </div>
    <div role="status" aria-label="Delivery estimate">
      {subtotal === null ? <p className="jk-muted">Enter a sample amount such as 35.00.</p>
        : fee === null ? <p className="jk-muted">Complete your delivery settings to see the estimate.</p>
        : <>
          <div className="jk-summary-row"><span>Delivery to {countryName(country)}</span><span>{fee === 0 ? "Free" : money(fee)}</span></div>
          <div className="jk-summary-row"><strong>Order total</strong><strong>{money(subtotal + fee)}</strong></div>
          {left !== null && <p className="jk-muted">Add {money(left)} more for free delivery.</p>}
        </>}
    </div>
  </Card>;
}
