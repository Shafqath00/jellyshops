import "dotenv/config";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getStarterPack, isPlaceholderImageUrl, isStarterPackId } from "@jelly/storefront-themes";
import { demoPackPhotos, getDemoPack, listDemoPackThemeIds } from "@jelly/storefront-themes/demo-content";
import { createClient } from "@supabase/supabase-js";
import { parse } from "dotenv";
import request from "supertest";

/**
 * Makes a demo store from a design's sample shop, through the store kit installer (src/store-kit/), the same one the
 * admin uses: installs the design, uploads the photos, creates the collections and products, publishes the information
 * pages, adds the reviews, puts the design's own photos back where a new store starts with drawings, and opens the
 * store (Go live, keeping the samples on sale). Resthaven is the default; any
 * design with a sample shop works, a look of a theme included ("jelly-origin:home"). Safe to run again: whatever
 * exists (by handle) is left alone.
 *
 *   npx tsx scripts/install-resthaven-demo.ts --dry-run [--design jelly-origin:home]
 *   npx tsx scripts/install-resthaven-demo.ts <approved-supabase-project-ref> [--design jelly-resthaven] [--slug resthaven-demo] [--name "Resthaven demo"]
 *
 * It signs in as the local test merchant in jellyshops/.env (JELLY_E2E_EMAIL / JELLY_E2E_PASSWORD, git-ignored) and
 * never creates users. The approved project ref must match both the auth and the database the backend is configured
 * for, so a script run against the wrong project stops before writing anything.
 */
const localEnvironmentFile = fileURLToPath(new URL("../../jellyshops/.env", import.meta.url));

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string, fallback: string) => { const index = args.indexOf(`--${name}`); return index >= 0 ? args[index + 1] : fallback; };
const approvedProjectRef = args.find((arg) => !arg.startsWith("--") && args[args.indexOf(arg) - 1]?.startsWith("--") !== true);
const design = option("design", "jelly-resthaven");
const slug = option("slug", design === "jelly-resthaven" ? "resthaven-demo" : `${design.replace(/^jelly-/, "").replace(":", "-")}-demo`);
const storeName = option("name", design === "jelly-resthaven" ? "Resthaven demo" : slug);

const pack = getDemoPack(design);
if (!pack) throw new Error(`No sample shop for "${design}". Choose one of: ${listDemoPackThemeIds().join(", ")}`);
const themeFolder = fileURLToPath(new URL(`../../jellyshops/packages/storefront-themes/src/themes/${design.split(":")[0]}/`, import.meta.url));
const photoFile = (name: string) => path.join(themeFolder, "assets", `${name}.webp`);
const images = demoPackPhotos(pack);

// The pack must be complete before anything is written.
const missing = images.filter((name) => !existsSync(photoFile(name)));
if (missing.length) throw new Error(`Photos missing from the theme's assets folder: ${missing.join(", ")}`);
const photoCount = pack.products.reduce((sum, product) => sum + product.images.length, 0);
console.log(`Pack: ${pack.products.length} products, ${pack.products.reduce((sum, product) => sum + product.variants.length, 0)} variants, ${pack.collections.length} collections, ${images.length} photos, ${pack.reviews.length} reviews, ${pack.pages.length} pages.`);
if (flag("dry-run")) {
  console.log(`Dry run: nothing written. Would fill the store "${storeName}" (/${slug}) with ${photoCount} product photo placements.`);
  process.exit(0);
}

const { createApp } = await import("../src/app.js");

const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const databaseUrl = process.env.SUPABASE_DATABASE_URL;
if (!approvedProjectRef || !supabaseUrl || !anonKey || !databaseUrl) {
  throw new Error("Usage: install-resthaven-demo.ts <approved Supabase project ref> (and the backend's Supabase configuration).");
}
const authTarget = new URL(supabaseUrl);
const databaseTarget = new URL(databaseUrl);
const approvedAuth = authTarget.hostname === `${approvedProjectRef}.supabase.co`;
const approvedDatabase = databaseTarget.hostname === `db.${approvedProjectRef}.supabase.co`
  || databaseTarget.hostname.endsWith(".pooler.supabase.com") && databaseTarget.username.endsWith(`.${approvedProjectRef}`);
if (!approvedAuth || !approvedDatabase) throw new Error("The approved project ref does not match both configured Supabase targets.");

const localValues = parse(await readFile(localEnvironmentFile).catch(() => Buffer.from("")));
const email = localValues.JELLY_E2E_EMAIL;
const password = localValues.JELLY_E2E_PASSWORD;
if (!email || !password) throw new Error("jellyshops/.env needs the test merchant (JELLY_E2E_EMAIL and JELLY_E2E_PASSWORD).");

const client = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const signedIn = await client.auth.signInWithPassword({ email, password });
if (signedIn.error || !signedIn.data.session) throw signedIn.error ?? new Error("The test merchant could not sign in.");
const auth = { Authorization: `Bearer ${signedIn.data.session.access_token}` };
const app = createApp();

function check(response: { status: number; body: unknown }, expected: number[], what: string): void {
  if (!expected.includes(response.status)) throw new Error(`${what} failed: HTTP ${response.status} ${JSON.stringify(response.body).slice(0, 300)}`);
}
const doc = (paragraphs: string[]) => ({ type: "doc", content: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) });

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
/** Every section's and block's settings in a starter, by id. */
function collectSettings(value: unknown, found: Map<string, Record<string, unknown>>): void {
  if (Array.isArray(value)) { for (const entry of value) collectSettings(entry, found); return; }
  if (!isRecord(value)) return;
  if (typeof value.id === "string" && isRecord(value.settings)) found.set(value.id, value.settings);
  for (const entry of Object.values(value)) collectSettings(entry, found);
}

try {
  // 1. The store.
  const me = await request(app).get("/api/me").set(auth);
  check(me, [200], "Reading the merchant");
  let store = (me.body.stores as Array<{ id: string; slug: string }>).find((candidate) => candidate.slug === slug);
  if (!store) {
    const created = await request(app).post("/api/stores").set(auth).send({ name: storeName, slug, currency: pack.currency, country: "GB" });
    check(created, [201], "Creating the store");
    store = created.body.store as { id: string; slug: string };
    console.log(`Created the store "${storeName}" (/${slug}).`);
  } else console.log(`Using the existing store /${slug}.`);
  const storeId = store.id;

  // 2. The design (a draft that is already installed is kept).
  const installed = await request(app).post(`/api/stores/${storeId}/storefront/starters/${encodeURIComponent(design)}/install`).set(auth);
  check(installed, [201, 409], "Installing the design");
  console.log(installed.status === 201 && installed.body.installed ? `Installed ${design}.` : "A design was already installed.");

  // 3-7. Photos, collections, products, information pages and reviews: the store kit installer (the same one the
  //      admin uses), which marks everything as sample content and carries on where a run stopped.
  let result: { done: boolean; added: Record<string, number>; problems: string[] } = { done: false, added: {}, problems: [] };
  for (let attempt = 0; attempt < 20 && !result.done; attempt += 1) {
    const response = await request(app).post(`/api/stores/${storeId}/store-kit/install`).set(auth).send({ themeId: design });
    check(response, [200], "Adding the sample content");
    result = response.body;
    console.log(`Sample content: ${JSON.stringify(result.added)}${result.done ? "" : " (carrying on)"}`);
  }
  if (!result.done) throw new Error("The sample content did not finish installing.");
  for (const problem of result.problems) console.log(`  Left out: ${problem}`);

  // The demo store shows its information pages, so they are published (a merchant's samples stay drafts).
  const pageList = await request(app).get(`/api/stores/${storeId}/content/pages`).set(auth);
  check(pageList, [200], "Listing pages");
  const pages = new Map((pageList.body as Array<{ id: string; handle: string; status: string }>).map((page) => [page.handle, page]));
  const delivery = pack.pages.find((page) => page.handle === "delivery");
  // The design's footer also links to the starter's own pages, which hold only prompts until somebody writes them.
  const starterPages = [
    { handle: "shipping", title: "Delivery", body: delivery?.body ?? ["This is a demo shop, so nothing is sent out."] },
    { handle: "faq", title: "Questions", body: ["Is this a real shop?", "No. It is a demo shop that shows what this design looks like with products in it.", "Can I order something?", "No. The products, prices and reviews are examples."] },
    { handle: "terms", title: "Terms", body: ["This is a demo shop. Its products, prices and reviews are examples, and nothing here is for sale."] },
  ].filter((page) => !pack.pages.some((own) => own.handle === page.handle));
  let written = 0;
  for (const page of [...pack.pages, ...starterPages]) {
    const current = pages.get(page.handle);
    if (!current || current.status === "PUBLISHED") continue;
    check(await request(app).patch(`/api/stores/${storeId}/content/pages/${current.id}`).set(auth).send({ title: page.title, content: doc(page.body), noindex: false }), [200], `Writing the ${page.title} page`);
    check(await request(app).post(`/api/stores/${storeId}/content/pages/${current.id}/publish`).set(auth), [200], `Publishing the ${page.title} page`);
    written += 1;
  }
  console.log(`Pages: ${written} written and published.`);

  // A new store starts with drawings instead of the design's photos and with pins that follow the product list. A demo
  // shows the design as its preview does, so both are filled in (only where nobody has chosen something else).
  if (isStarterPackId(design)) {
    const productIds = new Map<string, string>();
    const found = await request(app).get(`/api/stores/${storeId}/catalog/products?limit=100`).set(auth);
    check(found, [200], "Finding the sample products");
    for (const item of found.body.nodes as Array<{ id: string; handle: string }>) productIds.set(item.handle, item.id);
    const originals = new Map<string, Record<string, unknown>>();
    collectSettings(getStarterPack(design), originals);
    let photos = 0;
    let pins = 0;
    const dress = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(dress);
      if (!isRecord(value)) return value;
      const next = Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, dress(entry)]));
      if (typeof next.id !== "string" || !isRecord(next.settings)) return next;
      // An installed section keeps the starter's id behind the installation's own prefix.
      const original = originals.get(next.id.slice(next.id.lastIndexOf(":") + 1));
      const settings = { ...next.settings };
      if (isRecord(settings.image) && isPlaceholderImageUrl(settings.image.url) && isRecord(original?.image)) { settings.image = original.image; photos += 1; }
      if (next.type === "shop-the-look" && Array.isArray(next.blocks)) {
        next.blocks = next.blocks.map((block: { type: string; settings: Record<string, unknown> }, index) => {
          const productId = productIds.get(pack.products[index]?.handle ?? "");
          if (block.type !== "hotspot" || block.settings.productId || !productId) return block;
          pins += 1;
          return { ...block, settings: { ...block.settings, productId } };
        });
      }
      return { ...next, settings };
    };
    for (const [path, field] of [["templates", "layout"], ["global-sections", "section"]] as const) {
      const list = await request(app).get(`/api/stores/${storeId}/storefront/${path}`).set(auth);
      check(list, [200], "Reading the design");
      for (const row of list.body as Array<{ id: string; name: string; revision: number } & Record<string, unknown>>) {
        const before = photos + pins;
        const value = dress(row[field]);
        if (photos + pins === before) continue;
        check(await request(app).patch(`/api/stores/${storeId}/storefront/${path}/${encodeURIComponent(row.id)}`).set(auth).send({ expectedRevision: row.revision, [field]: value }), [200], `Filling in ${row.name}`);
      }
    }
    console.log(`Design: ${photos} photos and ${pins} product pins filled in.`);
  }

  // 8. Check the draft, then open the store: Go live publishes it and ends the "Opening soon" page; the samples stay on sale.
  const workspace = await request(app).get(`/api/stores/${storeId}/storefront/workspace`).set(auth);
  check(workspace, [200], "Reading the storefront workspace");
  const validation = await request(app).post(`/api/stores/${storeId}/storefront/validate`).set(auth).send({ expectedGeneration: workspace.body.generation });
  if (validation.status !== 200 || !validation.body.ok) throw new Error(`The storefront did not validate: ${JSON.stringify((validation.body.diagnostics ?? []).map((item: { code: string }) => item.code))}`);
  const live = await request(app).post(`/api/stores/${storeId}/launch`).set(auth).send({ samples: "keep" });
  check(live, [200], "Opening the store");
  console.log(`Live. Store: /${slug}${live.body.pagesToWrite?.length ? ` (pages still to write: ${live.body.pagesToWrite.join(", ")})` : ""}`);

  // 9. Read back what shoppers will see.
  const publicList = await request(app).get(`/api/public/stores/${storeId}/catalog/browse?limit=48`);
  console.log(`Shoppers see ${publicList.body.total ?? "?"} products.`);
} finally {
  await client.auth.signOut();
}
