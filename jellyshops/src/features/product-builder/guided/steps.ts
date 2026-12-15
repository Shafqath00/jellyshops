import type { DraftErrors } from "../draft";

/** The seven screens of the guided "Add product" flow, in order. */
export const GUIDED_STEPS = ["basics", "photos", "description", "price", "choices", "stock", "review"] as const;
export type GuidedStep = (typeof GUIDED_STEPS)[number];

export const STEP_LABELS: Record<GuidedStep, string> = {
  basics: "Basics",
  photos: "Photos",
  description: "Description",
  price: "Price",
  choices: "Sizes and colours",
  stock: "Stock and delivery",
  review: "Review",
};

/** Steps a merchant may skip: nothing on them is needed to sell. */
export const OPTIONAL_STEPS: ReadonlySet<GuidedStep> = new Set(["photos", "description"]);

/** The step label changes for downloads, which have no stock or delivery to set. */
export function stepLabel(step: GuidedStep, physical: boolean): string {
  return step === "stock" && !physical ? "Download file" : STEP_LABELS[step];
}

type Field = keyof DraftErrors;
type Place = { step: GuidedStep; /** True when the field lives behind the step's "More options" panel. */ more: boolean };

/** Where each field the draft can complain about is shown, so a save problem opens the right screen. */
export const FIELD_PLACES: Record<Field, Place> = {
  title: { step: "basics", more: false },
  categoryId: { step: "basics", more: true },
  imageUrl: { step: "photos", more: false },
  description: { step: "description", more: false },
  price: { step: "price", more: false },
  compareAtPrice: { step: "price", more: false },
  cost: { step: "price", more: true },
  unitPricing: { step: "price", more: true },
  stock: { step: "stock", more: false },
  sku: { step: "stock", more: true },
  barcode: { step: "stock", more: true },
  lowStockThreshold: { step: "stock", more: true },
  weight: { step: "stock", more: true },
  dimensions: { step: "stock", more: true },
  hsCode: { step: "stock", more: true },
  handle: { step: "review", more: true },
  published: { step: "review", more: false },
  personalisation: { step: "review", more: true },
  quantityRule: { step: "review", more: true },
};

/** Fields shown up front on a step: Continue stops while one of them has a problem. */
export function blockingFields(step: GuidedStep, combinations: boolean): Field[] {
  return (Object.keys(FIELD_PLACES) as Field[]).filter((field) => {
    const place = FIELD_PLACES[field];
    if (place.step !== step || place.more) return false;
    // With sizes or colours, price and stock are set per combination, so the single fields never block.
    if (combinations && field === "stock") return false;
    return true;
  });
}

/** The first problem among a step's up-front fields, or null when the merchant can carry on. */
export function stepProblem(step: GuidedStep, fields: DraftErrors, combinations: boolean): Field | null {
  return blockingFields(step, combinations).find((field) => Boolean(fields[field])) ?? null;
}

/** Steps the merchant may jump to: any step already reached. */
export const canVisit = (target: number, furthest: number) => target >= 0 && target <= furthest;
