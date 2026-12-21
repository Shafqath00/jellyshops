import type { PersonalisationEntry, PersonalisationField, QuantityRule } from "@jelly/storefront-schema";
export type Currency = "INR" | "GBP" | "USD";
export type OrderStatus = "PENDING" | "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "REFUNDED";

export interface StoreTheme {
  accent: string;
  accentSoft: string;
  background: string;
  surface: string;
  text: string;
  displayFont: "serif" | "rounded";
}

export interface Store {
  country?: string;
  /** Contact email shown to shoppers (Settings > General); only set on stores read from the API. */
  contactEmail?: string;
  /** Shipping basics (Settings > Shipping and delivery); absent = home delivery only at `shippingMinor`. */
  accountMode?: AccountMode;
  freeShippingOverMinor?: number | null;
  internationalShippingMinor?: number | null;
  deliveryCountries?: string[];
  /** VAT basics (Settings > Taxes and VAT): prices include VAT; checkout and the footer show it. */
  vatRegistered?: boolean;
  vatNumber?: string | null;
  vatRatePercent?: number;
  id: string;
  businessId: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  currency: Currency;
  published: boolean;
  logoUrl?: string;
  bannerUrl: string;
  shippingMinor: number;
  shippingCopy?: string;
  theme: StoreTheme;
}

import type { StoreDesignDocument } from "@jelly/storefront-schema";

export interface StoreDesignPublication {
  id: string;
  revision: number;
  document: StoreDesignDocument;
  publishedAt: string;
}

export interface StoreDesignRecord {
  storeId: string;
  draftDocument: StoreDesignDocument;
  draftRevision: number;
  currentPublicationId?: string;
  publications: StoreDesignPublication[];
}

export interface ProductVariant {
  trackInventory?: boolean;
  reserved?: number;
  id: string;
  name: string;
  sku: string;
  priceMinor: number;
  compareAtPriceMinor?: number;
  /** Merchant-only cost per item (never sent to shoppers). */
  costMinor?: number;
  unitPricing?: { totalAmount: number; totalUnit: string; baseAmount: number; baseUnit: string };
  barcode?: string;
  /** Merchant-only: warn when this many or fewer are still available. */
  lowStockThreshold?: number;
  /** Packed weight in grams and size in millimetres; for fulfilment and customs. */
  weightGrams?: number;
  lengthMm?: number;
  widthMm?: number;
  heightMm?: number;
  /** ISO 3166-1 alpha-2. */
  countryOfOrigin?: string;
  /** Digits only. */
  hsCode?: string;
  /** False once the merchant stops selling this combination. */
  sellable?: boolean;
  /** The product photo shown first for this combination. */
  mediaId?: string;
  stock: number;
  /** Explicit catalog availability covers untracked inventory, where quantity is unknown. */
  available?: boolean;
  options?: Record<string, string>;
}

export type ProductOptionKind = "variant" | "configuration" | "addon";
export type ProductOptionDisplay = "buttons" | "dropdown" | "color" | "image";

export interface ProductOptionValue {
  id: string;
  label: string;
  priceAdjustmentMinor: number;
  color?: string;
  image?: string;
  isDefault?: boolean;
  position: number;
}

export interface ProductOption {
  id: string;
  name: string;
  type: ProductOptionKind;
  display: ProductOptionDisplay;
  required: boolean;
  position: number;
  values: ProductOptionValue[];
  /** Customer may pick several values (add-ons, extras). Never true for variant axes. */
  multiple?: boolean;
  minSelect?: number;
  maxSelect?: number;
  /** Show this choice only when another choice has one of the listed values. */
  visibleWhen?: ProductOptionCondition;
}

export interface ProductOptionCondition { optionId: string; valueIds: string[]; }

export interface Category {
  id: string;
  storeId: string;
  name: string;
  slug: string;
  parentId?: string;
}

export interface Brand { id: string; storeId: string; name: string; slug?: string; logo?: string; }
export interface Collection { id: string; storeId: string; name: string; slug: string; description?: string; descriptionDoc?: import("@jelly/storefront-schema").RichTextDocument | null; imageUrl?: string; }
export interface CategoryOptionDefinition {
  id: string;
  storeId: string;
  categoryId: string;
  name: string;
  optionKind: ProductOptionKind;
  displayType: ProductOptionDisplay;
  required: boolean;
  position: number;
}

export interface Product {
  productType?: string;
  tags?: string[];
  fulfillmentType?: "PHYSICAL" | "DIGITAL";
  id: string;
  storeId: string;
  name: string;
  slug: string;
  description: string;
  /** Rich text behind `description`; null or absent for plain-text descriptions. */
  descriptionDoc?: import("@jelly/storefront-schema").RichTextDocument | null;
  /** Search engine title and description; empty means the storefront uses the product name and description. */
  seoTitle?: string;
  seoDescription?: string;
  specifications?: Record<string, string>;
  category: string;
  imageUrl: string;
  media?: Array<import("@jelly/storefront-schema").ProductMediaLike & MediaHints>;
  vendor?: string;
  published: boolean;
  archived: boolean;
  featured: boolean;
  variants: ProductVariant[];
  brandId?: string;
  primaryCategoryId?: string;
  additionalCategoryIds?: string[];
  collectionIds?: string[];
  options?: ProductOption[];
  /** Text fields the shopper fills in per cart line. */
  personalisation?: PersonalisationField[];
  /** Minimum order, steps and most per order for each variant; absent = no rule. See storefront-schema quantity-rules.ts. */
  quantityRule?: QuantityRule | null;
  inventoryOptionIds?: string[];
  compareAtPriceMinor?: number;
}

export interface CustomerAddress {
  line1: string;
  line2?: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
}

export interface CustomerInput {
  name: string;
  email: string;
  phone: string;
  address: CustomerAddress;
}

export interface Customer extends CustomerInput {
  id: string;
  storeId: string;
  createdAt: string;
}

export interface CartItem {
  variantId: string;
  quantity: number;
  configurationSelections?: ConfiguredOptionSelection[];
  /** Text the shopper typed for this line (engraving, gift message); see storefront-schema personalisation.ts. */
  personalisation?: PersonalisationEntry[];
  unitPriceMinor?: number;
}

export interface ConfiguredOptionSelection { optionId: string; valueId: string; }

export interface Cart {
  id: string;
  storeId: string;
  items: CartItem[];
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  imageUrl: string;
  unitPriceMinor: number;
  quantity: number;
  configurationSelections?: OrderConfigurationSelection[];
}

export interface OrderConfigurationSelection { optionId: string; valueId: string; optionName: string; valueLabel: string; priceAdjustmentMinor: number; }

export interface Order {
  id: string;
  number: string;
  storeId: string;
  customerId: string;
  customerSnapshot: CustomerInput;
  items: OrderItem[];
  subtotalMinor: number;
  shippingMinor: number;
  totalMinor: number;
  currency: Currency;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentId: string;
  inventoryRestored: boolean;
  createdAt: string;
}

export interface ShopState {
  version: number;
  activeStoreId: string;
  stores: Store[];
  products: Product[];
  categories: Category[];
  brands: Brand[];
  collections: Collection[];
  categoryOptionDefinitions: CategoryOptionDefinition[];
  recentCategoryIdsByStore?: Record<string, string[]>;
  customers: Customer[];
  carts: Cart[];
  orders: Order[];
  storeDesigns: StoreDesignRecord[];
}

const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: []
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return allowedTransitions[from].includes(to);
}

export function nextOrderStatus(status: OrderStatus): OrderStatus | undefined {
  return allowedTransitions[status].find((next) => next !== "CANCELLED");
}

export function formatMoney(minor: number, currency: Currency): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(minor / 100);
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function majorToMinor(value: string | number): number {
  const text = String(value).trim();
  if (!/^-?\d+(?:\.\d{0,2})?$/.test(text)) return Number.NaN;
  const sign = text.startsWith("-") ? -1 : 1;
  const unsigned = text.replace(/^-/, "");
  const [whole, fraction = ""] = unsigned.split(".");
  return sign * (Number(whole) * 100 + Number(fraction.padEnd(2, "0")));
}

export function minorToMajor(minor: number): string {
  if (!Number.isFinite(minor)) return "0.00";
  return (minor / 100).toFixed(2);
}

export function getCategoryAncestors(categoryId: string, categories: Category[]): Category[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const result: Category[] = [];
  const visited = new Set<string>();
  let current = byId.get(categoryId);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    result.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return result;
}

export function getCategoryBreadcrumb(categoryId: string, categories: Category[], separator = " › "): string {
  return getCategoryAncestors(categoryId, categories).map((category) => category.name).join(separator);
}

export function getCategoryChildren(categoryId: string | undefined, categories: Category[]): Category[] {
  return categories.filter((category) => (category.parentId ?? undefined) === categoryId);
}

export function getEffectiveCategoryOptionDefinitions(categoryId: string, categories: Category[], definitions: CategoryOptionDefinition[]): CategoryOptionDefinition[] {
  const ancestry = getCategoryAncestors(categoryId, categories);
  const byName = new Map<string, CategoryOptionDefinition>();
  ancestry.forEach((category) => {
    definitions.filter((definition) => definition.categoryId === category.id).forEach((definition) => {
      byName.set(definition.name.trim().toLowerCase(), definition);
    });
  });
  return [...byName.values()].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
}

/** What the media API knows about a stored photo beyond its address: the resized copies that exist and a blur. */
export interface MediaHints { variantWidths?: number[]; placeholder?: string; /** Direct address on the public photo domain. */ publicUrl?: string }

export type AccountMode = "guest" | "optional" | "required";
