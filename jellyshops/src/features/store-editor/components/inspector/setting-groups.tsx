import type {
  ControlDefinition,
  ControlGroup,
} from "@jelly/storefront-registry";
import { controlConditionMet } from "@jelly/storefront-registry";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import type {
  DemoCatalog,
  DynamicSourceDescriptor,
  MediaRecord,
} from "../../api/types";
import { DynamicSourcePicker } from "../dynamic-source-picker";
import { ControlRenderer } from "./control-renderer";
import { RichTextSetting } from "./rich-text-setting";
import { isPaddingControl, LinkedPaddingControl } from "./linked-padding";

const groups: Array<{
  id: ControlGroup;
  label: string;
}> = [
  { id: "content", label: "Content" },
  { id: "layout", label: "Layout" },
  { id: "style", label: "Style" },
  { id: "advanced", label: "Advanced" },
];


/** An older setting stays visible only while the section still uses it: a saved value other than the first option. */
export function legacyInUse(control: ControlDefinition, value: unknown): boolean {
  if (value === undefined || value === null || value === "") return false;
  const first = "options" in control ? control.options[0]?.value : undefined;
  return value !== first;
}

function displayValue(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const setting = value as Record<string, unknown>;
  if (setting.kind === "dynamic") return setting.fallback;
  if (setting.kind === "static") return setting.value;
  return value;
}

/** Help under a setting: one short line, the rest behind "More" (long paragraphs made the panel hard to scan). */
export function SettingHint({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const first = text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
  const long = text.length > 110 && first.length < text.length;
  return (
    <p className="mt-1.5 text-[12px] leading-[1.45] text-muted-foreground">
      {long && !open ? first : text}
      {long && <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="ml-1 font-medium text-[var(--te-accent,currentColor)] underline-offset-2 hover:underline">{open ? "Less" : "More"}</button>}
    </p>
  );
}

export function SettingGroups({
  controls,
  settings,
  catalog,
  upload,
  dynamicSources = [],
  onChange,
  onPatch,
}: {
  controls: ControlDefinition[];
  settings: Record<string, unknown>;
  catalog: DemoCatalog;
  upload?: (
    file: File,
    onProgress?: (percent: number) => void
  ) => Promise<MediaRecord>;
  dynamicSources?: DynamicSourceDescriptor[];
  onChange(key: string, value: unknown): void;
  /** Saves several settings at once; rich text settings need it to keep their formatted copy. */
  onPatch?(patch: Record<string, unknown>): void;
}) {
  // A control with `showWhen` appears only while the other setting has that value (e.g. border colour once "Solid" is
  // picked), or, with `visibleWhenSaved`, while it still holds a saved value (exact spacing saved before "Custom" existed).
  // Installments start at two months. Older drafts may have saved one, which renders as off.
  const financeMonths = typeof settings.financeMonths === "number" && settings.financeMonths >= 2 ? settings.financeMonths : 0;
  const valueFor = (key: string, fallback?: unknown) =>
    key === "financeMonths" ? financeMonths : displayValue(settings[key] ?? fallback);
  const change = (key: string, value: unknown) =>
    onChange(key, key === "financeMonths" && value === 1 ? (financeMonths ? 0 : 2) : value);
  const shown = (control: ControlDefinition) => controlConditionMet(control, (key) => valueFor(key))
    || (control.visibleWhenSaved === true && settings[control.key] !== undefined && settings[control.key] !== null && settings[control.key] !== "");
  const visible = controls.filter((control) => shown(control) && (!control.legacy || legacyInUse(control, settings[control.key])));
  return (
    <div className="space-y-5">
      {groups.map(({ id, label }) => {
        const grouped = visible.filter((control) => control.group === id);
        if (!grouped.length) return null;

        const renderControl = (control: ControlDefinition) => (
          <div key={control.key} data-editor-control-key={control.key}>
            {control.type === "rich-text" && onPatch && (settings[control.key] === undefined || typeof settings[control.key] === "string")
              ? <RichTextSetting id={`setting-${control.key}`} settingKey={control.key} label={control.label} maxLength={control.maxLength} settings={settings} inline={control.inline} onPatch={onPatch} />
              : <ControlRenderer definition={control} value={valueFor(control.key, control.defaultValue)} catalog={catalog} upload={upload} linkPalette onChange={(value) => change(control.key, value)} />}
            {control.description && <SettingHint text={control.description} />}
            <DynamicSourcePicker acceptedTypes={control.dynamicTypes ?? []} sources={dynamicSources} onSelect={(binding) => onChange(control.key, { kind: "dynamic", binding })} />
          </div>
        );
        // The padding sides of one element share one box with a link button.
        const renderPart = (partControls: ControlDefinition[]) => {
          const sides = partControls.filter(isPaddingControl);
          if (sides.length < 2) return partControls.map(renderControl);
          const box = (
            <div key="padding-box" data-editor-control-key={sides[0].key}>
              <LinkedPaddingControl controls={sides} values={Object.fromEntries(sides.map((side) => [side.key, displayValue(settings[side.key])]))} onPatch={(patch) => onPatch ? onPatch(patch) : Object.entries(patch).forEach(([key, value]) => onChange(key, value))} />
              {sides[0].description && <SettingHint text={sides[0].description} />}
            </div>
          );
          // The box takes the place of the first side; the other sides are part of it.
          return partControls.flatMap((control) => control === sides[0] ? [box] : sides.includes(control as typeof sides[number]) ? [] : [renderControl(control)]);
        };
        const contents = grouped.map(renderControl);
        // Controls with sub-headings (Layout, Typography, Padding…) get one titled part per heading, like Shopify's panel.
        const parts: Array<{ heading: string; controls: ControlDefinition[] }> = [];
        if (grouped.some((control) => control.heading)) {
          for (const control of grouped) {
            const heading = control.heading ?? label;
            const last = parts[parts.length - 1];
            if (last?.heading === heading) last.controls.push(control);
            else parts.push({ heading, controls: [control] });
          }
        }
        // Advanced (free-form styling, custom CSS) stays folded away until the merchant opens it.
        if (id === "advanced") {
          const body = parts.length
            ? parts.map((part, index) => <section key={`${id}-${index}`} className="space-y-4"><h3 className="text-[13px] font-semibold text-foreground">{part.heading}</h3>{renderPart(part.controls)}</section>)
            : contents;
          return <details key={id} className="group/advanced -mx-4 border-t border-border px-4 pt-4"><summary className="flex cursor-pointer list-none items-center justify-between rounded-md text-[13px] font-semibold text-foreground [&::-webkit-details-marker]:hidden"><h2 className="inline text-[13px] font-semibold">Advanced</h2><ChevronDown size={16} aria-hidden="true" className="text-muted-foreground transition-transform duration-200 group-open/advanced:rotate-180" /></summary><p className="mt-1 text-[12px] text-muted-foreground">Fine-tune spacing, fonts and colours for this section only.</p><div className="te-tree-children mt-4 space-y-6">{body}</div></details>;
        }
        if (parts.length) {
          return parts.map((part, index) => (
            <section key={`${id}-${index}`} className="-mx-4 border-t border-border px-4 pt-4 first:border-t-0 first:pt-0">
              <h2 className="mb-3 text-[13px] font-semibold text-foreground">{part.heading}</h2>
              <div className="space-y-4">{renderPart(part.controls)}</div>
            </section>
          ));
        }
        return (
          <section key={id} className="-mx-4 border-t border-border px-4 pt-4 first:border-t-0 first:pt-0">
            <h2 className="mb-3 text-[13px] font-semibold text-foreground">
              {label}
            </h2>

            <div className="space-y-4">
              {contents}
            </div>
          </section>
        );
      })}
    </div>
  );
}
