// Turns a folder theme's theme.css into the app stylesheet (scoped to the theme) and copies its assets to public/.
//   node scripts/generate-theme-assets.mjs jelly-halo
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { writeThemeCss } from "./theme-css.mjs";

const id = process.argv[2];
if (!/^[a-z0-9-]+$/.test(id ?? "")) throw new Error("Usage: node scripts/generate-theme-assets.mjs <theme-id>");
const source = new URL(`../jellyshops/packages/storefront-themes/src/themes/${id}/`, import.meta.url);
writeThemeCss(id, `generate-theme-assets.mjs ${id}`);
const publicAssets = new URL(`../jellyshops/public/themes/${id}/`, import.meta.url);
mkdirSync(publicAssets, { recursive: true });
cpSync(new URL("assets/", source), publicAssets, { recursive: true });

// Smaller copies of wide photos for phones: name-640.webp and name-1024.webp next to the original, in public/ only.
// The renderer asks for them with srcset (cardPhotoSrcSet in storefront-ui lists which themes have them).
const sharp = createRequire(import.meta.url)(fileURLToPath(new URL("../jellyshops/node_modules/sharp", import.meta.url)));
let variants = 0;
for (const file of readdirSync(new URL("assets/", source)).filter((name) => /^[a-z0-9-]+\.webp$/.test(name) && !/-(640|1024)\.webp$/.test(name))) {
  const original = fileURLToPath(new URL(`assets/${file}`, source));
  const { width = 0 } = await sharp(original).metadata();
  if (width < 1500) continue;
  for (const size of [640, 1024]) { await sharp(original).resize({ width: size }).webp({ quality: 80 }).toFile(fileURLToPath(new URL(`${file.replace(/\.webp$/, "")}-${size}.webp`, publicAssets))); variants += 1; }
}
console.log(`Generated ${id} styles and public assets${variants ? ` (${variants} smaller photo copies)` : ""}`);
