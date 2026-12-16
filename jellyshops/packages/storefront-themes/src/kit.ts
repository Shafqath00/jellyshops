/**
 * Store kits: the content slots a template asks its merchant for (docs/plans/2026-12-16-simple-launch-architecture.md,
 * phase 2). A complete theme may ship `themes/<id>/kit.json`; its starter points sections at the slots with
 * `{ kind: "brand", slot }` bindings, so the merchant fills each slot once and every place that uses it follows.
 *
 * Imported from `@jelly/storefront-themes/kit` only (backend, admin and tests): shoppers never download it.
 */
import { kitDefinitionSchema, type KitDefinition } from "@jelly/storefront-schema";
import { discoveredKits } from "./themes/kits.generated.js";

export function listKitThemeIds(): string[] {
  return Object.keys(discoveredKits).sort();
}

/** The kit of a theme (a fresh copy), or null when the theme has none or its file is broken. */
export function getKit(themeId: string): KitDefinition | null {
  const raw = (discoveredKits as Record<string, unknown>)[themeId];
  if (!raw) return null;
  const parsed = kitDefinitionSchema.safeParse(raw);
  return parsed.success ? structuredClone(parsed.data) : null;
}

/** Plain-language problems with a kit, for tests and the theme validator. Empty when it is sound. */
export function kitProblems(raw: unknown): string[] {
  const parsed = kitDefinitionSchema.safeParse(raw);
  return parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join(".") || "kit"}: ${issue.message}`);
}

/** Brand slot ids a starter's bindings point at, so a test can check each exists in the kit. */
export function brandSlotsUsed(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) { for (const item of value) brandSlotsUsed(item, found); return found; }
  if (!value || typeof value !== "object") return found;
  const record = value as Record<string, unknown>;
  if (record.kind === "brand" && typeof record.slot === "string") found.add(record.slot);
  for (const item of Object.values(record)) brandSlotsUsed(item, found);
  return found;
}
