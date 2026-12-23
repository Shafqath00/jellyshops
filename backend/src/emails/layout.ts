/**
 * The one design for every email Jellyshop sends (docs/features/emails.md). Each email is a small shopfront: a white
 * sign, a striped awning made of table cells (no picture, so any colour works), a poster with one headline, one
 * sentence and one button, then the plain facts underneath. Tables and inline styles only, because that is what email
 * apps understand. Owners cannot change the design; shoppers' emails take the shop's name, logo and colour.
 *
 * Every piece of text passed in is escaped here. Addresses that are not http(s) are never linked.
 */
const INK = "#0A0A0A", GRAPE = "#6743FC", LIME = "#C9FF18", LILAC = "#B3A6FF", AMBER = "#FFB547";
const SANS = "'Geist','Helvetica Neue',Helvetica,Arial,sans-serif";

/** Where the logo and mascot pictures are served from: `jellyshops/public/images/email` on the public site. */
const DEFAULT_PICTURES = "https://jellyshop.io/images/email";
const picturesBase = () => (process.env.EMAIL_PICTURES_BASE || DEFAULT_PICTURES).replace(/\/$/, "");

/** Colours of one poster: ground, words, softer words, the coloured awning stripe, the button and its words. */
export interface Poster {
  ground: string; text: string; soft: string; stripe: string; button: string; buttonText: string;
  /** Draw a dark line round the awning. */
  outlined: boolean;
}

export const POSTERS = {
  lime: { ground: LIME, text: INK, soft: "#26300A", stripe: GRAPE, button: INK, buttonText: "#FFFFFF", outlined: true },
  grape: { ground: GRAPE, text: "#FFFFFF", soft: "#FFFFFF", stripe: LIME, button: LIME, buttonText: INK, outlined: true },
  lilac: { ground: LILAC, text: INK, soft: "#1E1743", stripe: GRAPE, button: INK, buttonText: "#FFFFFF", outlined: true },
  amber: { ground: AMBER, text: INK, soft: "#33200A", stripe: GRAPE, button: INK, buttonText: "#FFFFFF", outlined: true },
  ink: { ground: INK, text: "#FFFFFF", soft: "#D6D6DB", stripe: GRAPE, button: LIME, buttonText: INK, outlined: true },
} satisfies Record<string, Poster>;

/** The mascot pictures, with the words read out for each. */
export const PICTURES = {
  key: "The Jellyshop mascot holding a big purple key",
  open: "The Jellyshop mascot jumping behind an Open sign",
  order: "The Jellyshop mascot lifting a parcel over its head",
  sale: "The Jellyshop mascot holding up a big sale tag",
  clock: "The Jellyshop mascot next to a big alarm clock",
  closed: "The Jellyshop mascot behind a Closed sign",
  card: "The Jellyshop mascot between two halves of a snapped card",
} as const;

export const escapeHtml = (value: unknown): string =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const escapeLines = (value: string) => escapeHtml(value).replace(/\r\n|\r|\n/g, "<br>");

export function safeWebUrl(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? value : undefined;
  } catch { return undefined; }
}

/** An order line's saved photo as a full address: the shop's own files are stored as "/api/public/media/…" paths. */
export function emailPhoto(saved: unknown, apiBaseUrl: string | undefined): string | undefined {
  if (typeof saved !== "string" || !saved) return undefined;
  if (!saved.startsWith("/")) return safeWebUrl(saved);
  if (!saved.startsWith("/api/public/media/") || !apiBaseUrl) return undefined;
  return safeWebUrl(`${apiBaseUrl.replace(/\/$/, "")}${saved.split("?")[0]}?w=320`);
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The colour shops get until they choose their own (Settings > Notifications). */
const DEFAULT_SHOP_COLOUR = "#192642";

/** A poster in a shop's own colour, with words and a button that stay readable on any colour. */
export function shopPoster(colour: string | undefined | null): Poster {
  const ground = /^#[0-9a-f]{6}$/i.test(colour ?? "") ? colour! : DEFAULT_SHOP_COLOUR;
  const light = luminance(ground);
  return 1.05 / (light + 0.05) >= 4.5
    ? { ground, text: "#FFFFFF", soft: "#FFFFFF", stripe: ground, button: "#FFFFFF", buttonText: ground, outlined: false }
    : { ground, text: INK, soft: INK, stripe: ground, button: INK, buttonText: "#FFFFFF", outlined: light > 0.6 };
}

const table = (inner: string, style = "") =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;${style}">${inner}</table>`;

function awning(poster: Poster): string {
  const line = poster.outlined ? `border:2px solid ${INK};border-top:0;` : "";
  const cells = Array.from({ length: 10 }, (_, i) => {
    const colour = i % 2 ? "#FFFFFF" : poster.stripe;
    return `<td width="10%" height="44" bgcolor="${colour}" style="height:44px;background:${colour};${line}border-radius:0 0 30px 30px;font-size:0;line-height:0">&nbsp;</td>`;
  });
  return table(`<tr>${cells.join("")}</tr>`, "table-layout:fixed");
}

const button = (label: string, href: string, poster: Poster) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="btn"><tr><td bgcolor="${poster.button}" style="border-radius:999px;background:${poster.button}"><a href="${escapeHtml(href)}" style="display:block;padding:17px 30px;font:700 17px/22px ${SANS};color:${poster.buttonText};text-decoration:none;border-radius:999px;text-align:center">${escapeHtml(label)}</a></td></tr></table>`;

export interface OrderLine {
  name: string;
  /** Choices and personalisation, one per line. */
  details: string[];
  price: string;
  photo?: string;
}
export type TotalRow = readonly [label: string, value: string, strong?: boolean];

/** The parts that can go under the poster. */
export const parts = {
  title: (text: string) => `<h2 class="t" style="margin:0 0 6px;font:700 20px/27px ${SANS};letter-spacing:-.01em;color:${INK}">${escapeHtml(text)}</h2>`,
  text: (text: string) => `<p class="m" style="margin:0 0 16px;font:400 16px/25px ${SANS};color:#45434F;word-break:break-word">${escapeLines(text)}</p>`,
  /** Small print, such as the VAT a total includes. */
  small: (text: string) => `<p class="m" style="margin:6px 0 0;font:400 14px/21px ${SANS};color:#5B5867">${escapeLines(text)}</p>`,
  gap: (height: number) => `<div style="height:${height}px;line-height:${height}px;font-size:0">&nbsp;</div>`,
  /** Label and value, one per line. */
  facts: (rows: ReadonlyArray<readonly [string, string]>) => table(rows.map(([label, value], i) => {
    const line = i ? "border-top:1px solid #E6E3F0;" : "";
    return `<tr><td class="m l" style="padding:14px 12px 14px 0;${line}font:400 16px/23px ${SANS};color:#45434F">${escapeHtml(label)}</td><td class="t l" align="right" style="padding:14px 0;${line}font:700 16px/23px ${SANS};color:${INK};word-break:break-word">${escapeHtml(value)}</td></tr>`;
  }).join("")),
  /** Order lines (with photos when there are any), then the totals. */
  order: (lines: readonly OrderLine[], totals: readonly TotalRow[]) => {
    const photos = lines.some((line) => safeWebUrl(line.photo));
    const rows = lines.map((line) => {
      const photo = safeWebUrl(line.photo);
      const image = photo ? `<img src="${escapeHtml(photo)}" width="76" height="76" alt="" style="display:block;width:76px;height:76px;object-fit:cover;border-radius:12px;background:#F2F0F7">` : "&nbsp;";
      const details = line.details.map((detail) => `<br><span class="m" style="font-weight:400;font-size:14px;color:#5B5867">${escapeHtml(detail)}</span>`).join("");
      return `<tr>${photos ? `<td width="76" style="padding:10px 14px 10px 0">${image}</td>` : ""}<td class="t" style="padding:10px 14px 10px 0;font:700 16px/22px ${SANS};color:${INK};word-break:break-word">${escapeHtml(line.name)}${details}</td><td class="t" align="right" style="padding:10px 0;font:700 16px/22px ${SANS};color:${INK};white-space:nowrap">${escapeHtml(line.price)}</td></tr>`;
    });
    const sums = totals.map(([label, value, strong]) => {
      const cell = `padding:${strong ? "14px 0 0" : "8px 0"};${strong ? "border-top:1px solid #E6E3F0;" : ""}font:${strong ? 700 : 400} ${strong ? 20 : 16}px/26px ${SANS};`;
      return `<tr><td class="${strong ? "t" : "m"} l" style="${cell}color:${strong ? INK : "#45434F"}">${escapeHtml(label)}</td><td class="t l" align="right" style="${cell}color:${INK}">${escapeHtml(value)}</td></tr>`;
    });
    return (rows.length ? table(rows.join("")) : "") + (sums.length ? parts.gap(8) + table(sums.join("")) : "");
  },
  /** A tinted box for the one thing that must not be missed. */
  note: (text: string, title = "") => table(`<tr><td class="n" bgcolor="#F0EDFF" style="padding:18px 20px;background:#F0EDFF;border-radius:14px;font:400 16px/24px ${SANS};color:#1E1743;word-break:break-word">${title ? `<strong>${escapeHtml(title)}</strong><br>` : ""}${escapeLines(text)}</td></tr>`),
  /** Where an order has got to: the first `done` steps are filled in the shop's colour. */
  progress: (steps: readonly string[], done: number, poster: Poster) => {
    const fill = luminance(poster.ground) > 0.3 ? INK : poster.ground;
    const bars = steps.map((_, i) => `<td width="${100 / steps.length}%" style="padding:0 ${i < steps.length - 1 ? 6 : 0}px 0 0"><div class="${i < done ? "pd" : "pt"}" style="height:8px;line-height:8px;font-size:0;border-radius:8px;background:${i < done ? fill : "#DEDAE8"}">&nbsp;</div></td>`);
    const names = steps.map((step, i) => `<td class="${i < done ? "t" : "m"}" valign="top" style="padding:10px 4px 0 0;font:${i === done - 1 ? 700 : 400} 14px/19px ${SANS};color:${i < done ? INK : "#5B5867"}">${escapeHtml(step)}</td>`);
    return table(`<tr>${bars.join("")}</tr><tr>${names.join("")}</tr>`, "table-layout:fixed");
  },
  /** A text link, or just the words when the address is not safe to link. */
  link: (label: string, href: string | undefined) => {
    const url = safeWebUrl(href);
    const words = url ? `<a class="a" href="${escapeHtml(url)}" style="color:#5B3DF5;font-weight:700;text-decoration:underline">${escapeHtml(label)}</a>` : escapeHtml(label);
    return `<p class="m" style="margin:0 0 10px;font:400 16px/25px ${SANS};color:#45434F;word-break:break-word">${words}</p>`;
  },
  /** The plain address, for people whose button does not work. */
  address: (href: string) => `<p class="m" style="margin:0;font:400 14px/21px ${SANS};color:#5B5867">Button not working? Copy this address into your browser:<br><span class="a" style="color:#5B3DF5;word-break:break-all">${escapeHtml(href)}</span></p>`,
  image: (src: string | undefined, alt: string) => {
    const url = safeWebUrl(src);
    return url ? `<img src="${escapeHtml(url)}" width="512" alt="${escapeHtml(alt)}" style="display:block;width:100%;height:auto;border:0;border-radius:16px;background:#F2F0F7">` : "";
  },
};

const DARK = ".page{background:#141218!important}.card{background:#1E1B26!important}.t{color:#fff!important}.m{color:#C9C5D6!important}.a{color:#B3A6FF!important}.l{border-color:#3A3547!important}.n{background:#2E2650!important;color:#fff!important}.f{color:#A8A3B8!important}.pd{background:#fff!important}.pt{background:#3A3547!important}";

/** Supabase fills this in when it sends a sign-up or password email. */
export const SUPABASE_LINK = "{{ .ConfirmationURL }}";

interface EmailContent {
  subject: string;
  /** The line an inbox shows after the subject. */
  preheader: string;
  headline: string;
  sentence: string;
  /** Left out of the email when there is no safe address to send the reader to. */
  action?: { label: string; href: string | undefined };
  /** Made with `parts`, which escape what they are given. */
  body: string;
  /** Footer lines, plain text. */
  footer: string[];
}

function draw(content: EmailContent, poster: Poster, sign: string, picture = ""): string {
  const { action } = content;
  const href = action?.href === SUPABASE_LINK ? SUPABASE_LINK : safeWebUrl(action?.href);
  // Long shop names and owner-written headings step down, so the poster never becomes a wall of type.
  const length = content.headline.length;
  const [size, line, step] = length > 70 ? [30, 35, "h2"] : length > 46 ? [38, 42, "h2"] : [46, 48, "h"];
  const card = table(`<tr><td class="top" bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:22px 22px 0 0">${table(sign)}</td></tr>
<tr><td bgcolor="${poster.ground}" style="background:${poster.ground}">${poster.outlined ? `<div style="height:2px;line-height:2px;font-size:0;background:${INK}">&nbsp;</div>` : ""}${awning(poster)}
${table(`<tr><td class="pad" style="padding:38px 44px ${picture ? 6 : 44}px"><h1 class="${step}" style="margin:0;font:800 ${size}px/${line}px ${SANS};letter-spacing:-.035em;color:${poster.text};word-break:break-word;text-wrap:balance">${escapeHtml(content.headline)}</h1>
<p style="margin:16px 0 ${href ? 26 : 0}px;font:400 18px/27px ${SANS};color:${poster.soft};word-break:break-word">${escapeLines(content.sentence)}</p>${href ? button(action!.label, href, poster) : ""}</td></tr>`)}
${picture}</td></tr>
<tr><td class="card pad" bgcolor="#FFFFFF" style="padding:32px 44px 38px;background:#FFFFFF;border-radius:0 0 22px 22px">${content.body}</td></tr>
<tr><td class="f pad" style="padding:24px 44px 8px;font:400 13px/20px ${SANS};color:#5B5867;word-break:break-word">${content.footer.map(escapeHtml).join("<br>")}</td></tr>`, "max-width:600px;margin:0 auto;text-align:left");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(content.subject)}</title>
<style>body{margin:0;padding:0}img{max-width:100%}@media (prefers-color-scheme:dark){${DARK}}
@media (max-width:520px){.pad{padding-left:22px!important;padding-right:22px!important}.sign{padding-left:22px!important}.h{font-size:36px!important;line-height:38px!important}.h2{font-size:29px!important;line-height:33px!important}.btn{width:100%!important}.out{padding:0!important}.card,.top{border-radius:0!important}}</style></head>
<body class="page" style="margin:0;background:#ECE9F5;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(content.preheader)}</div>
${table(`<tr><td class="out" align="center" style="padding:32px 16px"><!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
${card}
<!--[if mso]></td></tr></table><![endif]--></td></tr>`)}
</body></html>
`;
}

/** An email from Jellyshop itself, to a shop owner or about an account: our logo, a poster colour and the mascot. */
export function jellyshopEmail(content: EmailContent & { poster: keyof typeof POSTERS; picture: keyof typeof PICTURES; shop?: string }): string {
  const base = escapeHtml(picturesBase());
  const shop = content.shop ? `<td class="sign" align="right" style="padding:20px 28px 18px 0;font:700 15px/20px ${SANS};color:${INK};word-break:break-word">${escapeHtml(content.shop)}</td>` : "";
  const sign = `<tr><td class="sign" width="142" style="padding:20px 28px 18px"><img src="${base}/logo.png" width="142" height="36" alt="Jellyshop" style="display:block;border:0"></td>${shop}</tr>`;
  const picture = `<img src="${base}/${content.picture}.png" width="600" alt="${escapeHtml(PICTURES[content.picture])}" style="display:block;width:100%;height:auto;border:0">`;
  return draw(content, POSTERS[content.poster], sign, picture);
}

export interface ShopBrand { name: string; logoUrl?: string | null; colour?: string | null }

/** An email to a shopper: the shop's logo or name and colour first, no mascot; Jellyshop only in the footer. */
export function shopEmail(content: EmailContent & { shop: ShopBrand }): string {
  const { name, logoUrl, colour } = content.shop;
  const logo = safeWebUrl(logoUrl);
  const brand = logo ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(name)}" width="150" style="display:inline-block;width:auto;max-width:180px;max-height:64px;height:auto;border:0">` : escapeHtml(name);
  const sign = `<tr><td class="sign" align="center" style="padding:22px 28px 20px;font:700 24px/30px ${SANS};letter-spacing:-.02em;color:${INK};word-break:break-word">${brand}</td></tr>`;
  return draw({ ...content, footer: [...content.footer, "Shop made with Jellyshop"] }, shopPoster(colour), sign);
}
