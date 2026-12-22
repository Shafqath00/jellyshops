/**
 * Puts an uploaded theme's CSS in the storefront's cascade layers, where it competes with the platform and theme rules by
 * weight and order. Outside a layer it would beat all of them. The layers and their order: src/app/globals.css.
 */
export const inStorefrontLayer = (css: string): string => `@layer jelly.components {\n${css}\n}`;

/**
 * A merchant's custom CSS: the owner layer puts it above every theme, like their other choices. It is written in the
 * components layer too, because for !important rules the order of layers is reversed (the earlier one wins).
 */
export const inOwnerLayer = (css: string): string => `${inStorefrontLayer(css)}\n@layer jelly.owner {\n${css}\n}`;
