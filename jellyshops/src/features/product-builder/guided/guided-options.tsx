"use client";

import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Check, ChevronDown, Layers, Palette, Plus, Ruler, Sparkles, Tag, Trash2, X } from "lucide-react";
import { majorToMinor, minorToMajor, type ProductOption, type ProductOptionDisplay, type ProductOptionKind } from "@/lib/domain";
import { MAX_VARIANT_AXES, MAX_VARIANTS } from "@/lib/product-builder";
import { choiceFromTemplate, newChoice, unusedTemplates, withAddedValues, withKind, withoutValue, withValuePatch } from "../choices";
import type { TaxonomyTemplate } from "../taxonomy";
import { choiceFromPreset, quickValues, unusedPresets, withQuickValue, type PresetId } from "./option-presets";

const PRESET_ICONS: Record<PresetId, LucideIcon> = { size: Ruler, colour: Palette, material: Layers, style: Sparkles };

function OptionIcon({ name }: { name: string }) {
  const lower = name.trim().toLowerCase();
  const props = { size: 20, strokeWidth: 1.8 };
  if (lower === "size") return <Ruler {...props} />;
  if (lower === "colour" || lower === "color") return <Palette {...props} />;
  if (lower === "material") return <Layers {...props} />;
  if (lower === "style") return <Sparkles {...props} />;
  return <Tag {...props} />;
}

const KINDS: Array<{ kind: ProductOptionKind; title: string; hint: string }> = [
  { kind: "variant", title: "Each one has its own stock", hint: "Best for sizes and colours. You set a price and stock for every version." },
  { kind: "configuration", title: "Only changes the price", hint: "Shoppers pick one. No separate stock, e.g. a finish." },
  { kind: "addon", title: "Optional extras", hint: "Shoppers can add any, e.g. gift wrap." },
];

const DISPLAYS: Array<{ value: ProductOptionDisplay; label: string }> = [
  { value: "buttons", label: "Buttons" },
  { value: "dropdown", label: "Dropdown" },
  { value: "color", label: "Colour dots" },
];

type Props = {
  options: ProductOption[];
  templates: TaxonomyTemplate[];
  categoryName?: string;
  limitError?: string;
  currency: string;
  onChange: (options: ProductOption[]) => void;
};

/** Step 5 when the product comes in versions: one card per choice (Size, Colour…), values as chips. */
export function GuidedOptions({ options, templates, categoryName, limitError, currency, onChange }: Props) {
  const [focusId, setFocusId] = useState<string | null>(null);
  const axes = options.filter((option) => option.type === "variant").length;
  const full = axes >= MAX_VARIANT_AXES;
  const presets = unusedPresets(options);
  const suggestions = unusedTemplates(templates, options).filter((template) => !presets.some((preset) => preset.name.toLowerCase() === template.name.toLowerCase()) && !options.some((option) => option.name.trim().toLowerCase() === template.name.toLowerCase()));

  function add(option: ProductOption) {
    onChange([...options, { ...option, position: options.length }]);
    setFocusId(option.id);
  }
  const update = (next: ProductOption) => onChange(options.map((option) => option.id === next.id ? next : option));
  const remove = (id: string) => onChange(options.filter((option) => option.id !== id).map((option, position) => ({ ...option, position })));

  return (
    <div className="gp-options">
      {options.map((option, index) => (
        <OptionCard key={option.id} option={option} index={index} currency={currency} autoFocus={focusId === option.id} onChange={update} onRemove={() => remove(option.id)} />
      ))}

      <section className="gp-add-choice" aria-labelledby="gp-add-choice-title">
        <p id="gp-add-choice-title" className="gp-label">{options.length === 0 ? "What can shoppers choose?" : "Add another choice"}</p>
        {full
          ? <p className="gp-hint">You have {MAX_VARIANT_AXES} choices with their own stock, the most a product can have. Remove one to add another.</p>
          : <>
            <div className="gp-preset-row">
              {presets.map((preset) => {
                const Icon = PRESET_ICONS[preset.id];
                return (
                  <button key={preset.id} type="button" className="gp-preset" onClick={() => add(choiceFromPreset(preset.id, options.length))}>
                    <span className="gp-preset-icon" aria-hidden="true"><Icon size={18} strokeWidth={1.8} /></span>
                    <span><strong>{preset.name}</strong><span className="gp-hint">{preset.hint}</span></span>
                  </button>
                );
              })}
              <button type="button" className="gp-preset is-other" onClick={() => add(newChoice(options.length, "variant"))}>
                <span className="gp-preset-icon" aria-hidden="true"><Plus size={18} strokeWidth={1.8} /></span>
                <span><strong>Something else</strong><span className="gp-hint">Name it yourself</span></span>
              </button>
            </div>
            {suggestions.length > 0 && (
              <div className="gp-suggest">
                <Sparkles size={15} aria-hidden="true" className="gp-accent" />
                <span className="gp-hint">Often used for {categoryName ?? "this category"}:</span>
                {suggestions.map((template) => (
                  <button key={template.id} type="button" className="gp-chip is-add" onClick={() => add(choiceFromTemplate(template, options.length))}><Plus size={13} aria-hidden="true" />{template.name}</button>
                ))}
              </div>
            )}
          </>}
      </section>

      {limitError && <p role="alert" className="gp-alert"><span>{limitError} Change one choice to “Only changes the price” in its settings, or remove some options. A product can have up to {MAX_VARIANTS} versions.</span></p>}
    </div>
  );
}

function OptionCard({ option, index, currency, autoFocus, onChange, onRemove }: { option: ProductOption; index: number; currency: string; autoFocus: boolean; onChange: (option: ProductOption) => void; onRemove: () => void }) {
  const [text, setText] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const valueRef = useRef<HTMLInputElement>(null);
  const name = option.name.trim() || `Choice ${index + 1}`;
  const lower = name.toLowerCase();
  const variant = option.type === "variant";
  const quick = quickValues(option);
  const id = `gp-option-${option.id}`;

  useEffect(() => {
    if (!autoFocus) return;
    (option.name.trim() ? valueRef.current : nameRef.current)?.focus();
    // Only when the card is first added.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  function addTyped() {
    if (!text.trim()) return;
    onChange(withAddedValues(option, text));
    setText("");
  }

  return (
    <fieldset className="gp-option gp-rise" aria-labelledby={`${id}-legend`}>
      <legend id={`${id}-legend`} className="gp-sr">{name}</legend>
      <div className="gp-option-head">
        <span className="gp-option-icon" aria-hidden="true"><OptionIcon name={option.name} /></span>
        <div className="gp-option-name">
          <label htmlFor={`${id}-name`} className="gp-eyebrow">Choice {index + 1}</label>
          <input ref={nameRef} id={`${id}-name`} className="gp-name-input" value={option.name} placeholder="Name it, e.g. Size" onChange={(event) => onChange({ ...option, name: event.target.value })} />
        </div>
        <button type="button" className="gp-icon-button" aria-label={`Remove ${name}`} onClick={onRemove}><Trash2 size={17} /></button>
      </div>

      {variant || option.values.length === 0
        ? option.values.length > 0 && (
          <ul className="gp-value-chips" aria-label={`${name} options`}>
            {option.values.map((value) => (
              <li key={value.id} className="gp-chip is-value gp-pop-in">
                {option.display === "color" && (
                  <label className="gp-swatch" style={{ background: value.color ?? "#000000" }}>
                    <span className="gp-sr">Colour for {value.label}</span>
                    <input type="color" value={value.color ?? "#000000"} onChange={(event) => onChange(withValuePatch(option, value.id, { color: event.target.value }))} />
                  </label>
                )}
                <span>{value.label}</span>
                <button type="button" aria-label={`Remove ${value.label}`} onClick={() => onChange(withoutValue(option, value.id))}><X size={14} /></button>
              </li>
            ))}
          </ul>
        )
        : (
          <ul className="gp-value-rows" aria-label={`${name} options`}>
            {option.values.map((value) => (
              <li key={value.id}>
                <span className="gp-value-label">{value.label}</span>
                <label className="gp-hint" htmlFor={`${id}-${value.id}-price`}>Adds</label>
                <MoneyBox id={`${id}-${value.id}-price`} currency={currency} minor={value.priceAdjustmentMinor} onCommit={(priceAdjustmentMinor) => onChange(withValuePatch(option, value.id, { priceAdjustmentMinor }))} />
                <button type="button" className="gp-icon-button" aria-label={`Remove ${value.label}`} onClick={() => onChange(withoutValue(option, value.id))}><X size={15} /></button>
              </li>
            ))}
          </ul>
        )}

      <div className="gp-value-add">
        <label htmlFor={`${id}-add`} className="gp-sr">Add {lower} options</label>
        <input ref={valueRef} id={`${id}-add`} className="gp-input" value={text} placeholder={option.values.length === 0 ? `Type a ${option.name.trim() ? lower : "option"}, then press Enter` : `Add another ${option.name.trim() ? lower : "option"}`}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addTyped(); } }} />
        <button type="button" className="gp-button" onClick={addTyped} disabled={!text.trim()}><Plus size={16} aria-hidden="true" />Add</button>
      </div>
      {quick.length > 0 && (
        <div className="gp-suggest">
          <span className="gp-hint">Quick add:</span>
          {quick.map((value) => (
            <button key={value.label} type="button" className="gp-chip is-add" aria-label={`Add ${value.label}`} onClick={() => onChange(withQuickValue(option, value))}>
              {value.color ? <span className="gp-dot-swatch" style={{ background: value.color }} aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}{value.label}
            </button>
          ))}
        </div>
      )}
      {option.values.length === 0 && <p className="gp-hint">Tip: paste a list like <b>S, M, L</b> to add several at once.</p>}

      <details className="gp-option-more">
        <summary><span>Settings for {lower}</span><span className="gp-hint">{KINDS.find((kind) => kind.kind === option.type)?.title}</span><ChevronDown size={16} aria-hidden="true" /></summary>
        <div className="gp-option-more-body">
          <div role="radiogroup" aria-label={`How ${lower} works`} className="gp-kinds">
            {KINDS.map((kind) => (
              <button key={kind.kind} type="button" role="radio" aria-checked={option.type === kind.kind} className="gp-kind" onClick={() => onChange(withKind(option, kind.kind))}>
                <span className="gp-kind-mark" aria-hidden="true">{option.type === kind.kind && <Check size={13} strokeWidth={3} />}</span>
                <span><strong>{kind.title}</strong><span className="gp-hint">{kind.hint}</span></span>
              </button>
            ))}
          </div>
          <div className="gp-option-settings">
            <div role="radiogroup" aria-label={`Show ${lower} as`} className="gp-segmented">
              {DISPLAYS.map((display) => (
                <button key={display.value} type="button" role="radio" aria-checked={(option.display === "image" ? "buttons" : option.display) === display.value} onClick={() => onChange({ ...option, display: display.value })}>{display.label}</button>
              ))}
            </div>
            {!option.multiple && option.values.length > 1 && (
              <label className="gp-select-row">
                <span className="gp-hint">Picked when the page opens</span>
                <select className="gp-input is-small" value={option.values.find((value) => value.isDefault)?.id ?? ""}
                  onChange={(event) => onChange({ ...option, values: option.values.map((value) => ({ ...value, isDefault: value.id === event.target.value || undefined })) })}>
                  <option value="">Nothing (shoppers choose)</option>
                  {option.values.map((value) => <option key={value.id} value={value.id}>{value.label}</option>)}
                </select>
              </label>
            )}
            {!variant && (
              <label className="gp-check-row">
                <input type="checkbox" checked={option.required} onChange={(event) => onChange({ ...option, required: event.target.checked })} />
                Shoppers must choose
              </label>
            )}
          </div>
        </div>
      </details>
    </fieldset>
  );
}

/** A money box with the currency in front. Typed text is kept; only a valid amount is saved. */
export function MoneyBox({ id, currency, minor, onCommit, placeholder = "0.00", label, invalid: forced }: { id: string; currency: string; minor: number | undefined; onCommit: (minor: number) => void; placeholder?: string; label?: string; invalid?: boolean }) {
  const [text, setText] = useState(minor ? minorToMajor(minor) : "");
  const [seen, setSeen] = useState(minor);
  // A change from outside (e.g. "Set for all") replaces what is shown.
  if (seen !== minor && majorToMinor(text) !== minor) { setSeen(minor); setText(minor ? minorToMajor(minor) : ""); }
  const invalid = forced || (text.trim() !== "" && !(Number.isFinite(majorToMinor(text)) && majorToMinor(text) >= 0));
  return (
    <span className={`gp-money ${invalid ? "is-invalid" : ""}`}>
      <span aria-hidden="true">{currencySymbol(currency)}</span>
      <input id={id} aria-label={label} inputMode="decimal" placeholder={placeholder} aria-invalid={invalid || undefined} value={text}
        onChange={(event) => {
          setText(event.target.value);
          const parsed = event.target.value.trim() === "" ? 0 : majorToMinor(event.target.value);
          if (Number.isFinite(parsed) && parsed >= 0) { setSeen(parsed); onCommit(parsed); }
        }} />
    </span>
  );
}

export function currencySymbol(currency: string) {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((part) => part.type === "currency")?.value ?? currency;
  } catch { return currency; }
}
