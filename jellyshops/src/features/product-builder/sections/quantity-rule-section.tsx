"use client";

import { MAX_QUANTITY_RULE_VALUE, quantityRuleProblems, quantityRuleText, type QuantityRule } from "@jelly/storefront-schema";
import { inputClass } from "@/features/commerce/components/product-form-styles";
import { Section } from "./section-parts";

type Props = {
  collapsible?: boolean;
  rule: QuantityRule | null;
  onChange: (rule: QuantityRule | null) => void;
};

const read = (text: string): number | undefined => {
  const value = Math.round(Number(text));
  return text.trim() && Number.isFinite(value) ? value : undefined;
};

/** The shared rules' first problem, in the words of this panel's labels. */
function plainProblem({ min, step, max }: QuantityRule, problem: string) {
  const steps = `steps of ${step}, like ${step} or ${step * 2}`;
  if (problem.startsWith("The minimum must")) return `The fewest per order has to fit ${steps}.`;
  if (problem.startsWith("The most per order must")) return `The most per order has to fit ${steps}.`;
  return max !== undefined && max < min ? "The most per order can’t be less than the fewest." : problem;
}

/** Quantity rules: a minimum order, steps (sold in sixes) and a most per order, for each size or colour. */
export function QuantityRuleSection({ rule, onChange, collapsible }: Props) {
  const current = rule ?? { min: 1, step: 1 };
  const problems = rule ? quantityRuleProblems(rule) : [];
  const set = (patch: Partial<QuantityRule>) => {
    const next = { ...current, ...patch };
    if (next.max === undefined) delete next.max;
    onChange(next.min <= 1 && next.step <= 1 && next.max === undefined ? null : next);
  };
  const summary = rule && !problems.length ? quantityRuleText(rule) : "";
  return (
    <Section collapsible={collapsible} defaultOpen={Boolean(rule)} summary={summary || "Set the fewest, the most, or packs of a number."} title="Order limits" hint="Set the fewest a shopper can buy, sell in steps (like packs of 6), or set the most per order. Each size or colour is counted on its own.">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="pb-quantity-min" className="text-[13px] font-semibold text-foreground">Fewest per order</label>
          <input id="pb-quantity-min" className={inputClass} type="number" min={1} max={MAX_QUANTITY_RULE_VALUE} step={1} value={current.min} aria-invalid={problems.some((problem) => problem.includes("minimum")) || undefined} aria-describedby="pb-quantity-help" onChange={(event) => set({ min: read(event.target.value) ?? 1 })} />
        </div>
        <div>
          <label htmlFor="pb-quantity-step" className="text-[13px] font-semibold text-foreground">Sold in steps of</label>
          <input id="pb-quantity-step" className={inputClass} type="number" min={1} max={MAX_QUANTITY_RULE_VALUE} step={1} value={current.step} aria-describedby="pb-quantity-help" onChange={(event) => set({ step: read(event.target.value) ?? 1 })} />
        </div>
        <div>
          <label htmlFor="pb-quantity-max" className="text-[13px] font-semibold text-foreground">Most per order</label>
          <input id="pb-quantity-max" className={inputClass} type="number" min={1} max={MAX_QUANTITY_RULE_VALUE} step={1} value={current.max ?? ""} placeholder="No limit" aria-invalid={problems.some((problem) => problem.includes("most")) || undefined} aria-describedby="pb-quantity-help" onChange={(event) => set({ max: read(event.target.value) })} />
        </div>
      </div>
      <p id="pb-quantity-help" className="text-[12px] text-muted-foreground" aria-live="polite">
        {problems.length ? <span className="font-semibold text-tint-foreground">{plainProblem(current, problems[0])}</span> : summary ? `Shoppers see: ${summary}.` : "No limits. Shoppers can buy any number."}
      </p>
    </Section>
  );
}
