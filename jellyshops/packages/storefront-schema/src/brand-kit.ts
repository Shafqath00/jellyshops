/**
 * Brand kit (docs/plans/2026-12-16-simple-launch-architecture.md, phase 2).
 *
 * A template declares a short list of content slots in its `kit.json`: the few pieces of text, photos and lists the
 * shop needs from its merchant ("Your shop in one line", "Main photo"). The merchant fills each slot once, and every
 * section that points at the slot with `{ kind: "brand", slot }` follows it. Switching template keeps the content,
 * because the new template reads the same slot ids.
 *
 * Used by the backend and the admin only; storefront pages get slot values through the binding-values route.
 */
import { z } from "zod";

export const BRAND_KIT_VERSION = 1;

export const BRAND_SLOT_KINDS = ["text", "photo", "list", "collection"] as const;
export type BrandSlotKind = typeof BRAND_SLOT_KINDS[number];

export const BRAND_LIMITS = {
  slots: 60,
  text: 2000,
  listItems: 12,
  listItem: 200,
  alt: 200,
  mediaId: 120,
  collectionId: 120,
} as const;

export const brandSlotIdSchema = z.string().regex(/^[a-z][A-Za-z0-9]{0,39}$/, "A slot id starts with a lowercase letter and uses letters and digits only.");

/** One slot as a template describes it, in plain words for the merchant. */
export interface KitSlot {
  id: string;
  kind: BrandSlotKind;
  label: string;
  help?: string;
  example?: string | string[];
  max?: number;
  multiline?: boolean;
  required?: boolean;
  /** Photo slots: the shape the design crops to, so the wizard can say what to upload. */
  shape?: "landscape" | "portrait" | "square";
  /** List slots: how many entries the design shows. */
  count?: number;
}

export interface KitDefinition {
  /** Shop type this kit suits (see the plan's list of business types). */
  category?: string;
  slots: KitSlot[];
}

export const kitSlotSchema: z.ZodType<KitSlot> = z.object({
  id: brandSlotIdSchema,
  kind: z.enum(BRAND_SLOT_KINDS),
  label: z.string().min(1).max(80),
  help: z.string().max(200).optional(),
  example: z.union([z.string().max(BRAND_LIMITS.text), z.array(z.string().max(BRAND_LIMITS.listItem)).max(BRAND_LIMITS.listItems)]).optional(),
  max: z.number().int().min(1).max(BRAND_LIMITS.text).optional(),
  multiline: z.boolean().optional(),
  required: z.boolean().optional(),
  shape: z.enum(["landscape", "portrait", "square"]).optional(),
  count: z.number().int().min(1).max(BRAND_LIMITS.listItems).optional(),
}).strict();

export const kitDefinitionSchema: z.ZodType<KitDefinition> = z.object({
  category: z.string().max(40).optional(),
  slots: z.array(kitSlotSchema).max(BRAND_LIMITS.slots),
}).strict().superRefine((kit, context) => {
  const seen = new Set<string>();
  kit.slots.forEach((slot, index) => {
    if (seen.has(slot.id)) context.addIssue({ code: "custom", path: ["slots", index, "id"], message: `Slot "${slot.id}" is listed twice.` });
    seen.add(slot.id);
  });
});

/** What the merchant saved for one slot. A photo points at one of the store's own files. */
export type BrandSlotValue =
  | string
  | string[]
  | { mediaId: string; alt?: string };

export interface BrandKitDocument {
  version: number;
  slots: Record<string, BrandSlotValue>;
}

export const EMPTY_BRAND_KIT: BrandKitDocument = { version: BRAND_KIT_VERSION, slots: {} };

const slotValueSchema = z.union([
  z.string().max(BRAND_LIMITS.text),
  z.array(z.string().max(BRAND_LIMITS.listItem)).max(BRAND_LIMITS.listItems),
  z.object({ mediaId: z.string().min(1).max(BRAND_LIMITS.mediaId), alt: z.string().max(BRAND_LIMITS.alt).optional() }).strict(),
]);

export const brandKitSchema = z.object({
  version: z.literal(BRAND_KIT_VERSION),
  slots: z.record(brandSlotIdSchema, slotValueSchema).refine((slots) => Object.keys(slots).length <= BRAND_LIMITS.slots, "Too many slots."),
}).strict();

export interface BrandKitProblem { path: string; message: string }

/** Strict check used when the merchant saves. Problems are in plain words, with the slot they belong to. */
export function validateBrandKit(input: unknown): { ok: true; value: BrandKitDocument } | { ok: false; problems: BrandKitProblem[] } {
  const parsed = brandKitSchema.safeParse(input);
  if (parsed.success) return { ok: true, value: parsed.data };
  return {
    ok: false,
    problems: parsed.error.issues.map((issue) => ({
      path: issue.path.filter((part) => part !== "slots").join("."),
      message: issue.path.length ? `${issue.message}` : "The brand kit is not in the right shape.",
    })),
  };
}

/** Lenient reader: anything unreadable is dropped, so an old or broken document never breaks a store page. */
export function readBrandKit(raw: unknown): BrandKitDocument {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { version: BRAND_KIT_VERSION, slots: {} };
  const source = (raw as { slots?: unknown }).slots;
  if (!source || typeof source !== "object" || Array.isArray(source)) return { version: BRAND_KIT_VERSION, slots: {} };
  const slots: Record<string, BrandSlotValue> = {};
  for (const [id, value] of Object.entries(source as Record<string, unknown>)) {
    if (!brandSlotIdSchema.safeParse(id).success) continue;
    const checked = slotValueSchema.safeParse(value);
    if (checked.success) slots[id] = checked.data;
    if (Object.keys(slots).length >= BRAND_LIMITS.slots) break;
  }
  return { version: BRAND_KIT_VERSION, slots };
}

/** A slot is filled when it holds visible text, a photo, or at least one non-empty list entry. */
export function slotFilled(value: BrandSlotValue | undefined): boolean {
  if (value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.some((item) => item.trim().length > 0);
  return Boolean(value.mediaId);
}

/** Required slots the merchant has not filled yet, in the order the template lists them. */
export function missingRequiredSlots(kit: KitDefinition, document: BrandKitDocument): KitSlot[] {
  return kit.slots.filter((slot) => slot.required && !slotFilled(document.slots[slot.id]));
}

/** Whether a saved value suits the kind of slot it fills (a photo is not text). */
export function valueSuitsSlot(slot: KitSlot, value: BrandSlotValue): boolean {
  switch (slot.kind) {
    case "text": return typeof value === "string" && (slot.max === undefined || value.length <= slot.max);
    case "collection": return typeof value === "string" && value.length <= BRAND_LIMITS.collectionId;
    case "list": return Array.isArray(value) && (slot.count === undefined || value.length <= slot.count);
    case "photo": return typeof value === "object" && !Array.isArray(value);
  }
}
