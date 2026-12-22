/**
 * The Jellyshop mascot as flat shapes, in the design units of the app icon (1000 x 1000): a jelly shop with a striped
 * awning for hair and two pill shades. No React and no other imports, so scripts/build-brand-logo.mjs reads it too.
 * The 3D mascot (mascot-engine.ts) is built from the same numbers, which is why the logo can turn into it.
 */
export const GRAPE = "#6743FC";
export const LIME = "#C9FF18";
export const INK = "#0A0A0A";
export const LILAC = "#B3A6FF";

/** Awning: top edge left/right, bottom edge left/right, top y, bottom y, number of stripes. */
export const AWNING = { tx0: 250, tx1: 750, bx0: 180, bx1: 820, ty: 270, by: 470, stripes: 5 } as const;
export const SCALLOP = (AWNING.bx1 - AWNING.bx0) / AWNING.stripes / 2;

export const BODY_PATH = "M250,470 C215,620 215,780 260,860 C300,935 700,935 740,860 C785,780 785,620 750,470 Z";
/** The lilac shading: everything outside a big circle, clipped to the body. */
export const SHADE_PATH = "M0,0 H1000 V1000 H0 Z M90,560 A340,340 0 1 0 770,560 A340,340 0 1 0 90,560 Z";

const { tx0, tx1, bx0, bx1, ty, by, stripes } = AWNING;
const topX = (i: number) => tx0 + ((tx1 - tx0) * i) / stripes;
const bottomX = (i: number) => bx0 + ((bx1 - bx0) * i) / stripes;
const round = (value: number) => Math.round(value * 100) / 100;

function along(x0: number, y0: number, x1: number, y1: number, distance: number) {
  const length = Math.hypot(x1 - x0, y1 - y0);
  return `${round(x0 + ((x1 - x0) * distance) / length)},${round(y0 + ((y1 - y0) * distance) / length)}`;
}

function awning() {
  const r = 40;
  let path = `M${tx0 + r},${ty} L${tx1 - r},${ty} C${tx1},${ty} ${tx1},${ty} ${along(tx1, ty, bx1, by, r)} L${bx1},${by}`;
  for (let i = stripes - 1; i >= 0; i--) path += ` A${SCALLOP},${SCALLOP} 0 0 1 ${bottomX(i)},${by}`;
  return `${path} L${along(tx0, ty, bx0, by, r)} C${tx0},${ty} ${tx0},${ty} ${tx0 + r},${ty} Z`;
}
export const AWNING_PATH = awning();

/** The white stripes (every second one). */
export const WHITE_STRIPES = [1, 3].map((i) =>
  `M${topX(i)},${ty} L${topX(i + 1)},${ty} L${bottomX(i + 1)},${by} A${SCALLOP},${SCALLOP} 0 0 1 ${bottomX(i)},${by} Z`);
export const SEAMS = [1, 2, 3, 4].map((i) => `M${topX(i)},${ty} L${bottomX(i)},${by}`);

/** Where each lens sits; lenses are 35 x 27 pills turned -10 degrees and scaled by LENS_SCALE. */
export const LENS_SCALE = 5.8;
export const LENS_X = [-15, 15] as const;
export const lensTransform = (x: number) => `translate(${500 + x * LENS_SCALE} ${690 - 2 * LENS_SCALE}) rotate(-10) scale(${LENS_SCALE})`;
export const GLINT_PATH = "M-7,5 L1,-5 M-1,7 L4,1";

/** How the mascot is placed inside the purple app icon: tilted and cropped by the tile. */
export const ICON_TRANSFORM = "translate(600 640) rotate(-20) scale(1.45) translate(-500 -600)";
export const ICON_RADIUS = 230;

export function asterisk(r: number) {
  const d = round(r * 0.707);
  return `M0,${-r} L0,${r} M${-r},0 L${r},0 M${-d},${-d} L${d},${d} M${-d},${d} L${d},${-d}`;
}

/** The whole flat mascot as SVG markup (without its shades when a drawing adds its own eyes). `id` keeps the clip paths unique on a page. */
export function flatMascotMarkup(id: string, shades = true) {
  const ink = `stroke="${INK}" stroke-width="16"`;
  return `<defs><clipPath id="${id}b"><path d="${BODY_PATH}"/></clipPath><clipPath id="${id}a"><path d="${AWNING_PATH}"/></clipPath></defs>`
    + `<path d="${BODY_PATH}" fill="#fff"/>`
    + `<path d="${SHADE_PATH}" fill-rule="evenodd" fill="${LILAC}" fill-opacity=".55" clip-path="url(#${id}b)"/>`
    + `<ellipse rx="48" ry="20" fill="#fff" fill-opacity=".55" transform="translate(300 610) rotate(-70)"/>`
    + `<path d="${BODY_PATH}" fill="none" ${ink} stroke-linejoin="round"/>`
    + `<path d="${AWNING_PATH}" fill="${GRAPE}"/>`
    + `<g clip-path="url(#${id}a)">${WHITE_STRIPES.map((d) => `<path d="${d}" fill="#fff"/>`).join("")}<path d="M280,300 L700,300" stroke="#fff" stroke-opacity=".45" stroke-width="10"/></g>`
    + SEAMS.map((d) => `<path d="${d}" ${ink} stroke-linecap="round"/>`).join("")
    + `<path d="${AWNING_PATH}" fill="none" ${ink} stroke-linejoin="round"/>`
    + (shades ? LENS_X : []).map((x) => `<g transform="${lensTransform(x)}"><rect x="-17.5" y="-13.5" width="35" height="27" rx="13.5" fill="${INK}"/><path d="${GLINT_PATH}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2.4" stroke-linecap="round"/></g>`).join("");
}

/** The app icon (purple tile with the mascot leaning out of it), 1000 x 1000. */
export function iconMarkup(id: string) {
  return `<defs><clipPath id="${id}t"><rect width="1000" height="1000" rx="${ICON_RADIUS}"/></clipPath></defs>`
    + `<rect width="1000" height="1000" rx="${ICON_RADIUS}" fill="${GRAPE}"/>`
    + `<g clip-path="url(#${id}t)"><g transform="${ICON_TRANSFORM}">${flatMascotMarkup(id)}</g></g>`;
}
