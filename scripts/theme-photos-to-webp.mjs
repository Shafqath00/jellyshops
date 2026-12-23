// Turns downloaded photos into a theme's pictures, replacing the drawings of the same names.
//
//   node scripts/theme-photos-to-webp.mjs <theme id> <folder with the photos> <file name prefix> <name> [<name> ...]
//
// Reads <folder>/<prefix><name>.png and writes themes/<theme id>/assets/<name>.webp (WebP, quality 82) in the shape the old
// picture had, cut from the middle, never larger than the photo itself. Record the photos in the theme's SOURCES.md, then run
// node scripts/generate-theme-assets.mjs <theme id>.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sharp = createRequire(path.join(root, "jellyshops", "package.json"))("sharp");
const [themeId, folder, prefix, ...names] = process.argv.slice(2);
if (!names.length) { console.error("Usage: node scripts/theme-photos-to-webp.mjs <theme id> <folder> <file name prefix> <name> [<name> ...]"); process.exit(1); }

for (const name of names) {
  const source = path.join(folder, `${prefix}${name}.png`);
  const target = path.join(root, "jellyshops", "packages", "storefront-themes", "src", "themes", themeId, "assets", `${name}.webp`);
  for (const file of [source, target]) if (!existsSync(file)) { console.error(`Not found: ${file}`); process.exit(1); }
  const old = await sharp(readFileSync(target)).metadata();
  const photo = await sharp(source).metadata();
  const scale = Math.min(1, photo.width / old.width, photo.height / old.height);
  const { data, info } = await sharp(source).resize({ width: Math.round(old.width * scale), height: Math.round(old.height * scale), fit: "cover" }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  writeFileSync(target, data);
  console.log(`${name}.webp  ${info.width}x${info.height}  ${Math.round(info.size / 1024)} KB`);
}
