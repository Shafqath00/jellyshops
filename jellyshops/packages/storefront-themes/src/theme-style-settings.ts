/**
 * Shopify-style global style settings shared by the complete themes:
 * text styles (Heading 1-4, Body, Small), four colour schemes sections can
 * pick, extra button settings, form fields, product card extras and badges.
 * `themeStyleSettings()` returns the manifest defaults and schema entries;
 * `resolveThemeStyleTokens()` turns the saved values into `--jelly-type-*`,
 * `--jelly-scheme-*`, `--jelly-button-*`, `--jelly-field-*`, `--jelly-card-*`
 * and `--jelly-badge-*` variables. A token is only written when the merchant's value differs from the
 * theme's default, so untouched stores keep the theme's own responsive sizes.
 */

import { readStoreWords, scopeCustomCss, storefrontWord } from "@jelly/storefront-schema";
import { fontStack } from "./fonts.js";

export const TEXT_STYLE_LEVELS = ["h1", "h2", "h3", "h4", "h5", "h6", "body", "small"] as const;
export type TextStyleLevel = typeof TEXT_STYLE_LEVELS[number];
/** Up to sixteen schemes; `colorSchemes.count` (4-16) says how many the merchant uses. */
export const COLOR_SCHEME_IDS = ["scheme1", "scheme2", "scheme3", "scheme4", "scheme5", "scheme6", "scheme7", "scheme8", "scheme9", "scheme10", "scheme11", "scheme12", "scheme13", "scheme14", "scheme15", "scheme16"] as const;
export type ColorSchemeId = typeof COLOR_SCHEME_IDS[number];
export const MIN_COLOR_SCHEMES = 4;
type BaseSchemeId = "scheme1" | "scheme2" | "scheme3" | "scheme4";
/** Schemes 5-16 start as copies of a theme scheme the merchant can then change. */
const extraSchemeSources: Record<Exclude<ColorSchemeId, BaseSchemeId>, BaseSchemeId> = {
  scheme5: "scheme2", scheme6: "scheme4", scheme7: "scheme3", scheme8: "scheme1",
  scheme9: "scheme1", scheme10: "scheme2", scheme11: "scheme3", scheme12: "scheme4",
  scheme13: "scheme2", scheme14: "scheme4", scheme15: "scheme3", scheme16: "scheme1",
};
/** The theme scheme an extra scheme starts as a copy of (itself for schemes 1-4). */
export function colorSchemeSource(id: ColorSchemeId): ColorSchemeId {
  return (extraSchemeSources as Record<string, BaseSchemeId>)[id] ?? id;
}

/**
 * One colour scheme. The optional colours are empty by default, which keeps the colours worked out from the scheme's
 * text: secondary buttons in the text colour, borders and soft text as tints of it.
 */
export interface ColorSchemeValues { background: string; text: string; button: string; buttonText: string; secondaryButton?: string; border?: string; muted?: string }
/** The optional scheme colours (T7): empty means "worked out from the text colour". */
export const OPTIONAL_SCHEME_COLOURS = ["secondaryButton", "border", "muted"] as const;
export interface ThemeStyleDefaults {
  /** Largest (desktop) size in px of Heading 2-4 and Small text. Heading 1 and Body use typography.headingSize/bodySize. */
  sizes: { h2: number; h3: number; h4: number; small: number; h5?: number; h6?: number };
  schemes: Record<BaseSchemeId, ColorSchemeValues> & Partial<Record<ColorSchemeId, ColorSchemeValues>>;
}

/** The older per-section "Background" choices. Each is an alias of one of the theme's own schemes (see `legacySchemeMap`). */
export const LEGACY_SCHEME_IDS = ["page", "soft", "dark"] as const;
export type LegacySchemeId = typeof LEGACY_SCHEME_IDS[number];

/** Relative luminance of a #rrggbb colour (WCAG). */
function luminance(colour: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(colour.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two #rrggbb colours (1-21). */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Text colour that stays readable on `background`: the chosen colour when it reaches WCAG AA (4.5:1), otherwise
 * near-black or white, whichever reads better. Colours that are not #rrggbb (theme variables) are left alone.
 */
export function readableTextColour(text: string, background: string): string {
  if (!hex.test(text) || !hex.test(background) || contrastRatio(text, background) >= 4.5) return text;
  return contrastRatio("#111111", background) >= contrastRatio("#ffffff", background) ? "#111111" : "#ffffff";
}

/**
 * Which scheme each older "Background" choice means in this theme, chosen from the theme's default schemes:
 * Page = Scheme 1, Dark = the darkest of schemes 1-4, Soft = Scheme 2 (or the next light one when Scheme 2 is the dark one).
 */
export function legacySchemeMap(defaults: ThemeStyleDefaults | undefined): Record<LegacySchemeId, ColorSchemeId> | undefined {
  if (!defaults) return undefined;
  const base: BaseSchemeId[] = ["scheme1", "scheme2", "scheme3", "scheme4"];
  const light = (id: BaseSchemeId) => hex.test(defaults.schemes[id].background) ? luminance(defaults.schemes[id].background) : 1;
  const dark = [...base].sort((a, b) => light(a) - light(b))[0];
  const soft = base.find((id) => id !== "scheme1" && id !== dark) ?? "scheme2";
  return { page: "scheme1", soft, dark };
}

const levelLabels: Record<TextStyleLevel, string> = { h1: "Heading 1", h2: "Heading 2", h3: "Heading 3", h4: "Heading 4", h5: "Heading 5", h6: "Heading 6", body: "Body", small: "Small" };
/** Heading 5 and 6 sizes when a theme gives none (the contract's defaults, 1.125rem and 1rem). */
const MINOR_HEADING_SIZES = { h5: 18, h6: 16 } as const;
type SizedLevel = "h2" | "h3" | "h4" | "h5" | "h6" | "small";
const defaultSize = (defaults: ThemeStyleDefaults, level: SizedLevel): number => level === "h5" || level === "h6" ? defaults.sizes[level] ?? MINOR_HEADING_SIZES[level] : defaults.sizes[level];
const schemeNumber = (id: ColorSchemeId) => COLOR_SCHEME_IDS.indexOf(id) + 1;
/** Smallest size as a share of the largest, and the screen width (px) at which the largest is reached. */
const responsive: Record<"h2" | "h3", { min: number; full: number }> = { h2: { min: 0.64, full: 1220 }, h3: { min: 0.8, full: 1270 } };
const theme = "theme";

const lineHeights: Array<[string, string]> = [[theme, "Theme default"], ["tight", "Tight"], ["normal", "Normal"], ["loose", "Loose"]];
const lineHeightValues: Record<string, string> = { tight: "1.05", normal: "1.3", loose: "1.6" };
const spacings: Array<[string, string]> = [[theme, "Theme default"], ["tight", "Tight"], ["none", "None"], ["wide", "Wide"], ["wider", "Extra wide"]];
const spacingValues: Record<string, string> = { tight: "-0.02em", none: "0em", wide: "0.04em", wider: "0.12em" };
const cases: Array<[string, string]> = [[theme, "Theme default"], ["none", "As typed"], ["uppercase", "UPPERCASE"]];
const fontsFor = (level: TextStyleLevel): Array<[string, string]> => level.startsWith("h") ? [["heading", "Heading font"], ["body", "Body font"], ["highlight", "Highlight font"]] : [["body", "Body font"], ["heading", "Heading font"], ["highlight", "Highlight font"]];
/** The fonts a text style or text role can use, as CSS (the highlight font falls back to the heading font). */
const FONT_ROLES: Record<string, string> = { heading: "var(--theme-font-heading)", body: "var(--theme-font-body)", highlight: "var(--theme-font-highlight, var(--theme-font-heading))" };

/**
 * Text roles (template plan T7 part 2): small pieces of text every theme draws, each with its own font, weight, size,
 * letter spacing and case, like Shopify's typography roles. "Theme default" keeps the theme's own look; the storefront
 * only restyles a role's property the merchant changed (`data-type-roles` on the theme root, see `textRoleCss`).
 */
export const TEXT_ROLES = [
  { id: "subheading", label: "Small headings above titles", selector: ":is(.jelly-eyebrow, .jelly-subheading)" },
  { id: "navigation", label: "Menu links", selector: "[data-section-type=\"header\"] :is(.jelly-menu a, .jelly-menu-label, .jelly-mobile-navigation a)" },
  { id: "button", label: "Buttons", selector: ":is(.jelly-button, [data-card-part=\"button\"])" },
  { id: "card-title", label: "Product card names", selector: "[data-card-part=\"title\"]" },
  { id: "card-price", label: "Product card prices", selector: "[data-card-part=\"price\"]" },
  { id: "badge", label: "Badges", selector: ":is(.jelly-product-card-badge, .jelly-badge-block)" },
] as const;
export type TextRoleId = (typeof TEXT_ROLES)[number]["id"];
const ROLE_PROPERTIES = [
  { key: "font", css: "font-family" },
  { key: "weight", css: "font-weight" },
  { key: "size", css: "font-size" },
  { key: "letterSpacing", css: "letter-spacing" },
  { key: "textCase", css: "text-transform" },
] as const;
const roleWeights: Array<[string, string]> = [[theme, "Theme default"], ["400", "Regular"], ["500", "Medium"], ["600", "Semibold"], ["700", "Bold"]];
const roleSizes: Array<[string, string]> = [[theme, "Theme default"], ...[11, 12, 13, 14, 15, 16, 18, 20, 24].map((px) => [String(px), `${px} px`] as [string, string])];
const roleFonts: Array<[string, string]> = [[theme, "Theme default"], ["heading", "Heading font"], ["body", "Body font"], ["highlight", "Highlight font"]];
const roleKey = (id: TextRoleId) => id.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
const roleAttribute = (id: TextRoleId, key: string) => `${id}-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

/**
 * The CSS for text roles, written into storefront-base.css by scripts/generate-contract-css.mjs. Each rule applies one
 * property of one role, only while the theme root lists it in data-type-roles; the attribute is repeated so the rule
 * outweighs the themes' own rules for those parts (up to four classes or attributes).
 */
export function textRoleCss(): string {
  return TEXT_ROLES.flatMap((role) => ROLE_PROPERTIES.map(({ key, css }) => {
    const name = roleAttribute(role.id, key);
    const gate = `[data-type-roles~="${name}"]`;
    return `[data-jelly-theme]${gate}${gate}${gate} ${role.selector} { ${css}: var(--jelly-role-${name}); }`;
  })).join("\n");
}

const select = (id: string, label: string, group: string, value: string, options: Array<[string, string]>, description?: string) => ({ id, type: "select", label, group, default: value, ...(description ? { description } : {}), options: options.map(([optionValue, optionLabel]) => ({ value: optionValue, label: optionLabel })) });
const range = (id: string, label: string, group: string, value: number, min: number, max: number, step: number) => ({ id, type: "range", label, group, default: value, min, max, step });
const color = (id: string, label: string, group: string, value: string) => ({ id, type: "color", label, group, default: value });

/**
 * Manifest defaults and settings for one theme. `headingSize` and `bodySize`
 * are the theme's existing typography settings, shown again as the Heading 1
 * and Body sizes so each text style has all its settings in one place.
 */
export function themeStyleSettings(defaults: ThemeStyleDefaults, sizes: { heading: [number, number, number, number]; body: [number, number, number, number] }) {
  const textStyles = Object.fromEntries(TEXT_STYLE_LEVELS.map((level) => [level, {
    ...(level === "h1" || level === "body" ? {} : { size: defaultSize(defaults, level) }),
    font: level.startsWith("h") ? "heading" : "body",
    lineHeight: theme,
    letterSpacing: theme,
    textCase: theme,
  }]));
  const textStyleSchema = TEXT_STYLE_LEVELS.flatMap((level) => {
    const group = `Text style: ${levelLabels[level]}`;
    const size = level === "h1"
      ? range("typography.headingSize", "Size (px)", group, ...sizes.heading)
      : level === "body"
        ? range("typography.bodySize", "Size (px)", group, ...sizes.body)
        : range(`textStyles.${level}.size`, "Size (px)", group, defaultSize(defaults, level), level === "small" ? 10 : 12, level === "small" ? 16 : level === "h5" || level === "h6" ? 40 : 72, 1);
    return [
      size,
      select(`textStyles.${level}.font`, "Font", group, level.startsWith("h") ? "heading" : "body", fontsFor(level), level === "body" ? undefined : "Applies where a block uses this text style."),
      select(`textStyles.${level}.lineHeight`, "Line height", group, theme, lineHeights),
      select(`textStyles.${level}.letterSpacing`, "Letter spacing", group, theme, spacings),
      select(`textStyles.${level}.textCase`, "Case", group, theme, cases),
    ];
  });
  const schemes = Object.fromEntries(COLOR_SCHEME_IDS.map((id) => [id, { secondaryButton: "", border: "", muted: "", ...(defaults.schemes[id] ?? defaults.schemes[colorSchemeSource(id)]) }])) as Record<ColorSchemeId, Required<ColorSchemeValues>>;
  const colorSchemeSchema = [
    select("colorSchemes.count", "Number of colour schemes", "Colour schemes", String(MIN_COLOR_SCHEMES), COLOR_SCHEME_IDS.slice(MIN_COLOR_SCHEMES - 1).map((_id, index) => [String(MIN_COLOR_SCHEMES + index), String(MIN_COLOR_SCHEMES + index)] as [string, string]), "Sections using a scheme you remove keep its colours until you pick another."),
    ...COLOR_SCHEME_IDS.flatMap((id) => {
      const group = `Colour scheme ${schemeNumber(id)}`;
      const values = schemes[id];
      return [
        { id: `colorSchemes.${id}.name`, type: "text", label: "Name", group, default: "", description: "Shown when a section picks its colour scheme." },
        color(`colorSchemes.${id}.background`, "Background", group, values.background),
        color(`colorSchemes.${id}.text`, "Text", group, values.text),
        color(`colorSchemes.${id}.button`, "Button", group, values.button),
        color(`colorSchemes.${id}.buttonText`, "Button text", group, values.buttonText),
        { ...color(`colorSchemes.${id}.secondaryButton`, "Secondary button", group, values.secondaryButton), description: "Leave empty to use the text colour." },
        { ...color(`colorSchemes.${id}.border`, "Lines and borders", group, values.border), description: "Leave empty for a soft tint of the text colour." },
        { ...color(`colorSchemes.${id}.muted`, "Soft text", group, values.muted), description: "Prices, dates and small print. Leave empty for a lighter text colour. Made darker if it would be hard to read." },
      ];
    })];
  const buttonSchema = [
    select("buttons.size", "Button size", "Buttons", theme, [[theme, "Theme default"], ["small", "Small"], ["medium", "Medium"], ["large", "Large"]]),
    select("buttons.textCase", "Button text case", "Buttons", theme, cases),
    select("buttons.borderWidth", "Border thickness", "Buttons", theme, [[theme, "Theme default"], ["none", "None"], ["thin", "Thin"], ["thick", "Thick"]]),
    select("buttons.hover", "Hover effect", "Buttons", theme, [[theme, "Theme default"], ["darken", "Darken"], ["lift", "Lift with shadow"], ["underline", "Underline"], ["none", "None"]]),
    select("buttons.secondaryStyle", "Secondary button style", "Buttons", theme, [[theme, "Theme default"], ["outlined", "Outlined"], ["soft", "Soft fill"], ["filled", "Filled"], ["link", "Text link"]], "Second buttons, such as \"Learn more\" beside a main button. They take the colour scheme's secondary button colour."),
  ];
  const textRoleSchema = TEXT_ROLES.flatMap((role) => {
    const group = `Text role: ${role.label}`;
    const id = `textRoles.${roleKey(role.id)}`;
    return [
      select(`${id}.font`, "Font", group, theme, roleFonts),
      select(`${id}.weight`, "Weight", group, theme, roleWeights),
      select(`${id}.size`, "Size", group, theme, roleSizes, role.id === "navigation" ? "The same size on every screen." : undefined),
      select(`${id}.letterSpacing`, "Letter spacing", group, theme, spacings),
      select(`${id}.textCase`, "Case", group, theme, cases),
    ];
  });
  const fieldSchema = [
    select("fields.radius", "Field corners", "Form fields", theme, [[theme, "Theme default"], ["square", "Square"], ["soft", "Slightly rounded"], ["rounded", "Rounded"], ["pill", "Pill"]]),
    select("fields.borderWidth", "Border thickness", "Form fields", theme, [[theme, "Theme default"], ["thin", "Thin"], ["thick", "Thick"]]),
    select("fields.height", "Field height", "Form fields", theme, [[theme, "Theme default"], ["small", "Small"], ["medium", "Medium"], ["large", "Large"]]),
  ];
  const cardSchema = [
    select("productCard.radius", "Card corners", "Product cards", theme, [[theme, "Theme default"], ["square", "Square"], ["soft", "Slightly rounded"], ["rounded", "Rounded"]]),
    select("productCard.shadow", "Card shadow", "Product cards", theme, [[theme, "Theme default"], ["none", "None"], ["soft", "Soft"], ["medium", "Medium"]], "A shadow also gives the card a background and inner space."),
    select("productCard.hover", "Hover effect", "Product cards", theme, [[theme, "Theme default"], ["zoom", "Zoom the photo"], ["lift", "Lift the card"], ["none", "None"]]),
  ];
  const badgeSchema = [
    select("badges.sale", "Sale badge", "Badges", "hide", [["hide", "Don't show"], ["show", "Show on discounted products"]]),
    select("badges.position", "Position", "Badges", theme, [[theme, "Theme default"], ["top-left", "Top left"], ["top-right", "Top right"]]),
    select("badges.shape", "Shape", "Badges", theme, [[theme, "Theme default"], ["square", "Square"], ["rounded", "Rounded"], ["pill", "Pill"]]),
    color("badges.background", "Background", "Badges", ""),
    color("badges.text", "Text", "Badges", ""),
  ];
  const cardContentSchema = [
    select("productCard.layout", "Card style", "Product cards", theme, [[theme, "Theme default"], ["tall", "Tall photo, few words"], ["square", "Square photo with details"], ["tinted", "Product on a soft colour"], ["technical", "Outlined, for specifications"], ["landscape", "Wide lifestyle photo"], ["quick-add", "Quick add, for everyday shopping"], ["minimal", "Minimal: photo, name and price"]], "The shape and look of every product card in the store. Quick add puts an Add button and quantity on cards of products with no options."),
    select("productCard.order", "Card layout", "Product cards", "photo-title-price", [["photo-title-price", "Photo, name, price"], ["photo-price-title", "Photo, price, name"], ["title-price-photo", "Name and price above the photo"]], "Used by every product list: product grids, related products and search."),
    select("productCard.showTitle", "Product name", "Product cards", "show", [["show", "Show"], ["hide", "Hide"]]),
    select("productCard.titleLines", "Long names", "Product cards", theme, [[theme, "Show in full"], ["1", "Cut to one line"], ["2", "Cut to two lines"]]),
    select("productCard.showPrice", "Price", "Product cards", "show", [["show", "Show"], ["hide", "Hide"]]),
    select("productCard.savings", "Savings on discounted products", "Product cards", "none", [["none", "Don't show"], ["amount", "Amount saved (Save 10.00)"], ["percent", "Percentage off (20% off)"], ["both", "Both"]], "Shown under the price when a product has a higher \"compare at\" price."),
    select("productCard.button", "Button", "Product cards", "none", [["none", "None"], ["view", "View product"], ["shop", "Shop now"]], "A button under each card that opens the product."),
    { id: "productCard.showBrand", type: "checkbox", label: "Show the brand", group: "Product cards", default: false, description: "The product's brand (vendor) above its name." },
    { id: "productCard.hoverImage", type: "checkbox", label: "Show the second photo on hover", group: "Product cards", default: false, description: "When a shopper points at a card, its product's second photo fades in (for example the bed made up in a room)." },
    { id: "productCard.showRating", type: "checkbox", label: "Show star ratings", group: "Product cards", default: false, description: "Stars and the number of reviews under the name, for products with published reviews." },
    { id: "productCard.compare", type: "checkbox", label: "Let shoppers compare products", group: "Product cards", default: false, description: "A Compare tick on every card. Up to four products dock in a tray at the bottom of the page and open side by side, with their specifications, on a compare page." },
    { id: "productCard.quickView", type: "checkbox", label: "Quick view on cards", group: "Product cards", default: false, description: "A Quick view button on every card opens the product in a pop-up: photos, price, sizes and Add to bag, without leaving the page." },
    select("productCard.photoFit", "Product photos", "Product cards", theme, [[theme, "Theme default"], ["crop", "Fill the frame (room and lifestyle photos)"], ["whole", "Show the whole product on a soft background (cut-out photos)"]], "Every card photo gets the same frame, so photos of different shapes line up. Choose the whole product when your photos are products on a plain background."),
    select("productCard.swatches", "Colour swatches", "Product cards", "none", [["none", "Don't show"], ["colors", "Show the colours a product comes in"]], "Dots for up to five colours of a product's colour option."),
  ];
  // Template plan T7 part 3: pop-ups and drawers, icons, collection cards, blog post cards and prices.
  const radii: Array<[string, string]> = [[theme, "Theme default"], ["square", "Square"], ["soft", "Slightly rounded"], ["rounded", "Rounded"], ["large", "Very rounded"]];
  const dialogSchema = [
    select("dialogs.radius", "Corners", "Pop-ups and drawers", theme, radii, "The pop-up, the slide-out bag and the search panel."),
    select("dialogs.shadow", "Shadow", "Pop-ups and drawers", theme, [[theme, "Theme default"], ["none", "None"], ["soft", "Soft"], ["strong", "Strong"]]),
    select("dialogs.overlay", "Darken the page behind", "Pop-ups and drawers", theme, [[theme, "Theme default"], ["light", "A little"], ["medium", "Medium"], ["dark", "A lot"]]),
  ];
  const iconSchema = [
    select("icons.weight", "Line thickness", "Icons", theme, [[theme, "Theme default"], ["thin", "Thin"], ["regular", "Regular"], ["bold", "Bold"]], "The bag, search and account icons, and the icons in trust badges and icon lists."),
    select("icons.ends", "Line ends", "Icons", theme, [[theme, "Theme default"], ["round", "Rounded"], ["square", "Square"]]),
  ];
  const collectionCardSchema = [
    select("collectionCards.radius", "Photo corners", "Collection cards", theme, radii, "The cards of the Collection list section."),
    select("collectionCards.textPosition", "Collection name", "Collection cards", theme, [[theme, "Theme default"], ["below", "Below the photo"], ["over", "Over the photo"]]),
    select("collectionCards.overlay", "Darken the photo", "Collection cards", "medium", [["none", "No"], ["light", "A little"], ["medium", "Medium"], ["dark", "A lot"]], "Only when the name sits over the photo; keeps the white name readable."),
  ];
  const blogCardSchema = [
    select("blogCards.style", "Card style", "Blog post cards", theme, [[theme, "Theme default"], ["plain", "Plain"], ["outlined", "Outlined"], ["filled", "Soft background"]], "The posts listed on a blog page."),
    select("blogCards.radius", "Corners", "Blog post cards", theme, radii),
  ];
  const priceSchema = [
    select("prices.compareAt", "Price before a discount", "Prices", theme, [[theme, "Theme default"], ["strike", "Crossed out"], ["was", "\"Was\" before it"], ["hide", "Don't show"]], "Shown when a product has a higher \"compare at\" price."),
    select("prices.sale", "Discounted price", "Prices", theme, [[theme, "Theme default"], ["sale", "In the sale colour"]], "The sale colour is the sale badge colour."),
  ];
  // Editorial look (docs/components/editorial-look.md): magazine-scale headlines, accent words, large photo corners
  // and raised panels. Every choice starts at "Theme default", so stores keep their look until they pick one.
  const editorialSchema = [
    select("editorial.headlines", "Headline size", "Editorial look", theme, [[theme, "Theme default"], ["editorial", "Large, magazine style"]], "Hero and section headings grow much larger on big screens. Phones keep readable sizes."),
    select("editorial.accentWords", "Italic words in headings", "Editorial look", theme, [[theme, "Theme default"], ["color", "Italic, in the button colour"]], "Make a word italic in a heading and it stands out in the colour scheme's button colour, in the highlight font."),
    select("editorial.mediaCorners", "Photo corners", "Editorial look", theme, [[theme, "Theme default"], ["rounded", "Rounded"], ["large", "Very rounded"], ["signature", "Very rounded, one corner swept"]], "Photos in heroes, stories, banners and offer panels."),
    select("editorial.surfaces", "Cards and panels", "Editorial look", theme, [[theme, "Theme default"], ["raised", "Raised, with a soft shadow"]], "Product cards, review cards, question rows and the buying panel sit on panels that lift when pointed at."),
  ];
  const socialSchema = SOCIAL_PLATFORMS.map(({ id, label }) => ({ id: `social.${id}`, type: "url", label, group: "Social media", default: "", ...(id === "instagram" ? { description: "Full https:// links. Shown in the footer when it has no social links of its own." } : {}) }));
  const cartSchema = [
    select("cart.type", "When a shopper opens the bag", "Cart", "page", [["page", "Go to the bag page"], ["drawer", "Slide out the bag"], ["sheet", "Slide out the bag; from the bottom on phones"]], "The slide-out bag also opens after Add to cart."),
    range("cart.freeDeliveryFrom", "Free delivery from (0 for none)", "Cart", 0, 0, 500, 5),
  ];
  // Checkout (features/checkout in the app): the same layout for every store, with a few choices for the merchant.
  const checkoutSchema = [
    color("checkout.accent", "Accent colour", "Checkout", ""),
    select("checkout.phone", "Phone number", "Checkout", "required", [["required", "Ask for it (needed)"], ["optional", "Ask for it (optional)"], ["hidden", "Don't ask"]], "Couriers use it to arrange delivery. Only asked when the order has something to deliver."),
    select("checkout.addressLine2", "Second address line", "Checkout", "show", [["show", "Show (flat, suite or building)"], ["hide", "Hide"]]),
    select("checkout.note", "Note for the shop", "Checkout", "hide", [["hide", "Don't ask"], ["show", "Ask for an optional note"]], "Shown on the order page in your admin."),
    select("checkout.deliveryDays", "Delivery time", "Checkout", "none", [["none", "Don't show a date"], ["1-2", "1 to 2 working days"], ["2-3", "2 to 3 working days"], ["3-5", "3 to 5 working days"], ["5-7", "5 to 7 working days"], ["7-10", "7 to 10 working days"], ["10-14", "10 to 14 working days"]], "Shows an expected delivery date in the order summary and on the order confirmation, counted from the day of the order (weekends left out)."),
    { id: "checkout.deliveryNote", type: "text", label: "Delivery line", group: "Checkout", default: "", description: "A short line under the total, for example \"Delivered in 5 to 7 working days\". Empty: not shown." },
    { id: "checkout.returnsNote", type: "text", label: "Returns line", group: "Checkout", default: "", description: "For example \"30-day returns\". Links to your Returns page. Empty: not shown." },
  ];
  // Movement on the live store (StorefrontMotion in the app): sections fade up into view, and the page scrolls smoothly. Never for shoppers who ask their device for less motion.
  const animationSchema = [
    { id: "animations.reveal", type: "checkbox", label: "Reveal sections as shoppers scroll", group: "Animations", default: false, description: "Sections fade gently up into view, and product cards lift when pointed at. Off for shoppers whose device asks for less motion." },
    { id: "animations.smoothScroll", type: "checkbox", label: "Smooth scrolling", group: "Animations", default: false, description: "Softens scrolling with a mouse wheel. Off for shoppers whose device asks for less motion." },
  ];
  const languageSchema = [
    { id: "languages.defaultName", type: "text", label: "Main language", group: "Languages", default: "English", description: "The language your store is written in." },
    { id: "languages.extra", type: "text", label: "Other languages", group: "Languages", default: "", description: "Language codes separated by commas, for example hi, ta, fr. Shoppers pick one in the footer; you add the text in the editor's Language menu. Text you haven't translated shows in the main language." },
  ];
  const advancedSchema = [
    { id: "advanced.customCss", type: "textarea", label: "Custom CSS", group: "Custom CSS", default: "", description: `Applies to the whole store. Up to ${MAX_THEME_CSS_LENGTH} characters; imports, fonts and non-https links aren't allowed.` },
  ];
  return {
    defaults: {
      textStyles,
      textRoles: Object.fromEntries(TEXT_ROLES.map((role) => [roleKey(role.id), { font: theme, weight: theme, size: theme, letterSpacing: theme, textCase: theme }])),
      colorSchemes: { count: String(MIN_COLOR_SCHEMES), ...Object.fromEntries(COLOR_SCHEME_IDS.map((id) => [id, { name: "", ...schemes[id] }])) },
      fields: { radius: theme, borderWidth: theme, height: theme },
      badges: { sale: "hide", position: theme, shape: theme, background: "", text: "" },
      social: Object.fromEntries(SOCIAL_PLATFORMS.map(({ id }) => [id, ""])),
      advanced: { customCss: "" },
      languages: { defaultName: "English", extra: "" },
      cart: { type: "page", freeDeliveryFrom: 0 },
      checkout: { accent: "", phone: "required", addressLine2: "show", note: "hide", deliveryDays: "none", deliveryNote: "", returnsNote: "" },
      animations: { reveal: false, smoothScroll: false },
      dialogs: { radius: theme, shadow: theme, overlay: theme },
      icons: { weight: theme, ends: theme },
      collectionCards: { radius: theme, textPosition: theme, overlay: "medium" },
      blogCards: { style: theme, radius: theme },
      prices: { compareAt: theme, sale: theme },
      editorial: { headlines: theme, accentWords: theme, mediaCorners: theme, surfaces: theme },
    },
    buttonDefaults: { size: theme, textCase: theme, borderWidth: theme, hover: theme, secondaryStyle: theme },
    cardDefaults: { layout: theme, showRating: false, hoverImage: false, compare: false, quickView: false, radius: theme, shadow: theme, hover: theme, order: "photo-title-price", showTitle: "show", titleLines: theme, showPrice: "show", savings: "none", button: "none", photoFit: theme, swatches: "none" },
    textStyleSchema,
    textRoleSchema,
    colorSchemeSchema,
    buttonSchema,
    fieldSchema,
    cardSchema,
    badgeSchema,
    cardContentSchema,
    animationSchema,
    dialogSchema,
    iconSchema,
    collectionCardSchema,
    blogCardSchema,
    priceSchema,
    editorialSchema,
    socialSchema,
    advancedSchema,
    languageSchema,
    cartSchema,
    checkoutSchema,
  };
}

/** Social networks merchants can link to from theme settings, in footer order. */
export const SOCIAL_PLATFORMS = [
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YouTube" },
  { id: "x", label: "X (Twitter)" },
  { id: "pinterest", label: "Pinterest" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "whatsapp", label: "WhatsApp" },
] as const;

/** A language the store offers: its code and its name in that language (e.g. hi -> हिन्दी). */
export interface StoreLanguage { code: string; name: string }

function languageName(code: string): string {
  try {
    const name = new Intl.DisplayNames([code], { type: "language" }).of(code);
    return name ? name.charAt(0).toLocaleUpperCase(code) + name.slice(1) : code;
  } catch { return code; }
}

/** The store's other languages from theme settings (valid codes, no repeats, at most 10). */
export function storeLanguages(settings: Record<string, unknown> | undefined): StoreLanguage[] {
  const raw = record(settings?.languages).extra;
  const codes = typeof raw === "string" ? raw.split(",").map((code) => code.trim()).filter(Boolean) : [];
  const unique = [...new Set(codes.map((code) => code.replace(/^([a-z]{2,3})-([a-z]{2})$/i, (_, lang: string, region: string) => `${lang.toLowerCase()}-${region.toUpperCase()}`).replace(/^[A-Z]{2,3}$/, (code) => code.toLowerCase())))];
  return unique.filter((code) => /^[a-z]{2,3}(-[A-Z]{2})?$/.test(code)).slice(0, 10).map((code) => ({ code, name: languageName(code) }));
}

/** True when the theme opens a slide-out bag instead of going to the bag page. */
/** Whether product cards carry a Compare tick and the store shows the compare tray (Product cards > Let shoppers compare products). */
export function usesProductCompare(settings: Record<string, unknown> | undefined): boolean {
  return record(settings?.productCard).compare === true;
}

/** Theme setting Product cards > "Quick view on cards". */
export function usesQuickView(settings: Record<string, unknown> | undefined): boolean {
  return record(settings?.productCard).quickView === true;
}

export interface CheckoutSettings { accent: string; phone: "required" | "optional" | "hidden"; addressLine2: boolean; note: boolean; deliveryNote: string; returnsNote: string; /** Working days from order to delivery (theme settings > Checkout > Delivery time), or null for no date. */ deliveryDays: [number, number] | null }
/** Theme settings > Checkout, cleaned up (unknown values fall back to the defaults). */
export function checkoutSettings(settings: Record<string, unknown> | undefined): CheckoutSettings {
  const value = record(settings?.checkout);
  const text = (raw: unknown) => (typeof raw === "string" ? raw.trim().slice(0, 120) : "");
  const accent = typeof value.accent === "string" && /^#[0-9a-f]{6}$/i.test(value.accent) ? value.accent : "";
  const phone = value.phone === "optional" || value.phone === "hidden" ? value.phone : "required";
  const days = typeof value.deliveryDays === "string" ? /^(\d{1,2})-(\d{1,2})$/.exec(value.deliveryDays) : null;
  const deliveryDays: [number, number] | null = days && Number(days[1]) <= Number(days[2]) ? [Number(days[1]), Number(days[2])] : null;
  return { accent, phone, addressLine2: value.addressLine2 !== "hide", note: value.note === "show", deliveryNote: text(value.deliveryNote), returnsNote: text(value.returnsNote), deliveryDays };
}

export function usesCartDrawer(settings: Record<string, unknown> | undefined): boolean {
  const type = record(settings?.cart).type;
  return type === "drawer" || type === "sheet";
}

/** How the slide-out bag opens on phones: from the side, or as a sheet from the bottom (template programme K1, K4). */
export function cartDrawerVariant(settings: Record<string, unknown> | undefined): "drawer" | "sheet" {
  return record(settings?.cart).type === "sheet" ? "sheet" : "drawer";
}

/** The order value (in minor units) from which delivery is free, shown as progress in the bag; null when not set. */
export function freeDeliveryThresholdMinor(settings: Record<string, unknown> | undefined): number | null {
  const value = record(settings?.cart).freeDeliveryFrom;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value * 100) : null;
}

/** The name of the store's main language ("English" unless the merchant changed it). */
export function mainLanguageName(settings: Record<string, unknown> | undefined): string {
  const name = record(settings?.languages).defaultName;
  return typeof name === "string" && name.trim() ? name.trim().slice(0, 40) : "English";
}

/** Theme-wide custom CSS may be longer than a section's. */
export const MAX_THEME_CSS_LENGTH = 10000;

const hex = /^#[0-9a-fA-F]{6}$/;
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

function sizeToken(level: SizedLevel, size: number): string {
  if (level !== "h2" && level !== "h3") return `${size}px`;
  const { min, full } = responsive[level];
  return `clamp(${Math.round(size * min)}px, ${(size / full * 100).toFixed(2)}vw, ${size}px)`;
}

/** Reads a theme's style defaults back from its manifest defaults (undefined for themes without these settings). */
export function themeStyleDefaultsFrom(settingsDefaults: Record<string, unknown> | undefined): ThemeStyleDefaults | undefined {
  const styles = record(settingsDefaults?.textStyles);
  const schemes = record(settingsDefaults?.colorSchemes);
  if (!Object.keys(styles).length || !Object.keys(schemes).length) return undefined;
  const size = (level: string) => Number(record(styles[level]).size);
  const minor = (level: "h5" | "h6") => Number.isFinite(size(level)) ? { [level]: size(level) } : {};
  return { sizes: { h2: size("h2"), h3: size("h3"), h4: size("h4"), small: size("small"), ...minor("h5"), ...minor("h6") }, schemes: schemes as unknown as ThemeStyleDefaults["schemes"] };
}

/** A theme's default colours for a scheme; extra schemes the theme does not list copy their source scheme. */
function schemeDefaults(defaults: ThemeStyleDefaults | undefined, id: ColorSchemeId): ColorSchemeValues | undefined {
  const own = defaults?.schemes[id];
  return own && typeof own === "object" && Object.keys(own).length ? own : defaults?.schemes[colorSchemeSource(id)];
}

/** How many colour schemes the merchant uses (4-16). */
export function colorSchemeCount(settings: Record<string, unknown> | undefined): number {
  const count = Number(record(settings?.colorSchemes).count);
  return Number.isInteger(count) ? Math.min(COLOR_SCHEME_IDS.length, Math.max(MIN_COLOR_SCHEMES, count)) : MIN_COLOR_SCHEMES;
}

/** "Scheme 2: Dark" when the merchant named it, otherwise "Scheme 2". */
export function colorSchemeLabel(settings: Record<string, unknown> | undefined, id: ColorSchemeId): string {
  const name = record(record(settings?.colorSchemes)[id]).name;
  const label = `Scheme ${schemeNumber(id)}`;
  return typeof name === "string" && name.trim() ? `${label}: ${name.trim().slice(0, 40)}` : label;
}

export function resolveThemeStyleTokens(settings: Record<string, unknown>, defaults: ThemeStyleDefaults | undefined): Record<string, string> {
  const tokens: Record<string, string> = {};
  const styles = record(settings.textStyles);
  for (const level of TEXT_STYLE_LEVELS) {
    const style = record(styles[level]);
    if (level !== "h1" && level !== "body" && defaults) {
      const size = style.size;
      if (typeof size === "number" && Number.isFinite(size) && size !== defaultSize(defaults, level)) tokens[`--jelly-type-${level}-size`] = sizeToken(level, Math.min(96, Math.max(8, Math.round(size))));
    }
    const ownFont = level.startsWith("h") ? "heading" : "body";
    if (typeof style.font === "string" && FONT_ROLES[style.font] && style.font !== ownFont) tokens[`--jelly-type-${level}-font`] = FONT_ROLES[style.font];
    if (typeof style.lineHeight === "string" && lineHeightValues[style.lineHeight]) tokens[`--jelly-type-${level}-line`] = lineHeightValues[style.lineHeight];
    if (typeof style.letterSpacing === "string" && spacingValues[style.letterSpacing]) tokens[`--jelly-type-${level}-tracking`] = spacingValues[style.letterSpacing];
    if (style.textCase === "none" || style.textCase === "uppercase") tokens[`--jelly-type-${level}-case`] = style.textCase;
  }

  // The highlight font (Typography > Highlight font); "same-as-heading" (or empty) = the heading font.
  const highlight = record(settings.typography).highlightFont;
  if (typeof highlight === "string" && highlight.trim() && highlight !== "same-as-heading") tokens["--theme-font-highlight"] = fontStack(highlight, "Georgia");

  // Text roles: one token per changed property, listed on the theme root by themeRootAttributes (data-type-roles).
  const roles = record(settings.textRoles);
  const changed: string[] = [];
  for (const role of TEXT_ROLES) {
    const values = record(roles[roleKey(role.id)]);
    const set = (key: string, value: string | undefined) => { if (!value) return; const name = roleAttribute(role.id, key); tokens[`--jelly-role-${name}`] = value; changed.push(name); };
    set("font", typeof values.font === "string" ? FONT_ROLES[values.font] : undefined);
    set("weight", typeof values.weight === "string" && /^[4-7]00$/.test(values.weight) ? values.weight : undefined);
    set("size", typeof values.size === "string" && /^\d{2}$/.test(values.size) && Number(values.size) >= 11 && Number(values.size) <= 24 ? `${values.size}px` : undefined);
    set("letterSpacing", typeof values.letterSpacing === "string" ? spacingValues[values.letterSpacing] : undefined);
    set("textCase", values.textCase === "none" || values.textCase === "uppercase" ? values.textCase : undefined);
  }
  if (changed.length) tokens["--jelly-type-roles"] = changed.join(" ");

  const schemes = record(settings.colorSchemes);
  const accent = String(record(settings.colors).accent ?? "");
  for (const [index, id] of COLOR_SCHEME_IDS.entries()) {
    const saved = record(schemes[id]);
    const fallback = schemeDefaults(defaults, id);
    const pick = (key: keyof ColorSchemeValues, otherwise: string) => typeof saved[key] === "string" && hex.test(saved[key] as string) ? saved[key] as string : (typeof fallback?.[key] === "string" && fallback[key] ? fallback[key] as string : otherwise);
    const n = index + 1;
    const background = pick("background", "var(--theme-background, #ffffff)");
    const button = pick("button", "var(--theme-text, #1a1a1a)");
    tokens[`--jelly-scheme-${n}-bg`] = background;
    // A scheme whose text would be hard to read gets readable text instead (contrast fallback).
    tokens[`--jelly-scheme-${n}-text`] = readableTextColour(pick("text", "var(--theme-text, #1a1a1a)"), background);
    tokens[`--jelly-scheme-${n}-button`] = button;
    tokens[`--jelly-scheme-${n}-button-text`] = readableTextColour(pick("buttonText", "var(--theme-background, #ffffff)"), button);
    // Optional colours: written only when set, so the colour roles keep working them out from the text colour.
    const secondary = pick("secondaryButton", "");
    if (secondary) {
      tokens[`--jelly-scheme-${n}-secondary`] = readableTextColour(secondary, background);
      tokens[`--jelly-scheme-${n}-on-secondary`] = readableTextColour(hex.test(background) ? background : "#ffffff", secondary);
    }
    const border = pick("border", "");
    if (border) tokens[`--jelly-scheme-${n}-border`] = border;
    const muted = pick("muted", "");
    if (muted) tokens[`--jelly-scheme-${n}-muted`] = readableTextColour(muted, background);
    // The highlight colour (small headings, stars, links) on a scheme of about the same colour would disappear.
    if (hex.test(accent) && hex.test(background) && contrastRatio(accent, background) < 4.5) tokens[`--jelly-scheme-${n}-accent`] = `var(--jelly-scheme-${n}-text)`;
  }
  // The older Page / Soft / Dark choices are aliases of the theme's schemes, so they follow the merchant's scheme
  // colours. Themes without schemes get the theme colours (Dark = the theme's text and background swapped).
  const legacy = legacySchemeMap(defaults);
  const legacyFallback: Record<LegacySchemeId, [string, string]> = {
    page: ["var(--theme-background, #ffffff)", "var(--theme-text, #1a1a1a)"],
    soft: ["var(--theme-surface, var(--theme-background, #ffffff))", "var(--theme-text, #1a1a1a)"],
    dark: ["var(--theme-text, #1a1a1a)", "var(--theme-background, #ffffff)"],
  };
  for (const id of LEGACY_SCHEME_IDS) {
    const n = legacy ? schemeNumber(legacy[id]) : undefined;
    const [bg, text] = legacyFallback[id];
    tokens[`--jelly-scheme-${id}-bg`] = n ? `var(--jelly-scheme-${n}-bg)` : bg;
    tokens[`--jelly-scheme-${id}-text`] = n ? `var(--jelly-scheme-${n}-text)` : text;
    tokens[`--jelly-scheme-${id}-button`] = n ? `var(--jelly-scheme-${n}-button)` : text;
    tokens[`--jelly-scheme-${id}-button-text`] = n ? `var(--jelly-scheme-${n}-button-text)` : bg;
    // Only aliased when the theme scheme has them, so the roles' own fallbacks still apply otherwise.
    for (const part of ["secondary", "on-secondary", "border", "muted", "accent"]) {
      if (n && tokens[`--jelly-scheme-${n}-${part}`]) tokens[`--jelly-scheme-${id}-${part}`] = `var(--jelly-scheme-${n}-${part})`;
    }
  }

  const buttons = record(settings.buttons);
  const sizes: Record<string, [string, string]> = { small: ["40px", "20px"], medium: ["48px", "28px"], large: ["56px", "36px"] };
  if (typeof buttons.size === "string" && sizes[buttons.size]) [tokens["--jelly-button-height"], tokens["--jelly-button-padding"]] = sizes[buttons.size];
  if (buttons.textCase === "none" || buttons.textCase === "uppercase") tokens["--jelly-button-case"] = buttons.textCase;
  const borders: Record<string, string> = { none: "0px", thin: "1px", thick: "2px" };
  if (typeof buttons.borderWidth === "string" && borders[buttons.borderWidth]) tokens["--jelly-button-border-width"] = borders[buttons.borderWidth];
  if (buttons.hover === "lift") Object.assign(tokens, { "--jelly-button-hover-transform": "translateY(-2px)", "--jelly-button-hover-shadow": "0 6px 16px rgb(0 0 0 / 0.16)" });
  else if (buttons.hover === "underline") Object.assign(tokens, { "--jelly-button-hover-decoration": "underline", "--jelly-button-hover-mix": "100%" });
  else if (buttons.hover === "none") tokens["--jelly-button-hover-mix"] = "100%";
  else if (buttons.hover === "darken") tokens["--jelly-button-hover-mix"] = "72%";
  if (typeof buttons.secondaryStyle === "string" && (SECONDARY_BUTTON_STYLES as readonly string[]).includes(buttons.secondaryStyle)) tokens["--jelly-secondary-button-style"] = buttons.secondaryStyle;

  const fields = record(settings.fields);
  const fieldRadii: Record<string, string> = { square: "0px", soft: "4px", rounded: "10px", pill: "999px" };
  if (typeof fields.radius === "string" && fieldRadii[fields.radius]) tokens["--jelly-field-radius"] = fieldRadii[fields.radius];
  if (fields.borderWidth === "thin" || fields.borderWidth === "thick") tokens["--jelly-field-border-width"] = borders[fields.borderWidth];
  const fieldHeights: Record<string, string> = { small: "40px", medium: "48px", large: "56px" };
  if (typeof fields.height === "string" && fieldHeights[fields.height]) tokens["--jelly-field-height"] = fieldHeights[fields.height];

  const card = record(settings.productCard);
  if (typeof card.layout === "string" && (PRODUCT_CARD_LAYOUTS as readonly string[]).includes(card.layout)) tokens["--jelly-card-layout"] = card.layout;
  if (card.photoFit === "crop" || card.photoFit === "whole") tokens["--jelly-card-fit"] = card.photoFit;
  const cardRadii: Record<string, string> = { square: "0px", soft: "6px", rounded: "16px" };
  if (typeof card.radius === "string" && cardRadii[card.radius]) tokens["--jelly-card-radius"] = cardRadii[card.radius];
  const shadows: Record<string, string> = { soft: "0 1px 4px rgb(0 0 0 / 0.08)", medium: "0 8px 24px rgb(0 0 0 / 0.12)" };
  if (typeof card.shadow === "string" && shadows[card.shadow]) Object.assign(tokens, { "--jelly-card-shadow": shadows[card.shadow], "--jelly-card-bg": "var(--theme-surface)", "--jelly-card-padding": "12px" });
  else if (card.shadow === "none") tokens["--jelly-card-shadow"] = "none";
  if (card.hover === "zoom") tokens["--jelly-card-hover-image"] = "scale(1.06)";
  else if (card.hover === "lift") Object.assign(tokens, { "--jelly-card-hover-image": "none", "--jelly-card-hover-lift": "translateY(-4px)" });
  else if (card.hover === "none") tokens["--jelly-card-hover-image"] = "none";

  const badges = record(settings.badges);
  if (badges.sale === "show") tokens["--jelly-badge-sale-display"] = "inline-block";
  if (badges.position === "top-left") Object.assign(tokens, { "--jelly-badge-left": "12px", "--jelly-badge-right": "auto" });
  else if (badges.position === "top-right") Object.assign(tokens, { "--jelly-badge-left": "auto", "--jelly-badge-right": "12px" });
  const badgeRadii: Record<string, string> = { square: "0px", rounded: "4px", pill: "999px" };
  if (typeof badges.shape === "string" && badgeRadii[badges.shape]) tokens["--jelly-badge-radius"] = badgeRadii[badges.shape];
  if (typeof badges.background === "string" && hex.test(badges.background)) tokens["--jelly-badge-bg"] = badges.background;
  if (typeof badges.text === "string" && hex.test(badges.text)) tokens["--jelly-badge-text"] = badges.text;

  // Card content: CSS order of the photo and the name/price, hidden parts and the button.
  if (card.order === "photo-price-title") tokens["--jelly-card-price-order"] = "-1";
  else if (card.order === "title-price-photo") tokens["--jelly-card-media-order"] = "1";
  if (card.showTitle === "hide") tokens["--jelly-card-title-display"] = "none";
  else if (card.titleLines === "1" || card.titleLines === "2") Object.assign(tokens, { "--jelly-card-title-display": "-webkit-box", "--jelly-card-title-lines": card.titleLines });
  if (card.showPrice === "hide") tokens["--jelly-card-price-display"] = "none";
  if (card.savings === "amount" || card.savings === "percent" || card.savings === "both") {
    tokens["--jelly-card-saving-display"] = "flex";
    if (card.savings === "amount") tokens["--jelly-card-saving-percent-display"] = "none";
    if (card.savings === "percent") tokens["--jelly-card-saving-amount-display"] = "none";
  }
  if (card.showBrand === true) tokens["--jelly-card-vendor-display"] = "block";
  if (card.showRating === true) tokens["--jelly-card-rating-display"] = "flex";
  if (card.hoverImage === true) tokens["--jelly-card-hover-image-display"] = "block";
  if (card.swatches === "colors") tokens["--jelly-card-swatches-display"] = "flex";
  // Template plan T7 part 3: each changed choice writes its value and a flag; the flags become data-theme-options
  // on the theme root (themeRootAttributes), so storefront-base.css restyles only what the merchant changed.
  const options: string[] = [];
  const option = (flag: string, values: Record<string, string>, value: unknown, token?: string) => {
    if (typeof value !== "string" || !Object.prototype.hasOwnProperty.call(values, value)) return;
    if (token) tokens[token] = values[value];
    options.push(token ? flag : `${flag}-${value}`);
  };
  const radiusValues = { square: "0px", soft: "8px", rounded: "16px", large: "24px" };
  const dialogs = record(settings.dialogs);
  option("dialog-radius", radiusValues, dialogs.radius, "--jelly-dialog-radius");
  option("dialog-shadow", { none: "none", soft: "0 8px 24px rgb(0 0 0 / 0.12)", strong: "0 24px 64px rgb(0 0 0 / 0.32)" }, dialogs.shadow, "--jelly-dialog-shadow");
  option("dialog-overlay", { light: "rgb(0 0 0 / 0.2)", medium: "rgb(0 0 0 / 0.45)", dark: "rgb(0 0 0 / 0.7)" }, dialogs.overlay, "--jelly-dialog-overlay");
  const icons = record(settings.icons);
  option("icon-weight", { thin: "1", regular: "1.5", bold: "2.25" }, icons.weight, "--jelly-icon-stroke");
  option("icon-ends", { round: "round", square: "square" }, icons.ends, "--jelly-icon-ends");
  if (icons.ends === "square") tokens["--jelly-icon-joins"] = "miter";
  else if (icons.ends === "round") tokens["--jelly-icon-joins"] = "round";
  const collectionCards = record(settings.collectionCards);
  option("collection-radius", radiusValues, collectionCards.radius, "--jelly-collection-radius");
  option("collection-text", { below: "", over: "" }, collectionCards.textPosition);
  if (collectionCards.textPosition === "over") {
    const darken: Record<string, string> = { none: "0", light: "0.25", medium: "0.45", dark: "0.65" };
    tokens["--jelly-collection-overlay"] = darken[String(collectionCards.overlay)] ?? darken.medium;
  }
  const blogCards = record(settings.blogCards);
  option("blog-style", { plain: "", outlined: "", filled: "" }, blogCards.style);
  option("blog-radius", radiusValues, blogCards.radius, "--jelly-blog-radius");
  const prices = record(settings.prices);
  option("price-compare", { strike: "", was: "", hide: "" }, prices.compareAt);
  // "Was" is drawn by CSS, so the shop's own word ("Was {price}") reaches it as a token: the part before the price.
  if (prices.compareAt === "was") tokens["--jelly-price-was"] = JSON.stringify(storefrontWord("common.was", null, undefined, readStoreWords(settings)).split("{price}")[0]);
  option("price-sale", { sale: "" }, prices.sale);
  const editorial = record(settings.editorial);
  option("headlines", { editorial: "" }, editorial.headlines);
  option("accent-words", { color: "" }, editorial.accentWords);
  option("media-radius", { rounded: "24px", large: "40px", signature: "40px" }, editorial.mediaCorners, "--jelly-media-radius");
  if (editorial.mediaCorners === "signature") options.push("media-signature");
  option("surfaces", { raised: "" }, editorial.surfaces);
  if (options.length) tokens["--jelly-theme-options"] = options.join(" ");

  const animations = record(settings?.animations);
  if (animations.reveal === true) tokens["--jelly-motion-reveal"] = "1";
  if (animations.smoothScroll === true) tokens["--jelly-motion-smooth"] = "1";
  const buttonLabel = productCardButtonLabel(settings);
  if (buttonLabel) Object.assign(tokens, { "--jelly-card-button-display": "inline-flex", "--jelly-card-button-label": JSON.stringify(buttonLabel) });
  return tokens;
}

/** The label of the product card button, or null when the theme shows none. */
export function productCardButtonLabel(settings: Record<string, unknown> | undefined): string | null {
  const button = record(settings?.productCard).button;
  const own = readStoreWords(settings);
  return button === "view" ? storefrontWord("card.viewProduct", null, undefined, own) : button === "shop" ? storefrontWord("card.shopNow", null, undefined, own) : null;
}

/** The social links set in theme settings (https only), in footer order. */
export function themeSocialLinks(settings: Record<string, unknown> | undefined): Array<{ id: string; label: string; href: string }> {
  const social = record(settings?.social);
  return SOCIAL_PLATFORMS.flatMap(({ id, label }) => {
    const href = typeof social[id] === "string" ? (social[id] as string).trim() : "";
    return /^https:\/\/[^\s"'<>]+$/i.test(href) ? [{ id, label: label.replace(/ \(.*\)$/, ""), href }] : [];
  });
}

/** The theme's custom CSS limited to the store (selectors start at `[data-jelly-theme]`), or null. */
export function themeCustomCss(settings: Record<string, unknown> | undefined, themeId?: string, themeVersion?: string): string | null {
  const scope = themeId && themeVersion ? `[data-jelly-theme="${themeId}"][data-jelly-theme-version="${themeVersion}"]` : "[data-jelly-theme]";
  return scopeCustomCss(record(settings?.advanced).customCss, scope, MAX_THEME_CSS_LENGTH);
}

/** Secondary button styles drawn by storefront-base.css (Buttons > Secondary button style). */
export const SECONDARY_BUTTON_STYLES = ["outlined", "soft", "filled", "link"] as const;
export type SecondaryButtonStyle = (typeof SECONDARY_BUTTON_STYLES)[number];

/**
 * Data attributes for a theme root, read from its tokens (its style): card style, card photo fit and secondary button
 * style. Spread on every element that carries data-jelly-theme; an undefined value keeps the theme's own look.
 */
export function themeRootAttributes(style: object | null | undefined): Record<"data-card-layout" | "data-card-fit" | "data-secondary-button" | "data-type-roles" | "data-theme-options", string | undefined> {
  const tokens = style as Record<string, unknown> | null | undefined;
  const value = tokens?.["--jelly-secondary-button-style"];
  const roles = tokens?.["--jelly-type-roles"];
  const options = tokens?.["--jelly-theme-options"];
  return {
    "data-card-layout": cardLayoutAttribute(style),
    "data-card-fit": cardFitAttribute(style),
    "data-secondary-button": typeof value === "string" && (SECONDARY_BUTTON_STYLES as readonly string[]).includes(value) ? value : undefined,
    "data-type-roles": typeof roles === "string" && /^[a-z -]+$/.test(roles) ? roles : undefined,
    "data-theme-options": typeof options === "string" && /^[a-z -]+$/.test(options) ? options : undefined,
  };
}

/** Card styles drawn by storefront-base.css (template programme card archetypes C1, C2, C4, C5, C7, C3). */
export const PRODUCT_CARD_LAYOUTS = ["tall", "square", "tinted", "technical", "landscape", "quick-add", "minimal"] as const;
export type ProductCardLayout = (typeof PRODUCT_CARD_LAYOUTS)[number];

/**
 * The value for the theme root's data-card-layout attribute, read from the theme tokens (the root's style),
 * so every place that draws a theme root only needs its tokens. Undefined keeps the theme's own card.
 */
/**
 * The theme root's data-card-fit attribute (Product cards > Product photos): "crop" fills a fixed frame, "whole" shows
 * the whole product inside it on a soft background (packshot). Undefined keeps the theme's own card photos.
 */
export function cardFitAttribute(style: object | null | undefined): "crop" | "whole" | undefined {
  const value = (style as Record<string, unknown> | null | undefined)?.["--jelly-card-fit"];
  return value === "crop" || value === "whole" ? value : undefined;
}

export function cardLayoutAttribute(style: object | null | undefined): ProductCardLayout | undefined {
  const value = (style as Record<string, unknown> | null | undefined)?.["--jelly-card-layout"];
  return typeof value === "string" && (PRODUCT_CARD_LAYOUTS as readonly string[]).includes(value) ? value as ProductCardLayout : undefined;
}
