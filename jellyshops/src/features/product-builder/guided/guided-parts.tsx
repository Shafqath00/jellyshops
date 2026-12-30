"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronRight, SlidersHorizontal } from "lucide-react";
import { formatMoney, majorToMinor, type Currency } from "@/lib/domain";
import type { DraftErrors, ProductDraft } from "../draft";
import { UNIT_GROUPS, parseUnitPricing, unitGroupOf, unitPriceLabel, unitPriceMinor } from "../pricing";

/** The big question at the top of each step, with its icon. Focused when the step opens. */
export function StepHeading({ icon: Icon, eyebrow, title, hint, id, tone = "blue" }: { icon: LucideIcon; eyebrow: string; title: string; hint?: string; id: string; tone?: "blue" | "lime" }) {
  return (
    <div className="gp-heading">
      <span className={`gp-heading-icon is-${tone}`} aria-hidden="true"><Icon size={26} strokeWidth={1.8} /></span>
      <span className="gp-eyebrow">{eyebrow}</span>
      <h1 id={id} tabIndex={-1}>{title}</h1>
      {hint && <p className="gp-lead">{hint}</p>}
    </div>
  );
}

/** A large choice with an icon tile. Used in a radiogroup. */
export function ChoiceCard({ icon: Icon, title, hint, selected, onSelect }: { icon: LucideIcon; title: string; hint: string; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={selected} className="gp-choice" onClick={onSelect}>
      <span className="gp-choice-icon" aria-hidden="true"><Icon size={21} strokeWidth={1.8} /></span>
      <strong>{title}</strong>
      <span className="gp-hint">{hint}</span>
    </button>
  );
}

/** The one "More options" row on a step. Opens the step's side panel. */
export function MoreOptionsButton({ hint, onOpen, label = "More options" }: { hint: string; onOpen: () => void; label?: string }) {
  return (
    <button type="button" className="gp-more" onClick={onOpen} aria-haspopup="dialog">
      <SlidersHorizontal size={20} strokeWidth={1.8} aria-hidden="true" className="gp-accent" />
      <span className="gp-more-label">{label}</span>
      <span className="gp-hint">{hint}</span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  );
}

/** A plain labelled field for the guided steps; the error is announced and linked to the input. */
export function GuidedField({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="gp-field">
      <label htmlFor={id} className="gp-label">{label}</label>
      {children}
      {error ? <p id={`${id}-error`} role="alert" className="gp-error">{error}</p> : hint ? <p className="gp-hint">{hint}</p> : null}
    </div>
  );
}

const unitOptions = () => Object.entries(UNIT_GROUPS).map(([key, group]) => <optgroup key={key} label={group.label}>{group.units.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</optgroup>);

/** What the product costs the merchant and its price per unit: the price step's extras. */
export function CostAndUnitFields(props: UnitFieldsProps) {
  const { draft, errors, currency, onChange } = props;
  return (
    <>
      <GuidedField id="pb-cost" label={`What it costs you (${currency})`} error={errors.cost} hint="Only you see this. It works out your profit.">
        <input id="pb-cost" className="gp-input" inputMode="decimal" placeholder="0.00" value={draft.cost} aria-invalid={Boolean(errors.cost)} aria-describedby={errors.cost ? "pb-cost-error" : undefined} onChange={(event) => onChange("cost", event.target.value)} />
      </GuidedField>
      <UnitFields {...props} />
    </>
  );
}

type UnitFieldsProps = { draft: ProductDraft; errors: DraftErrors; currency: string; onChange: <K extends keyof ProductDraft>(field: K, value: ProductDraft[K]) => void };

/** The price per 100 g, per litre and so on. */
export function UnitFields({ draft, errors, currency, onChange }: UnitFieldsProps) {
  const unit = parseUnitPricing(draft.unitPricing).value;
  const priceMinor = majorToMinor(draft.price);
  const setUnit = (patch: Partial<ProductDraft["unitPricing"]>) => onChange("unitPricing", { ...draft.unitPricing, ...patch });
  return (
      <fieldset className="gp-fieldset">
        <legend className="gp-label">How much is in it</legend>
        <p className="gp-hint">First the amount in the pack, then the amount to show a price for. Example: 500 g, shown per 100 g.</p>
        <div className="gp-row">
          <input id="pb-unit-total" className="gp-input" aria-label="How much is in it" inputMode="decimal" placeholder="500" value={draft.unitPricing.totalAmount} aria-invalid={Boolean(errors.unitPricing)} onChange={(event) => setUnit({ totalAmount: event.target.value })} />
          <select className="gp-input gp-unit" aria-label="Unit of the amount in it" value={draft.unitPricing.totalUnit} onChange={(event) => setUnit({ totalUnit: event.target.value, ...(unitGroupOf(event.target.value) !== unitGroupOf(draft.unitPricing.baseUnit) ? { baseUnit: event.target.value } : {}) })}>{unitOptions()}</select>
        </div>
        <div className="gp-row">
          <input id="pb-unit-base" className="gp-input" aria-label="Show the price per this amount" inputMode="decimal" value={draft.unitPricing.baseAmount} onChange={(event) => setUnit({ baseAmount: event.target.value })} />
          <select className="gp-input gp-unit" aria-label="Unit to show the price per" value={draft.unitPricing.baseUnit} onChange={(event) => setUnit({ baseUnit: event.target.value })}>{unitOptions()}</select>
        </div>
        {errors.unitPricing && <p role="alert" className="gp-error">{errors.unitPricing}</p>}
        {unit && Number.isFinite(priceMinor) && priceMinor > 0 && !errors.unitPricing && <p role="status" className="gp-hint">Shoppers see {unitPriceLabel(formatMoney(unitPriceMinor(priceMinor, unit), currency as Currency), unit)}.</p>}
      </fieldset>
  );
}
