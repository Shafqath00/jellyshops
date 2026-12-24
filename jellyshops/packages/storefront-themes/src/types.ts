import type { GlobalSettings, PageType, SectionNode, ThemeId } from "@jelly/storefront-schema";
import type { ComponentType, ReactNode } from "react";
import type { V4StarterPack } from "@jelly/storefront-registry";
import type { ThemeSectionProps } from "./themes/example-boutique/hero.js";

export interface ThemeTokens {
  colors: { primary: string; background: string; text: string; surface: string; accent: string };
  typography: { display: string; body: string };
  radii: { button: string; card: string };
  spacing: { section: string; container: string };
  cardShadow: string;
}
export interface ThemeAsset { id: string; path: string }
export interface ThemeFontAsset { id: string; family: string; path?: string; weight?: string | number; style?: string; format?: string }
export interface ThemePreviewAsset { path: string; alt?: string }
export interface ThemeAssetManifest { stylesheets: ThemeAsset[]; scripts: ThemeAsset[]; fonts: ThemeFontAsset[]; icons: ThemeAsset[]; assets: ThemeAsset[]; preview?: ThemePreviewAsset }
export interface StorefrontShellStore { name: string; slug: string; tagline?: string; logoUrl?: string }
export interface StorefrontNavigationItem { label: string; href: string }
export interface StorefrontHeaderProps { store: StorefrontShellStore; navigation: StorefrontNavigationItem[]; cartCount: number; settings: Record<string, unknown>; onCartOpen(): void }
export interface StorefrontFooterProps { store: StorefrontShellStore; settings: Record<string, unknown> }
export interface StorefrontCartProps { open: boolean; itemCount: number; settings: Record<string, unknown>; children: ReactNode; onClose(): void }
export interface StorefrontLayoutProps { store: StorefrontShellStore; settings: Record<string, unknown>; header: ReactNode; footer: ReactNode; cart: ReactNode; children: ReactNode }
export interface StorefrontProductCardView { id: string; name: string; slug: string; category: string; imageUrl: string; price: string; soldOut: boolean; lowStock: boolean; href: string }
export interface StorefrontCollectionProps { store: StorefrontShellStore; settings: Record<string, unknown>; products: StorefrontProductCardView[]; categories: string[]; selectedCategory?: string; allHref: string; categoryHref(category: string): string }
export interface StorefrontProductOptionValue { id: string; label: string; priceAdjustment?: string; selected: boolean }
export interface StorefrontProductOption { id: string; name: string; required: boolean; values: StorefrontProductOptionValue[] }
export interface StorefrontProductProps { store: StorefrontShellStore; settings: Record<string, unknown>; product: { name: string; category: string; description: string; imageUrl: string; gallery?: ReactNode; specifications?: Record<string, string> }; price: string; compareAtPrice?: string; shippingCopy?: string; availableText: string; options: StorefrontProductOption[]; backHref: string; variantAvailable: boolean; requiredMissing: boolean; added: boolean; onSelectOption(optionId: string, valueId: string): void; onAddToCart(): void }
export type StorefrontSearchResultView = StorefrontProductCardView;
export interface StorefrontSearchProps { store: StorefrontShellStore; settings: Record<string, unknown>; query: string; results: StorefrontSearchResultView[]; shopHref: string }
export interface StorefrontCartLineView { id: string; productName: string; variantName: string; imageUrl: string; quantity: number; unitPrice: string; lineTotal: string; canIncrease: boolean; options: string[] }
export interface StorefrontCartPageProps { store: StorefrontShellStore; settings: Record<string, unknown>; lines: StorefrontCartLineView[]; subtotal: string; shopHref: string; checkoutHref: string; onDecrease(id: string): void; onIncrease(id: string): void }
export interface StorefrontCheckoutProps { store: StorefrontShellStore; settings: Record<string, unknown>; children: ReactNode }
export interface StorefrontOrderProps { store: StorefrontShellStore; settings: Record<string, unknown>; children: ReactNode }
export interface StorefrontContentPageProps { store: StorefrontShellStore; settings: Record<string, unknown>; pageSlug: string; children: ReactNode }
export interface ThemeShellComponents { Layout?: ComponentType<StorefrontLayoutProps>; Header?: ComponentType<StorefrontHeaderProps>; Footer?: ComponentType<StorefrontFooterProps>; CartPanel?: ComponentType<StorefrontCartProps>; CollectionPage?: ComponentType<StorefrontCollectionProps>; ProductPage?: ComponentType<StorefrontProductProps>; SearchPage?: ComponentType<StorefrontSearchProps>; CartPage?: ComponentType<StorefrontCartPageProps>; CheckoutPage?: ComponentType<StorefrontCheckoutProps>; OrderPage?: ComponentType<StorefrontOrderProps>; ContentPage?: ComponentType<StorefrontContentPageProps> }
export interface ThemeDefinition { id: ThemeId; label: string; tokens: ThemeTokens; sectionVariants: Record<string, string>; manifest: unknown; sectionOverrides: Record<string, ComponentType<ThemeSectionProps>>; components?: ThemeShellComponents }
export type ResolvedDesignTokens = Record<string, string>;
export type { GlobalSettings };

/** The parts of theme.json that run-time registration and starter packs read; the full shape is checked by the manifest schema. */
export interface ThemeManifestInput {
  id: string;
  name: string;
  version: string;
  description?: string;
  previewAsset?: string;
  assets?: { preview?: { path?: string } } & Record<string, unknown>;
  sections?: unknown[];
  settingsDefaults?: { colors?: Record<string, string>; typography?: Record<string, string> } & Record<string, unknown>;
  [key: string]: unknown;
}

/** Header, footer and overlay groups of a starter: keys of its `globalSections`, in order. */
export interface StarterGroups { header: string[]; footer: string[]; overlay?: string[] }

/** A theme folder found under src/themes/: its manifest (theme.json) and optional starter content (starter.json). */
/** A starter layout a theme used before: shared sections and templates exactly as the starter had them. */
export interface ThemeLayoutRevision {
  revision: number;
  label: string;
  globalSections: Record<string, SectionNode>;
  groups?: StarterGroups;
  templates: Record<string, { type: PageType; sections: Array<{ kind: "inline"; section: SectionNode } | { kind: "global"; globalSectionId: string }> }>;
}

export interface ThemeLayoutHistory {
  revisions: ThemeLayoutRevision[];
}

export interface DiscoveredTheme {
  manifest: ThemeManifestInput;
  /** The starter brings its own header and footer (worked out by the theme index script, so store pages need no starter). */
  ownChrome?: boolean;
  starter?: {
    /** Optional main menu; without it the store starts with Home and Search. */
    menus?: V4StarterPack["menus"];
    globalSections: Record<string, SectionNode>;
    /** Shared sections drawn on every page; the templates then hold page sections only. */
    groups?: StarterGroups;
    templates: Record<string, { type: PageType; sections: Array<{ kind: "inline"; section: SectionNode } | { kind: "global"; globalSectionId: string }> }>;
  };
  /** Earlier starter layouts, oldest first (`layout-history.json`); the starter itself is the newest. */
  layoutHistory?: ThemeLayoutHistory;
}
