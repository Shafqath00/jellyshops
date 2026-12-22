/**
 * Designer theme styles (docs/design-contract.md §2.6): ready-made looks a theme ships, like Shopify's theme styles.
 * A style is a named set of theme settings (colours, colour schemes, fonts, corners). Applying one merges those
 * settings over the store's own and leaves pages, sections and content alone, so styles switch without losing
 * content. The first style of each theme is its default look.
 *
 * A theme with presets (theme-presets.ts) offers their settings here, so a store can also change to another look without
 * replacing its pages.
 */
import { getThemeDefinition } from "./theme-registry.js";
import { listThemePresets, presetPackId } from "./theme-presets.js";

export interface ThemeStyle {
  id: string;
  name: string;
  description: string;
  /** Four colours for the style's swatch: background, text, button, accent. */
  swatches: [string, string, string, string];
  /** Theme settings this style sets (a part of the theme's settings, merged over the store's own). */
  settings: Record<string, unknown>;
  /** The starter pack with this look's own words, photos and menu (themes with presets only). */
  packId?: string;
}

interface Palette { background: string; surface: string; text: string; secondary: string; primary: string; accent: string; dark: string; darkText: string; soft: string }

/**
 * Colours plus the four base colour schemes that follow from them: page, soft, raised and dark. The dark scheme goes
 * in the slot the theme uses for it (Minimal: scheme 4, Avenue: scheme 3), because the older "Dark" background maps to
 * that slot (`legacySchemeMap`).
 */
function palette(colors: Palette, raised = "#ffffff", darkSlot: "scheme3" | "scheme4" = "scheme4", raisedButtonText = raised) {
  const lightSlot = darkSlot === "scheme4" ? "scheme3" : "scheme4";
  return {
    colors: { background: colors.background, surface: colors.surface, text: colors.text, secondary: colors.secondary, primary: colors.primary, accent: colors.accent },
    colorSchemes: {
      scheme1: { background: colors.background, text: colors.text, button: colors.primary, buttonText: colors.background },
      scheme2: { background: colors.soft, text: colors.text, button: colors.primary, buttonText: colors.background },
      [lightSlot]: { background: raised, text: colors.text, button: colors.primary, buttonText: raisedButtonText },
      [darkSlot]: { background: colors.dark, text: colors.darkText, button: colors.darkText, buttonText: colors.dark },
    },
  };
}

const minimal: ThemeStyle[] = [
  {
    id: "warm-sand", name: "Warm sand", description: "The original: warm white, charcoal and sand.",
    swatches: ["#faf9f7", "#1c1b19", "#1c1b19", "#ece7de"],
    settings: { ...palette({ background: "#faf9f7", surface: "#ffffff", text: "#1c1b19", secondary: "#6b665f", primary: "#1c1b19", accent: "#ece7de", dark: "#1c1b19", darkText: "#faf9f7", soft: "#ece7de" }), typography: { headingFont: "Fraunces", bodyFont: "Inter" }, buttons: { radius: "square" } },
  },
  {
    id: "ink-and-paper", name: "Ink and paper", description: "Crisp black and white with a classic serif.",
    swatches: ["#ffffff", "#111111", "#111111", "#f1f1ef"],
    settings: { ...palette({ background: "#ffffff", surface: "#f7f7f5", text: "#111111", secondary: "#5c5c5c", primary: "#111111", accent: "#f1f1ef", dark: "#111111", darkText: "#ffffff", soft: "#f1f1ef" }, "#f7f7f5"), typography: { headingFont: "Libre Baskerville", bodyFont: "Inter" }, buttons: { radius: "square" } },
  },
  {
    id: "sage", name: "Sage", description: "Soft greens and a rounded, friendly feel.",
    swatches: ["#f6f7f2", "#22281f", "#3f5a3a", "#dfe5d5"],
    settings: { ...palette({ background: "#f6f7f2", surface: "#ffffff", text: "#22281f", secondary: "#5a6354", primary: "#3f5a3a", accent: "#dfe5d5", dark: "#2e3a2b", darkText: "#f6f7f2", soft: "#dfe5d5" }), typography: { headingFont: "Lora", bodyFont: "DM Sans" }, buttons: { radius: "rounded" } },
  },
  {
    id: "blush", name: "Blush", description: "Warm pinks with an elegant display serif.",
    swatches: ["#fdf7f5", "#2a1f1f", "#7a3b45", "#f3e1dc"],
    settings: { ...palette({ background: "#fdf7f5", surface: "#ffffff", text: "#2a1f1f", secondary: "#6e5a58", primary: "#7a3b45", accent: "#f3e1dc", dark: "#3a2326", darkText: "#fdf7f5", soft: "#f3e1dc" }), typography: { headingFont: "Playfair Display", bodyFont: "Nunito Sans" }, buttons: { radius: "pill" } },
  },
];

const avenue: ThemeStyle[] = [
  {
    id: "gallery", name: "Gallery", description: "The original: white space and charcoal.",
    swatches: ["#ffffff", "#2b2f33", "#2b2f33", "#f2f2f0"],
    settings: { ...palette({ background: "#ffffff", surface: "#f2f2f0", text: "#2b2f33", secondary: "#666b70", primary: "#2b2f33", accent: "#f2f2f0", dark: "#2b2f33", darkText: "#ffffff", soft: "#f2f2f0" }, "#e9e4dc", "scheme3", "#ffffff"), typography: { headingFont: "Inter", bodyFont: "Inter" } },
  },
  {
    id: "midnight", name: "Midnight", description: "A dark store with light text, for evening collections.",
    swatches: ["#15171a", "#f2f2f0", "#f2f2f0", "#23272c"],
    settings: { ...palette({ background: "#15171a", surface: "#23272c", text: "#f2f2f0", secondary: "#b9bcc0", primary: "#f2f2f0", accent: "#23272c", dark: "#f2f2f0", darkText: "#15171a", soft: "#23272c" }, "#1d2024", "scheme3"), typography: { headingFont: "Space Grotesk", bodyFont: "Inter" } },
  },
  {
    id: "stone", name: "Stone", description: "Warm neutrals and a refined serif.",
    swatches: ["#f7f4ef", "#2d2924", "#2d2924", "#e9e2d6"],
    settings: { ...palette({ background: "#f7f4ef", surface: "#efe9df", text: "#2d2924", secondary: "#6b6359", primary: "#2d2924", accent: "#e9e2d6", dark: "#2d2924", darkText: "#f7f4ef", soft: "#e9e2d6" }, "#ffffff", "scheme3"), typography: { headingFont: "Cormorant Garamond", bodyFont: "Work Sans" } },
  },
  {
    id: "coastal", name: "Coastal", description: "Cool blues and clean sans-serif type.",
    swatches: ["#f6f9fb", "#14283a", "#1f4e79", "#dde8f0"],
    settings: { ...palette({ background: "#f6f9fb", surface: "#ffffff", text: "#14283a", secondary: "#4f6578", primary: "#1f4e79", accent: "#dde8f0", dark: "#14283a", darkText: "#f6f9fb", soft: "#dde8f0" }, "#ffffff", "scheme3"), typography: { headingFont: "Manrope", bodyFont: "Manrope" } },
  },
];

/**
 * Resthaven (beds and bedroom), the bright edition (RESEARCH.md): light bands that sections switch between, a night
 * band in scheme 4. "Midnight oat" keeps the theme's earlier dark look for stores that want it back.
 */
type SchemeRow = [name: string, background: string, text: string, button: string, buttonText: string];
function brightLook(colors: Omit<Palette, "dark" | "darkText" | "soft">, rows: [SchemeRow, SchemeRow, SchemeRow, SchemeRow]) {
  const colorSchemes = Object.fromEntries(rows.map(([name, background, text, button, buttonText], index) => [`scheme${index + 1}`, { name, background, text, button, buttonText }]));
  return { colors, colorSchemes };
}
const resthaven: ThemeStyle[] = [
  {
    id: "morning-sky", name: "Morning sky", description: "Linen, sky blue and sunset coral: bright and calm.",
    swatches: ["#FBF7F1", "#1F2A44", "#3D6E96", "#F2A488"],
    settings: { ...brightLook({ background: "#FBF7F1", surface: "#FFFFFF", text: "#1F2A44", secondary: "#5A6478", primary: "#3D6E96", accent: "#B5452B" }, [["Linen", "#FBF7F1", "#1F2A44", "#3D6E96", "#FFFFFF"], ["Sky", "#E3EEF7", "#1F2A44", "#1F2A44", "#FBF7F1"], ["Blush", "#F8E6DE", "#1F2A44", "#B5452B", "#FFFFFF"], ["Night", "#1F2A44", "#FBF7F1", "#F2A488", "#1F2A44"]]), typography: { headingFont: "Fraunces", bodyFont: "Figtree" }, buttons: { radius: "pill" } },
  },
  {
    // Bright retail look (Express Bed, 2026-11-20): white page, cool cloud bands, cobalt buttons, a butter promo band
    // and a navy night band. Every text/background pair is WCAG AA (theme-styles.test.ts checks them).
    id: "fresh-cobalt", name: "Fresh cobalt", description: "Crisp white, cobalt blue and sunny butter: bright and confident.",
    swatches: ["#FFFFFF", "#13213F", "#2453D4", "#FFD866"],
    settings: { ...brightLook({ background: "#FFFFFF", surface: "#FFFFFF", text: "#13213F", secondary: "#4A5875", primary: "#2453D4", accent: "#C2410C" }, [["White", "#FFFFFF", "#13213F", "#2453D4", "#FFFFFF"], ["Cloud", "#EEF3FC", "#13213F", "#13213F", "#FFFFFF"], ["Butter", "#FFF4D1", "#13213F", "#13213F", "#FFFFFF"], ["Navy", "#13213F", "#FFFFFF", "#FFD866", "#13213F"]]), typography: { headingFont: "Fraunces", bodyFont: "Figtree" }, buttons: { radius: "pill" }, badges: { background: "#D12E4F", text: "#FFFFFF" } },
  },
  {
    // Premium showroom look (Express Bed, 2026-11-20 brief): warm paper, ink, cobalt buttons, tangerine highlights and
    // six colour bands (paper, mint, butter, ink, cobalt, blush), DM Serif Display with Plus Jakarta Sans, and the
    // Editorial look switched on (large headlines, coloured italic words, swept photo corners, raised panels).
    id: "express-sunrise", name: "Express Sunrise", description: "Warm paper, cobalt, tangerine and butter, with magazine-size headlines.",
    swatches: ["#FFFBF5", "#101A3A", "#2348E0", "#FF7A45"],
    settings: {
      colors: { background: "#FFFBF5", surface: "#FFFFFF", text: "#101A3A", secondary: "#4B5470", primary: "#2348E0", accent: "#A3360A" },
      colorSchemes: {
        count: "6",
        scheme1: { name: "Paper", background: "#FFFBF5", text: "#101A3A", button: "#2348E0", buttonText: "#FFFFFF" },
        scheme2: { name: "Mint", background: "#CFEFDF", text: "#101A3A", button: "#2348E0", buttonText: "#FFFFFF" },
        scheme3: { name: "Butter", background: "#FFD84D", text: "#101A3A", button: "#101A3A", buttonText: "#FFD84D" },
        scheme4: { name: "Ink", background: "#101A3A", text: "#FFFBF5", button: "#FFD84D", buttonText: "#101A3A" },
        scheme5: { name: "Cobalt", background: "#2348E0", text: "#FFFFFF", button: "#FFD84D", buttonText: "#101A3A" },
        scheme6: { name: "Blush", background: "#FFDCD2", text: "#101A3A", button: "#2348E0", buttonText: "#FFFFFF" },
      },
      typography: { headingFont: "DM Serif Display", bodyFont: "Plus Jakarta Sans", headingWeight: 400 },
      buttons: { radius: "pill", hover: "lift" },
      badges: { background: "#B71C3C", text: "#FFFFFF" },
      collectionCards: { radius: "large" },
      dialogs: { radius: "large" },
      productCard: { radius: "rounded" },
      editorial: { headlines: "editorial", accentWords: "color", mediaCorners: "signature", surfaces: "raised" },
    },
  },
  {
    id: "sage-garden", name: "Sage garden", description: "Cream, sage green and terracotta.",
    swatches: ["#FAF8F2", "#22301F", "#4E6E4B", "#E6EEE3"],
    settings: { ...brightLook({ background: "#FAF8F2", surface: "#FFFFFF", text: "#22301F", secondary: "#56604F", primary: "#4E6E4B", accent: "#A8462F" }, [["Cream", "#FAF8F2", "#22301F", "#4E6E4B", "#FFFFFF"], ["Sage", "#E6EEE3", "#22301F", "#22301F", "#FAF8F2"], ["Sand", "#F4EADB", "#22301F", "#A8462F", "#FFFFFF"], ["Forest", "#2F3E2D", "#FAF8F2", "#E9C9A4", "#22301F"]]), typography: { headingFont: "Cormorant Garamond", bodyFont: "Inter" }, buttons: { radius: "rounded" } },
  },
  {
    id: "sunset-blush", name: "Sunset blush", description: "Warm blush, clay and plum navy.",
    swatches: ["#FCEFEA", "#2B2440", "#A8462F", "#F2A488"],
    settings: { ...brightLook({ background: "#FCEFEA", surface: "#FFFFFF", text: "#2B2440", secondary: "#5E5568", primary: "#A8462F", accent: "#A8462F" }, [["Blush", "#FCEFEA", "#2B2440", "#A8462F", "#FFFFFF"], ["Peach", "#F9DFD3", "#2B2440", "#2B2440", "#FCEFEA"], ["Lilac", "#ECE8F4", "#2B2440", "#A8462F", "#FFFFFF"], ["Plum", "#2B2440", "#FCEFEA", "#F2A488", "#2B2440"]]), typography: { headingFont: "Fraunces", bodyFont: "Inter" }, buttons: { radius: "pill" } },
  },
  {
    id: "midnight-oat", name: "Midnight oat", description: "The earlier look: oat, midnight ink and brass.",
    swatches: ["#F7F3EE", "#1D2333", "#1D2333", "#7E5F35"],
    settings: { ...namedSchemes(palette({ background: "#F7F3EE", surface: "#FFFFFF", text: "#1D2333", secondary: "#5E6270", primary: "#1D2333", accent: "#7E5F35", dark: "#1D2333", darkText: "#F7F3EE", soft: "#ECE4D8" }, "#FFFFFF", "scheme4", "#FFFFFF"), ["Oat", "Sand", "White", "Midnight"]), typography: { headingFont: "Cormorant Garamond", bodyFont: "Figtree" }, buttons: { radius: "pill" } },
  },
];

/** Gives the four base schemes their names (shown in the editor's "Colour scheme" choices). */
function namedSchemes<T extends { colorSchemes: Record<string, Record<string, string>> }>(value: T, names: [string, string, string, string]): T {
  const colorSchemes = Object.fromEntries(Object.entries(value.colorSchemes).map(([id, scheme]) => [id, { ...scheme, name: names[Number(id.replace("scheme", "")) - 1] }]));
  return { ...value, colorSchemes };
}

const styles: Record<string, ThemeStyle[]> = { "jelly-signature": minimal, "jelly-avenue": avenue, "jelly-resthaven": resthaven };

/**
 * A theme's presets as styles. Each names every setting any preset changes, with the theme's own value where the preset
 * leaves it alone, so going from one look to another never keeps a leftover of the first.
 */
function presetStyles(themeId: string): ThemeStyle[] {
  const presets = listThemePresets(themeId);
  if (!presets.length) return [];
  const manifest = getThemeDefinition(themeId).manifest as { settingsDefaults?: Record<string, unknown>; settingsSchema?: Array<{ id: string; default?: unknown }> };
  const initial = new Map((manifest.settingsSchema ?? []).map((setting) => [setting.id, setting.default]));
  const own = (shape: Record<string, unknown>, values: unknown, path: string): Record<string, unknown> => Object.fromEntries(Object.entries(shape).flatMap(([key, inner]) => {
    const value = isRecord(values) ? values[key] : undefined;
    const id = path ? `${path}.${key}` : key;
    if (isRecord(inner)) return [[key, own(inner, value, id)]];
    const start = value ?? initial.get(id);
    return start === undefined ? [] : [[key, start]];
  }));
  const changed = presets.reduce<Record<string, unknown>>((all, preset) => merge(all, preset.settings ?? {}), {});
  const base = own(changed, manifest.settingsDefaults, "");
  return presets.map((preset) => ({ id: preset.id, name: preset.name, description: preset.description, swatches: preset.swatches, settings: merge(base, preset.settings ?? {}), packId: presetPackId(themeId, preset) }));
}

/** The designer styles a theme ships (empty for themes without styles). */
export function listThemeStyles(themeId: string | null | undefined): ThemeStyle[] {
  return themeId ? styles[themeId] ?? presetStyles(themeId) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function merge(base: Record<string, unknown>, extra: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(extra)) result[key] = isRecord(value) && isRecord(base[key]) ? merge(base[key] as Record<string, unknown>, value) : structuredClone(value);
  return result;
}

/** The store's theme settings with a style applied: the style's settings win, everything else stays. */
export function applyThemeStyle(settings: Record<string, unknown>, style: ThemeStyle): Record<string, unknown> {
  return merge(settings, style.settings);
}
