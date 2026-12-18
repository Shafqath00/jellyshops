/**
 * Starters once tied some home page words and photos to "Make it yours" answers (brand-kit bindings with a
 * fallback). That wizard is gone: stores get the plain words and photos, which the editor edits directly.
 */
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export const isBrandBinding = (value: unknown): value is { kind: "dynamic"; binding: { kind: "brand" }; fallback: unknown } =>
  isRecord(value) && value.kind === "dynamic" && isRecord(value.binding) && value.binding.kind === "brand";

/** A copy of the value with every brand-kit binding replaced by the words or photo it falls back to. */
export function withoutBrandBindings<T>(value: T): T {
  const strip = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(strip);
    if (isBrandBinding(item)) return strip(item.fallback);
    return isRecord(item) ? Object.fromEntries(Object.entries(item).map(([key, entry]) => [key, strip(entry)])) : item;
  };
  return strip(value) as T;
}
