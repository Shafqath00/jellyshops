// Draws the simple placeholder pictures for Jelly Minimal's sample products (no real photography yet).
//   node scripts/make-minimal-placeholders.mjs
// Writes WebP files to the theme's assets folder (read by the installer locally) and to public/themes/jelly-signature
// (the copies a deployed backend downloads). Replace a picture by dropping a real photo with the same name.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sharp = createRequire(path.join(root, "jellyshops", "package.json"))("sharp");
const outputs = [
  path.join(root, "jellyshops/packages/storefront-themes/src/themes/jelly-signature/assets"),
  path.join(root, "jellyshops/public/themes/jelly-signature"),
];
outputs.forEach((directory) => mkdirSync(directory, { recursive: true }));

const SIZE = 1200;
// Each picture: a soft background, a floor line and one plain shape for the object.
const pictures = {
  cushion: { bg: "#efe6da", shape: `<rect x="300" y="330" width="600" height="560" rx="70" fill="#c9b79f"/><path d="M300 400 Q600 470 900 400" stroke="#b6a287" stroke-width="10" fill="none"/>` },
  throw: { bg: "#e7ebe4", shape: `<rect x="260" y="300" width="680" height="620" rx="20" fill="#a9b8a3"/><g stroke="#93a48d" stroke-width="14"><path d="M260 420H940M260 540H940M260 660H940M260 780H940"/></g>` },
  mug: { bg: "#f1ece6", shape: `<path d="M370 380H760V760Q760 900 620 900H510Q370 900 370 760Z" fill="#d8cfc4"/><path d="M760 470H830Q910 470 910 560T830 650H760" stroke="#d8cfc4" stroke-width="44" fill="none"/>` },
  bowls: { bg: "#ece8e1", shape: `<path d="M240 560H760Q760 800 500 800T240 560Z" fill="#cfc6b9"/><path d="M520 470H960Q960 680 740 680T520 470Z" fill="#e0d9ce"/>` },
  tote: { bg: "#f0ebe1", shape: `<rect x="320" y="460" width="560" height="460" rx="24" fill="#d7c9ae"/><path d="M440 460V380Q440 300 520 300H680Q760 300 760 380V460" stroke="#bfae8f" stroke-width="34" fill="none"/>` },
  cardholder: { bg: "#e8e4df", shape: `<rect x="330" y="420" width="540" height="360" rx="36" fill="#8a7864"/><rect x="330" y="520" width="540" height="12" fill="#6f604f"/>` },
  candle: { bg: "#f2ede7", shape: `<rect x="410" y="480" width="380" height="400" rx="40" fill="#e3dacd"/><rect x="580" y="380" width="14" height="100" rx="7" fill="#6f604f"/><ellipse cx="587" cy="360" rx="26" ry="42" fill="#e8b96a"/>` },
  shirt: { bg: "#e9eaee", shape: `<path d="M420 300L300 400L360 480L420 440V900H780V440L840 480L900 400L780 300Q700 370 600 370T420 300Z" fill="#c9ced9"/>` },
};

for (const [name, { bg, shape }] of Object.entries(pictures)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
    <rect width="${SIZE}" height="${SIZE}" fill="${bg}"/>
    <ellipse cx="600" cy="930" rx="340" ry="26" fill="#000" opacity="0.07"/>
    ${shape}
  </svg>`;
  const bytes = await sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer();
  for (const directory of outputs) writeFileSync(path.join(directory, `${name}.webp`), bytes);
}
console.log(`Wrote ${Object.keys(pictures).length} placeholder pictures to ${outputs.length} folders`);
