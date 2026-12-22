// Writes the Jellyshop logo files from the mascot's flat art (src/features/mascot/flat-art.ts):
// public/brand/*.svg, public/favicon.svg, public/favicon.ico, public/apple-touch-icon.png and
// src/features/mascot/wordmark.generated.ts. Run after changing the art: node scripts/build-brand-logo.mjs
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { iconMarkup, INK } from "../src/features/mascot/flat-art.ts";

const require = createRequire(import.meta.url);
const sharp = require("sharp");
const bundled = require("next/dist/compiled/@next/font/dist/fontkit");
const fontkit = bundled.default ?? bundled;
const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

// DM Sans outlines (OFL, licence beside the font). The compiled fontkit reads the regular weight only, so the heavy
// weight of the wordmark comes from an outline stroke in the same colour.
const font = (fontkit.create ?? fontkit)(readFileSync(at("src/features/auth/assets/dm-sans.woff2")));
const SIZE = 46, STROKE = 58, TRACK = 16;
const scale = SIZE / font.unitsPerEm;
const num = (value) => String(Math.round(value * 100) / 100);
function outline(text) {
  let x = 0, d = "";
  for (const glyph of font.layout(text).glyphs) {
    for (const { command, args } of glyph.path.commands) {
      const letter = { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "Z" }[command];
      d += letter + args.map((value, i) => num(i % 2 ? -value * scale : (value + x) * scale)).join(" ");
    }
    x += glyph.advanceWidth + TRACK;
  }
  return { d, width: Number(num((x - TRACK) * scale)) };
}
const jelly = outline("jelly"), shop = outline("shop");
const stroke = num(STROKE * scale);
const GAP = 0.8, BASELINE = 50, TEXT_X = 87;
const width = Math.ceil(TEXT_X + jelly.width + GAP + shop.width + 3);

const icon = `<g transform="scale(.072)">${iconMarkup("m")}</g>`;
const logo = (colour) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 72" role="img" aria-labelledby="title"><title id="title">Jellyshop</title>${icon}`
  + `<g fill="${colour}" stroke="${colour}" stroke-width="${stroke}"><path transform="translate(${TEXT_X} ${BASELINE})" d="${jelly.d}"/><path transform="translate(${num(TEXT_X + jelly.width + GAP)} ${BASELINE})" d="${shop.d}"/></g></svg>\n`;
writeFileSync(at("public/brand/jellyshop.svg"), logo(INK));
writeFileSync(at("public/brand/jellyshop-dark.svg"), logo("#FAFAF7"));

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" role="img" aria-labelledby="title"><title id="title">Jellyshop</title>${iconMarkup("m")}</svg>\n`;
writeFileSync(at("public/favicon.svg"), favicon);
const png = (size) => sharp(Buffer.from(favicon), { density: 300 }).resize(size, size).png().toBuffer();
writeFileSync(at("public/apple-touch-icon.png"), await png(180));

const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(png));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
images.forEach((image, i) => {
  const entry = 6 + 16 * i;
  head[entry] = sizes[i]; head[entry + 1] = sizes[i];
  head.writeUInt16LE(1, entry + 4); head.writeUInt16LE(32, entry + 6);
  head.writeUInt32LE(image.length, entry + 8); head.writeUInt32LE(offset, entry + 12);
  offset += image.length;
});
writeFileSync(at("public/favicon.ico"), Buffer.concat([head, ...images]));

writeFileSync(at("src/features/mascot/wordmark.generated.ts"), `// Written by scripts/build-brand-logo.mjs. Do not edit by hand.
export const LOGO_WIDTH = ${width};
export const TEXT_X = ${TEXT_X};
export const BASELINE = ${BASELINE};
export const WORD_GAP = ${GAP};
export const WORD_STROKE = ${stroke};
export const JELLY = { width: ${jelly.width}, d: "${jelly.d}" };
export const SHOP = { width: ${shop.width}, d: "${shop.d}" };
`);
console.log(`Logo ${width} x 72 written.`);
