// Draws the simple placeholder pictures for the sample products of Jelly Minimal, Jelly Avenue and Jelly Origin (no real photography yet).
//   node scripts/make-minimal-placeholders.mjs [jelly-signature|jelly-avenue|jelly-origin]   (default: all)
// Writes WebP files to the theme's assets folder (read by the installer locally) and to public/themes/<id>
// (the copies a deployed backend downloads). Replace a picture by dropping a real photo with the same name.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sharp = createRequire(path.join(root, "jellyshops", "package.json"))("sharp");

const SIZE = 1200;
// Each picture: a soft background, a floor line and one plain shape for the object. Square unless `size` says otherwise.
const SETS = {
"jelly-signature": {
  cushion: { bg: "#efe6da", shape: `<rect x="300" y="330" width="600" height="560" rx="70" fill="#c9b79f"/><path d="M300 400 Q600 470 900 400" stroke="#b6a287" stroke-width="10" fill="none"/>` },
  throw: { bg: "#e7ebe4", shape: `<rect x="260" y="300" width="680" height="620" rx="20" fill="#a9b8a3"/><g stroke="#93a48d" stroke-width="14"><path d="M260 420H940M260 540H940M260 660H940M260 780H940"/></g>` },
  mug: { bg: "#f1ece6", shape: `<path d="M370 380H760V760Q760 900 620 900H510Q370 900 370 760Z" fill="#d8cfc4"/><path d="M760 470H830Q910 470 910 560T830 650H760" stroke="#d8cfc4" stroke-width="44" fill="none"/>` },
  bowls: { bg: "#ece8e1", shape: `<path d="M240 560H760Q760 800 500 800T240 560Z" fill="#cfc6b9"/><path d="M520 470H960Q960 680 740 680T520 470Z" fill="#e0d9ce"/>` },
  tote: { bg: "#f0ebe1", shape: `<rect x="320" y="460" width="560" height="460" rx="24" fill="#d7c9ae"/><path d="M440 460V380Q440 300 520 300H680Q760 300 760 380V460" stroke="#bfae8f" stroke-width="34" fill="none"/>` },
  cardholder: { bg: "#e8e4df", shape: `<rect x="330" y="420" width="540" height="360" rx="36" fill="#8a7864"/><rect x="330" y="520" width="540" height="12" fill="#6f604f"/>` },
  candle: { bg: "#f2ede7", shape: `<rect x="410" y="480" width="380" height="400" rx="40" fill="#e3dacd"/><rect x="580" y="380" width="14" height="100" rx="7" fill="#6f604f"/><ellipse cx="587" cy="360" rx="26" ry="42" fill="#e8b96a"/>` },
  shirt: { bg: "#e9eaee", shape: `<path d="M420 300L300 400L360 480L420 440V900H780V440L840 480L900 400L780 300Q700 370 600 370T420 300Z" fill="#c9ced9"/>` },
},
"jelly-avenue": {
  coat: { bg: "#e4e6ea", shape: `<path d="M430 280L330 360L360 900H590V420L610 420V900H840L870 360L770 280Q690 340 600 340T430 280Z" fill="#8f98a8"/><rect x="590" y="420" width="20" height="480" fill="#7a8394"/>` },
  blazer: { bg: "#e9e7e3", shape: `<path d="M420 300L320 380L360 760H840L880 380L780 300L600 560Z" fill="#3b4254"/><path d="M600 560L520 420M600 560L680 420" stroke="#2a3040" stroke-width="12"/>` },
  trousers: { bg: "#ece9e4", shape: `<path d="M420 300H780L820 900H640L600 520L560 900H380Z" fill="#b9ab96"/>` },
  knit: { bg: "#eae6e1", shape: `<path d="M430 320L290 420L340 560L430 520V860H770V520L860 560L910 420L770 320Q690 380 600 380T430 320Z" fill="#cdbfae"/><g stroke="#bcae9b" stroke-width="8"><path d="M430 780H770M430 700H770M430 620H770"/></g>` },
  scarf: { bg: "#e7e9ec", shape: `<path d="M380 340Q600 260 820 340V440Q600 380 380 440Z" fill="#a9b4c4"/><rect x="500" y="430" width="140" height="440" rx="10" fill="#a9b4c4"/><g stroke="#8f9cb0" stroke-width="8"><path d="M500 830V870M530 830V870M560 830V870M590 830V870M620 830V870"/></g>` },
  belt: { bg: "#ece8e3", shape: `<rect x="220" y="540" width="760" height="110" rx="20" fill="#6b5a49"/><rect x="560" y="520" width="90" height="150" rx="14" fill="none" stroke="#c8b9a3" stroke-width="16"/>` },
  boots: { bg: "#e6e4e1", shape: `<path d="M420 300H620V620L840 700Q900 730 900 800V860H400V300Z" fill="#4a4036"/><rect x="400" y="830" width="500" height="30" fill="#2f2822"/>` },
  bag: { bg: "#eae7e2", shape: `<path d="M300 520H900L860 900H340Z" fill="#7d8a7a"/><path d="M450 520V430Q450 340 540 340H660Q750 340 750 430V520" stroke="#6a766a" stroke-width="30" fill="none"/>` },
},
"jelly-origin": {
  // Products and category tiles, square; the design crops them to its own frame.
  jacket: { bg: "#e9edea", shape: `<path d="M410 280L250 360L280 700L380 690V930H820V690L920 700L950 360L790 280Q700 340 600 340T410 280Z" fill="#3f6350"/><path d="M600 340V930" stroke="#2f4f3e" stroke-width="8"/><g fill="#365745"><rect x="430" y="480" width="120" height="110" rx="8"/><rect x="430" y="720" width="130" height="130" rx="8"/><rect x="640" y="720" width="130" height="130" rx="8"/></g>` },
  "jacket-back": { bg: "#e9edea", shape: `<path d="M410 280L250 360L280 700L380 690V930H820V690L920 700L950 360L790 280Q700 310 600 310T410 280Z" fill="#3f6350"/><path d="M382 430H818" stroke="#2f4f3e" stroke-width="8"/>` },
  fabric: { bg: "#3f6350", floor: false, shape: `<g stroke="#365745" stroke-width="14">${Array.from({ length: 34 }, (_, i) => `<path d="M${i * 72 - 1200} 1200L${i * 72} 0"/>`).join("")}</g><path d="M0 820Q380 700 640 860T1200 780V1200H0Z" fill="#2f4f3e" opacity=".55"/>` },
  shirt: { bg: "#e6e9ec", shape: `<path d="M430 290L250 390L330 540L410 500V930H790V500L870 540L950 390L770 290L600 380Z" fill="#fbfbf9"/><path d="M600 380V930M430 290L540 420L600 380L660 420L770 290" stroke="#d5d8da" stroke-width="8" fill="none"/>` },
  knit: { bg: "#e4e8e3", shape: `<path d="M430 310L250 420L300 760L410 740V930H790V740L900 760L950 420L770 310Q690 370 600 370T430 310Z" fill="#d6c8ae"/><g stroke="#c4b496" stroke-width="7">${Array.from({ length: 10 }, (_, i) => `<path d="M${440 + i * 36} 400V925"/>`).join("")}</g>` },
  trousers: { bg: "#eceeec", shape: `<path d="M430 270H770L880 940H650L600 480L550 940H320Z" fill="#2a2f32"/><rect x="430" y="270" width="340" height="44" fill="#1d2123"/>` },
  tote: { bg: "#e7ebe7", shape: `<path d="M470 470V340Q470 270 530 270H670Q730 270 730 340V470" stroke="#d9d3c3" stroke-width="30" fill="none"/><path d="M330 460H870L840 940H360Z" fill="#f4f0e4"/><path d="M330 460H870L867 505H333Z" fill="#e4ddcb"/>` },
  beanie: { bg: "#e9e6de", shape: `<path d="M350 760Q330 400 600 400T850 760Z" fill="#3f6350"/><rect x="325" y="740" width="550" height="150" rx="30" fill="#2f4f3e"/><g stroke="#365745" stroke-width="8" fill="none"><path d="M450 740Q440 520 540 415M600 740V400M750 740Q760 520 660 415"/></g>` },
  shoes: { bg: "#e3e7ea", shape: `<path d="M270 640Q330 660 400 600L500 520L640 680Q760 720 900 730Q940 760 930 840H270Z" fill="#fbfbf9"/><path d="M260 830H940V880Q940 900 915 900H285Q260 900 260 880Z" fill="#cfd4d2"/><path d="M520 580L600 540M560 630L645 590M605 675L690 640" stroke="#b9bfbd" stroke-width="12"/>` },
  bottle: { bg: "#eef0ec", shape: `<rect x="545" y="260" width="110" height="100" rx="14" fill="#c9cec9"/><path d="M480 460Q480 360 560 360H640Q720 360 720 460V890Q720 930 680 930H520Q480 930 480 890Z" fill="#3f6350"/><path d="M520 470V880" stroke="#5d8270" stroke-width="16" stroke-linecap="round"/>` },
  "tile-women": { bg: "#dfe6e1", shape: `<path d="M300 380L200 440L240 560L300 535V850H580V535L640 560L680 440L580 380L440 450Z" fill="#fbfbf9"/><path d="M700 420H930L1000 930H850L815 600L780 930H630Z" fill="#2a2f32"/>` },
  "tile-men": { bg: "#e8e5dc", shape: `<path d="M600 200V270M600 270L330 400M600 270L870 400" stroke="#8c7a5f" stroke-width="16" fill="none"/><path d="M430 340L300 420L330 740L420 730V950H780V730L870 740L900 420L770 340Q690 390 600 390T430 340Z" fill="#3f6350"/><path d="M600 390V950" stroke="#2f4f3e" stroke-width="8"/>` },
  "tile-accessories": { bg: "#dde3e6", shape: `<path d="M330 520V420Q330 360 385 360H535Q590 360 590 420V520" stroke="#d9d3c3" stroke-width="24" fill="none"/><path d="M220 510H700L675 930H245Z" fill="#f4f0e4"/><path d="M745 830Q735 640 885 640T1025 830Z" fill="#3f6350"/><rect x="725" y="815" width="320" height="105" rx="24" fill="#2f4f3e"/>` },
  // Wide pictures.
  hero: { size: [2000, 1200], bg: "#cfd9d2", floor: false, shape: `<rect width="620" height="1200" fill="#dbe3dd"/><path d="M0 1010H2000V1200H0Z" fill="#b4c1b8"/><path d="M880 300H1880M930 300V1030M1830 300V1030" stroke="#8c7a5f" stroke-width="18" fill="none"/><path d="M1000 340L950 380L965 800H1160L1175 380L1125 340Z" fill="#fbfbf9"/><path d="M1190 340L1140 380L1155 880H1350L1365 380L1315 340Z" fill="#3f6350"/><path d="M1400 340L1360 380L1375 780H1545L1560 380L1515 340Z" fill="#d6c8ae"/><path d="M1600 340H1770L1800 930H1695L1685 560L1675 930H1570Z" fill="#2a2f32"/>` },
  story: { size: [1500, 1200], bg: "#e8e5dc", floor: false, shape: `<path d="M0 860H1500V1200H0Z" fill="#c9b38f"/><rect x="160" y="640" width="900" height="110" rx="55" fill="#3f6350"/><circle cx="1060" cy="695" r="55" fill="#2f4f3e"/><rect x="220" y="750" width="960" height="110" rx="55" fill="#fbfbf9"/><circle cx="1180" cy="805" r="55" fill="#dcdcd6"/><rect x="300" y="530" width="760" height="110" rx="55" fill="#d6c8ae"/><circle cx="1060" cy="585" r="55" fill="#bba985"/>` },
  look: { size: [1500, 1200], bg: "#eef0ec", floor: false, shape: `<path d="M430 220L290 290L315 590L400 580V790H760V580L845 590L870 290L730 220Q660 270 580 270T430 220Z" fill="#3f6350"/><path d="M580 270V790" stroke="#2f4f3e" stroke-width="8"/><path d="M930 420H1190L1270 1010H1100L1060 600L1020 1010H850Z" fill="#2a2f32"/><path d="M380 900Q430 910 480 870L540 820L620 910Q690 930 750 935V990H380Z" fill="#fbfbf9"/><rect x="372" y="980" width="386" height="34" rx="14" fill="#cfd4d2"/>` },
},
};

const wanted = process.argv[2] ? [process.argv[2]] : Object.keys(SETS);
for (const themeId of wanted) {
  const pictures = SETS[themeId];
  if (!pictures) throw new Error(`No placeholder set for ${themeId}`);
  const outputs = [
    path.join(root, `jellyshops/packages/storefront-themes/src/themes/${themeId}/assets`),
    path.join(root, `jellyshops/public/themes/${themeId}`),
  ];
  outputs.forEach((directory) => mkdirSync(directory, { recursive: true }));
  for (const [name, { bg, shape, size = [SIZE, SIZE], floor = true }] of Object.entries(pictures)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size[0]}" height="${size[1]}" viewBox="0 0 ${size[0]} ${size[1]}">
      <rect width="${size[0]}" height="${size[1]}" fill="${bg}"/>
      ${floor ? `<ellipse cx="600" cy="930" rx="340" ry="26" fill="#000" opacity="0.07"/>` : ""}
      ${shape}
    </svg>`;
    const bytes = await sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer();
    for (const directory of outputs) writeFileSync(path.join(directory, `${name}.webp`), bytes);
  }
  console.log(`${themeId}: wrote ${Object.keys(pictures).length} placeholder pictures to ${outputs.length} folders`);
}
