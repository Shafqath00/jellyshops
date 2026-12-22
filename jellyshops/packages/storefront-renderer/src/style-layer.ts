/**
 * Puts CSS written into the page (a merchant's custom CSS, an uploaded theme) in the storefront's cascade layer, so it
 * competes with the platform and theme rules by weight and order. Outside a layer it would beat all of them.
 * The layers and their order: src/app/globals.css.
 */
export const inStorefrontLayer = (css: string): string => `@layer jelly.components {\n${css}\n}`;
