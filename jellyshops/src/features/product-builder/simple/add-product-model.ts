import { majorToMinor, type ProductOption, type ProductVariant } from "@/lib/domain";
import { createVariantCombinationKey } from "@/lib/product-variants";
import { hasVariantAxes, isUnlimitedStock, validateSimpleDraft, type DraftErrors, type ProductDraft } from "../draft";
import { parseWeight } from "../shipping";

/** The rules behind the one-page "Add a product" screen, apart from the screen itself. */

/** Text that goes into a price field without its currency sign ("£12" becomes "12"). Commas are left for the merchant to see. */
export const cleanMoney = (text: string) => text.replace(/^[^\d.,-]+/, "").trimEnd();

/** Prices, cost, weight and stock counting are asked once here, but are saved on every size and colour. */
export type SharedField = "price" | "compareAtPrice" | "cost" | "weight" | "trackInventory";

const amount = (text: string) => { const minor = majorToMinor(text); return Number.isFinite(minor) && minor >= 0 ? minor : undefined; };
const basePrice = (draft: ProductDraft) => amount(draft.price) ?? 0;

function sharedValues(draft: ProductDraft, field: SharedField): Partial<ProductVariant> {
  if (field === "price") return { priceMinor: basePrice(draft) };
  if (field === "compareAtPrice") return { compareAtPriceMinor: amount(draft.compareAtPrice) || undefined };
  if (field === "cost") return { costMinor: draft.cost.trim() ? amount(draft.cost) : undefined };
  if (field === "weight") return { weightGrams: parseWeight(draft.shipping).value ?? undefined };
  return { trackInventory: draft.trackInventory !== false };
}

/** The versions sold at the price above them. Taken when the merchant starts typing, so a price passed on the way ("1", "12") never catches a version that has its own. */
export const priceFollowers = (draft: ProductDraft): ReadonlySet<string> => new Set(draft.variants.filter((variant) => variant.priceMinor === basePrice(draft)).map((variant) => createVariantCombinationKey(variant.options ?? {})));

/** After one shared field changed: every version follows it. A version with a price of its own keeps that price. */
export function shareField(before: ProductDraft, after: ProductDraft, field: SharedField, followers = priceFollowers(before)): ProductDraft {
  if (!hasVariantAxes(after)) return after;
  const values = sharedValues(after, field);
  return { ...after, variants: after.variants.map((variant) => field === "price" && !followers.has(createVariantCombinationKey(variant.options ?? {})) ? variant
    // Stock that was never counted has no number yet; counting starts at none.
    : { ...variant, ...values, ...(field === "trackInventory" && values.trackInventory && isUnlimitedStock(variant.stock) ? { stock: 0 } : {}) }) };
}

/** Versions that were just made take the shared fields; the ones already there are left as they are. */
export function shareWithNew(draft: ProductDraft, known: ReadonlySet<string>): ProductDraft {
  if (!hasVariantAxes(draft)) return draft;
  const values = Object.assign({}, ...(["price", "compareAtPrice", "cost", "weight", "trackInventory"] as const).map((field) => sharedValues(draft, field))) as Partial<ProductVariant>;
  return { ...draft, variants: draft.variants.map((variant) => known.has(variant.id) ? variant : { ...variant, ...values }) };
}

/** The shared rules skip these fields once there are versions; on this page they are still on screen, so they are still checked. */
export function sharedFieldErrors(draft: ProductDraft): DraftErrors {
  if (!hasVariantAxes(draft)) return {};
  const { compareAtPrice, cost, weight } = validateSimpleDraft({ ...draft, options: [], variants: [] });
  return Object.fromEntries(Object.entries({ compareAtPrice, cost, weight }).filter(([, message]) => message));
}

/** The two things a product needs, asked for in this page's own words. */
export function inPlainWords(errors: DraftErrors): DraftErrors {
  return {
    ...errors,
    ...(errors.title ? { title: "Give it a name so shoppers can find it." } : {}),
    ...(errors.price ? { price: "Add a price, like 12.00." } : {}),
    ...(errors.compareAtPrice ? { compareAtPrice: "The price before should be higher than what shoppers pay now." } : {}),
    ...(errors.cost ? { cost: "Use a number, like 4.50." } : {}),
  };
}

export const QUICK_CHOICES: Record<"size" | "colour", Array<{ label: string; color?: string }>> = {
  size: [{ label: "Small" }, { label: "Medium" }, { label: "Large" }],
  colour: [{ label: "Blue", color: "#2f5bff" }, { label: "White", color: "#ffffff" }, { label: "Black", color: "#111111" }, { label: "Green", color: "#2f7d4f" }, { label: "Red", color: "#c92a1f" }],
};
const lower = (text: string) => text.trim().toLowerCase();

export function choiceKind(option: Pick<ProductOption, "name">): "size" | "colour" | null {
  const name = lower(option.name);
  return name === "size" ? "size" : name === "colour" || name === "color" ? "colour" : null;
}

/** Small, Medium, Large stay in that order however they were picked; the merchant's own values follow. */
export function inQuickOrder(option: ProductOption): ProductOption {
  const kind = choiceKind(option);
  if (!kind) return option;
  const rank = (label: string) => { const index = QUICK_CHOICES[kind].findIndex((item) => lower(item.label) === lower(label)); return index < 0 ? QUICK_CHOICES[kind].length : index; };
  return { ...option, values: [...option.values].sort((a, b) => rank(a.label) - rank(b.label) || a.position - b.position).map((value, position) => ({ ...value, position })) };
}

/** Reads one line of the "Material: Cotton" list. */
export function specLine(text: string | undefined, name: string): string {
  const line = (text ?? "").split("\n").find((entry) => lower(entry.split(":")[0]) === lower(name));
  return line ? line.slice(line.indexOf(":") + 1).replace(/^ /, "") : "";
}

/** Writes one line of that list and leaves the others alone. An empty value removes the line. */
export function withSpecLine(text: string | undefined, name: string, value: string): string {
  const lines = (text ?? "").split("\n").filter((entry) => entry.trim());
  const at = lines.findIndex((entry) => lower(entry.split(":")[0]) === lower(name));
  const next = value ? [`${name}: ${value.replace(/\n/g, " ")}`] : [];
  if (at < 0) return [...lines, ...next].join("\n");
  return [...lines.slice(0, at), ...next, ...lines.slice(at + 1)].join("\n");
}

/** "Size: " and friends, put on a new line at the end of the description. */
export const LINE_STARTERS = [{ label: "size", text: "Size: " }, { label: "material", text: "Made from: " }, { label: "care", text: "Care: " }];
export const withStarter = (description: string, text: string) => `${description.trimEnd()}${description.trim() ? "\n" : ""}${text}`;

export type TipId = "start" | "name" | "description" | "photo" | "price" | "was" | "cost" | "stock" | "choices" | "delivery" | "file" | "collection" | "weight" | "sku" | "care" | "message" | "google";
export const TIPS: Record<TipId, { title: string; text: string }> = {
  start: { title: "You only need two things", text: "A name and a price. Everything else can wait." },
  name: { title: "Say what it is", text: "Use the words a shopper would type, like “Blue enamel mug”." },
  description: { title: "Two or three sentences", text: "Say what it’s made of, how big it is, and what it’s good for." },
  photo: { title: "Stand near a window", text: "Daylight and a plain background beat any filter." },
  price: { title: "Not sure what to charge?", text: "Add up materials, your time and postage, then look at what similar shops ask." },
  was: { title: "Only for a real sale", text: "The old price shows crossed out beside the new one." },
  cost: { title: "Just for you", text: "Shoppers never see this. We use it to show what you make." },
  stock: { title: "We count down for you", text: "Each order takes one away. At zero, the product shows as sold out." },
  choices: { title: "Pick what you sell", text: "We make every mix for you, so you only fill in the stock." },
  delivery: { title: "One charge for your whole shop", text: "You set it once in Settings, under Shipping and delivery." },
  file: { title: "Sent as soon as they pay", text: "Shoppers get a private link by email. Nobody can download it without paying." },
  collection: { title: "Like a shelf in your shop", text: "Collections group products together so shoppers can browse them." },
  weight: { title: "Weigh it packed", text: "Include the box. It is saved with each order, for postage and customs forms." },
  sku: { title: "Your own code", text: "Useful for finding it on a shelf. Leave it out if you don’t use codes." },
  care: { title: "Shoppers look for this", text: "It shows as a small table under the description." },
  message: { title: "For engraving or gifts", text: "Shoppers type this on the product page, and you see it on the order." },
  google: { title: "We write this for you", text: "Google uses the name and description unless you change them here." },
};
