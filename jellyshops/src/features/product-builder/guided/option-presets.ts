import type { ProductOption, ProductVariant } from "@/lib/domain";
import { newChoice, newValue } from "../choices";

/** The kinds of choice most shops need, offered as one-click starts in the guided flow. */
export type PresetId = "size" | "colour" | "material" | "style";

export const OPTION_PRESETS: Array<{ id: PresetId; name: string; hint: string; display: ProductOption["display"] }> = [
  { id: "size", name: "Size", hint: "S, M, L", display: "buttons" },
  { id: "colour", name: "Colour", hint: "Black, Oat", display: "color" },
  { id: "material", name: "Material", hint: "Cotton, Linen", display: "buttons" },
  { id: "style", name: "Style", hint: "Classic, Slim", display: "buttons" },
];

/** Values offered as quick-add chips, by choice name. Colours carry their swatch. */
const QUICK_VALUES: Record<string, Array<{ label: string; color?: string }>> = {
  size: ["XS", "S", "M", "L", "XL", "XXL"].map((label) => ({ label })),
  colour: [
    { label: "Black", color: "#111111" }, { label: "White", color: "#ffffff" }, { label: "Grey", color: "#8a8a8a" },
    { label: "Navy", color: "#1f2a44" }, { label: "Beige", color: "#d8c7a8" }, { label: "Green", color: "#3c7a4a" },
    { label: "Red", color: "#c0392b" }, { label: "Pink", color: "#f2a6b8" },
  ],
  material: ["Cotton", "Linen", "Wool", "Leather"].map((label) => ({ label })),
};
QUICK_VALUES.color = QUICK_VALUES.colour;

const key = (name: string) => name.trim().toLowerCase();

/** Quick-add chips for a choice: only values it does not have yet. */
export function quickValues(option: ProductOption) {
  const have = new Set(option.values.map((value) => key(value.label)));
  return (QUICK_VALUES[key(option.name)] ?? []).filter((value) => !have.has(key(value.label)));
}

/** Adds one quick value (with its swatch for colours). */
export function withQuickValue(option: ProductOption, value: { label: string; color?: string }): ProductOption {
  return { ...option, values: [...option.values, { ...newValue(value.label, option.values.length), ...(value.color ? { color: value.color } : {}) }] };
}

/** A new choice that needs its own stock, started from a preset. Starts empty: the merchant picks the values. */
export function choiceFromPreset(id: PresetId, position: number): ProductOption {
  const preset = OPTION_PRESETS.find((item) => item.id === id)!;
  return { ...newChoice(position, "variant"), name: preset.name, display: preset.display };
}

/** Presets not added yet (by name). */
export function unusedPresets(options: ProductOption[]) {
  return OPTION_PRESETS.filter((preset) => !options.some((option) => key(option.name) === key(preset.name)));
}

/** "3 sizes × 2 colours = 6 versions", for the choices that need their own stock. */
export function versionsSentence(options: ProductOption[]): string | null {
  const axes = options.filter((option) => option.type === "variant" && option.values.length > 0);
  if (axes.length === 0) return null;
  const total = axes.reduce((count, option) => count * option.values.length, 1);
  const parts = axes.map((option) => `${option.values.length} ${plural(option.name.trim().toLowerCase() || "option", option.values.length)}`);
  return `${parts.join(" × ")} = ${total} ${total === 1 ? "version" : "versions"}`;
}

function plural(word: string, count: number) {
  if (count === 1) return word;
  if (/(s|x|ch|sh)$/.test(word)) return `${word}es`;
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

/** Versions grouped under the first choice's values (e.g. all Black versions together), when there are two or more choices. */
export function groupVersions(options: ProductOption[], variants: ProductVariant[]): Array<{ label: string | null; variants: ProductVariant[] }> {
  const axes = options.filter((option) => option.type === "variant" && option.values.length > 0);
  if (axes.length < 2) return [{ label: null, variants }];
  const first = axes[0];
  return first.values
    .map((value) => ({ label: value.label, variants: variants.filter((variant) => variant.options?.[first.id] === value.id) }))
    .filter((group) => group.variants.length > 0);
}

/** The value labels of one version, in choice order ("M", "Black"). */
export function versionParts(options: ProductOption[], variant: ProductVariant): string[] {
  return options
    .filter((option) => option.type === "variant")
    .map((option) => option.values.find((value) => value.id === variant.options?.[option.id])?.label)
    .filter((label): label is string => Boolean(label));
}
