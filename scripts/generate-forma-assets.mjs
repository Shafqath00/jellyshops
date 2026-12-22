import { cpSync, mkdirSync } from "node:fs";
import { writeThemeCss } from "./theme-css.mjs";

const source = new URL("../jellyshops/packages/storefront-themes/src/themes/jelly-forma/", import.meta.url);
writeThemeCss("jelly-forma", "generate-forma-assets.mjs");
const publicAssets = new URL("../jellyshops/public/themes/jelly-forma/", import.meta.url);
mkdirSync(publicAssets, { recursive: true });
cpSync(new URL("assets/", source), publicAssets, { recursive: true });
console.log("Generated Forma styles and public assets");
