import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { themePreviewEntries } from "../src/features/theme-preview/configs";
import { BASELINE_GROUPS } from "../src/features/theme-preview/section-baseline";

/**
 * Style snapshot: records the computed style of every element on every theme preview page at three widths, then
 * compares a later run with it. Used to prove a CSS clean-up changes nothing a shopper can see.
 *
 *   JELLY_STYLE_SNAPSHOT=record npx playwright test e2e/style-snapshot.spec.ts   (before the change)
 *   npx playwright test e2e/style-snapshot.spec.ts                                (after: fails on any difference)
 *
 * Snapshots are kept in .style-snapshots/<JELLY_STYLE_SNAPSHOT_NAME or "baseline"> (git-ignored), outside
 * test-results, which Playwright empties. The report of differences goes to test-results/style-snapshot-report.md.
 * JELLY_STYLE_SNAPSHOT_THEMES=jelly-halo,platform-baseline limits the run to some previews.
 * JELLY_STYLE_SNAPSHOT_DEBUG=1 prints each capture. Needs about 4 GB of free memory.
 */

const PROPERTIES = [
  "display", "position", "top", "right", "bottom", "left", "z-index", "float", "box-sizing",
  "width", "height", "min-width", "max-width", "min-height", "max-height",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
  "border-top-style", "border-top-color", "border-bottom-style", "border-bottom-color", "border-left-color", "border-right-color",
  "border-top-left-radius", "border-top-right-radius", "border-bottom-left-radius", "border-bottom-right-radius",
  "outline-style", "outline-color", "outline-width",
  "color", "background-color", "background-image", "background-size", "background-position",
  "opacity", "visibility", "box-shadow", "filter", "transform", "clip-path", "overflow-x", "overflow-y", "object-fit", "object-position", "aspect-ratio",
  "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "text-transform", "text-align",
  "text-decoration-line", "text-decoration-color", "text-underline-offset", "white-space", "overflow-wrap", "word-break", "text-overflow",
  "flex-direction", "flex-wrap", "flex-grow", "flex-shrink", "flex-basis", "justify-content", "align-items", "align-self", "align-content",
  "order", "row-gap", "column-gap", "grid-template-columns", "grid-template-rows", "grid-column-start", "grid-column-end", "grid-row-start", "grid-row-end",
  "list-style-type", "cursor", "pointer-events", "content", "fill", "stroke", "stroke-width",
];

type Capture = Record<string, string[]>;

const here = dirname(fileURLToPath(import.meta.url));
const recording = process.env.JELLY_STYLE_SNAPSHOT === "record";
const snapshotDirectory = join(here, "..", ".style-snapshots", process.env.JELLY_STYLE_SNAPSHOT_NAME ?? "baseline");
const only = process.env.JELLY_STYLE_SNAPSHOT_THEMES?.split(",").map((item) => item.trim()).filter(Boolean);
// A limited run writes its own report, so several can run side by side.
const reportPath = join(here, "..", "test-results", `style-snapshot-report${only ? `-${only.join("-")}` : ""}.md`);

const themePages = ["Style guide", "Home", "Collection", "Product", "Cart", "Search", "Page", "404"] as const;
const devices = [["Desktop", "desktop"], ["Tablet", "tablet"], ["Mobile", "mobile"]] as const;

type Target = { path: string; url: string; frame: string; ready: (page: Page) => Promise<void>; tabs: readonly string[] };
const targets: Target[] = [
  ...themePreviewEntries().map(({ path, config }): Target => ({
    path,
    url: `/theme-preview/${path}`,
    frame: `${config.name} style guide`,
    ready: async (page) => { await expect(page.frameLocator("iframe").getByRole("heading", { name: config.name, level: 1 })).toBeVisible(); },
    tabs: themePages,
  })),
  {
    path: "platform-baseline",
    url: "/theme-preview/platform-baseline",
    frame: "Section baseline",
    ready: async (page: Page) => { await expect(page.frameLocator("iframe[title='Section baseline']").locator("[data-baseline-section]").first()).toBeVisible(); },
    tabs: BASELINE_GROUPS.map(([, label]) => label),
  },
].filter((target) => !only || only.includes(target.path));

/** Runs inside the preview frame: a style row per element, keyed by its position in the page. Self-contained. */
async function captureStyles(root: Element, properties: string[]): Promise<Record<string, string[]>> {
  const document = root.ownerDocument;
  const view = document.defaultView!;
  // Photos change the height of what holds them, so wait until the ones the page loads have arrived.
  const images = [...document.images].filter((image) => image.loading !== "lazy" || image.getBoundingClientRect().top < view.innerHeight * 2);
  await Promise.race([
    Promise.all(images.map((image) => (image.complete ? Promise.resolve() : new Promise((resolve) => { image.addEventListener("load", resolve, { once: true }); image.addEventListener("error", resolve, { once: true }); })))),
    // The parent page's timer: with page.clock's fixed time, timers inside the preview frame never fire, and a
    // frame timer here would make one unfinished photo hold the capture forever.
    new Promise((resolve) => (view.parent ?? view).setTimeout(resolve, 6000)),
  ]);
  await Promise.race([document.fonts.ready, new Promise((resolve) => (view.parent ?? view).setTimeout(resolve, 6000))]);
  // page.clock freezes the preview frame (its timers and animation timeline never move), so a transition started by
  // the width change would stay at its start value: finish it, so the capture shows where it ends. Endless
  // animations are left alone.
  for (const animation of document.getAnimations()) {
    if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
  }
  const result: Record<string, string[]> = {};
  const walk = (element: Element, key: string) => {
    const style = view.getComputedStyle(element);
    result[key] = properties.map((property) => style.getPropertyValue(property));
    for (const pseudo of ["::before", "::after"]) {
      const pseudoStyle = view.getComputedStyle(element, pseudo);
      const content = pseudoStyle.getPropertyValue("content");
      if (content && content !== "none" && content !== "normal") result[`${key}${pseudo}`] = properties.map((property) => pseudoStyle.getPropertyValue(property));
    }
    const counts = new Map<string, number>();
    for (const child of element.children) {
      if (child.tagName === "SCRIPT" || child.tagName === "STYLE" || child.tagName === "LINK") continue;
      const tag = child.tagName.toLowerCase();
      const index = counts.get(tag) ?? 0;
      counts.set(tag, index + 1);
      walk(child, `${key}>${tag}${index ? `:${index}` : ""}`);
    }
  };
  walk(document.body, "body");
  return result;
}

async function show(page: Page, frameTitle: string, tab: string, device: string): Promise<FrameLocator> {
  await page.getByRole("group", { name: "Page" }).getByRole("button", { name: tab, exact: true }).click({ timeout: 30_000 });
  await page.getByRole("group", { name: "Preview width" }).getByRole("button", { name: new RegExp(`^${device}`) }).click({ timeout: 30_000 });
  const frame = page.frameLocator(`iframe[title='${frameTitle}']`);
  await expect(frame.locator("body *").first()).toBeAttached();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
  return frame;
}

/** One capture takes seconds; a stalled one fails at once with the page it was on instead of using up the test time. */
function withLimit<T>(work: Promise<T>, name: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new Error(`Capture of ${name} took over 90 s`)), 90_000); });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

function fileFor(target: string, tab: string, device: string) {
  return join(snapshotDirectory, `${target}--${tab.replace(/[^a-z0-9]+/gi, "-")}--${device}.json.gz`);
}

type Difference = { key: string; property: string; before: string; after: string };
/** Counts every difference but keeps only a few examples, so a page that changes everywhere stays small. */
function compare(before: Capture, after: Capture) {
  const examples: Difference[] = [];
  const byProperty = new Map<string, number>();
  let count = 0;
  const missing = Object.keys(before).filter((key) => !(key in after));
  const added = Object.keys(after).filter((key) => !(key in before));
  for (const [key, values] of Object.entries(before)) {
    const now = after[key];
    if (!now) continue;
    values.forEach((value, index) => {
      if (now[index] === value) return;
      count++;
      byProperty.set(PROPERTIES[index], (byProperty.get(PROPERTIES[index]) ?? 0) + 1);
      if (examples.length < 40) examples.push({ key, property: PROPERTIES[index], before: value, after: now[index] });
    });
  }
  return { count, examples, byProperty, missing, added };
}

test.describe.configure({ mode: "serial" });
// A local tool: without a recorded snapshot (CI, a fresh checkout) there is nothing to compare with.
test.skip(!recording && !existsSync(snapshotDirectory), "No style snapshot recorded; run with JELLY_STYLE_SNAPSHOT=record first.");
const report: string[] = [];
let totalElements = 0;
let changedCaptures = 0;

for (const target of targets) {
  test(`style snapshot: ${target.path}`, async ({ page }) => {
    test.setTimeout(600_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    // A fixed clock, so countdowns and delivery dates draw the same digits on every run.
    await page.clock.setFixedTime(new Date("2026-12-01T10:00:00Z"));
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto(target.url);
    await target.ready(page);
    mkdirSync(snapshotDirectory, { recursive: true });
    for (const tab of target.tabs) {
      for (const [button, device] of devices) {
        const started = Date.now();
        const frame = await show(page, target.frame, tab, button);
        // Capture until two captures in a row agree, so late layout (photos, fonts, measured rows) has settled.
        let capture = await withLimit(frame.locator("html").evaluate(captureStyles, PROPERTIES), `${target.path} / ${tab} / ${device}`) as Capture;
        for (let attempt = 0; attempt < 4; attempt++) {
          await page.waitForTimeout(400);
          const again = await withLimit(frame.locator("html").evaluate(captureStyles, PROPERTIES), `${target.path} / ${tab} / ${device}`) as Capture;
          const same = JSON.stringify(again) === JSON.stringify(capture);
          if (process.env.JELLY_STYLE_SNAPSHOT_DEBUG) console.log(`  ${target.path} / ${tab} / ${device}: attempt ${attempt + 1} ${same ? "same" : "changed"} after ${Date.now() - started} ms`);
          capture = again;
          if (same) break;
        }
        const file = fileFor(target.path, tab, device);
        const name = `${target.path} / ${tab} / ${device}`;
        totalElements += Object.keys(capture).length;
        if (recording) { writeFileSync(file, gzipSync(JSON.stringify(capture))); continue; }
        if (!existsSync(file)) { report.push(`- **${name}**: no recorded snapshot`); changedCaptures++; continue; }
        const before = JSON.parse(gunzipSync(readFileSync(file)).toString("utf8")) as Capture;
        const { count, examples, byProperty, missing, added } = compare(before, capture);
        if (!count && !missing.length && !added.length) continue;
        changedCaptures++;
        const top = [...byProperty].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([property, times]) => `${property} ${times}`).join(", ");
        report.push(`### ${name}`, `${count} style differences, ${missing.length} elements gone, ${added.length} new. Most changed: ${top}`, "");
        for (const item of examples) report.push(`- \`${item.key}\` **${item.property}**: \`${item.before}\` → \`${item.after}\``);
        for (const key of missing.slice(0, 5)) report.push(`- gone: \`${key}\``);
        for (const key of added.slice(0, 5)) report.push(`- new: \`${key}\``);
        report.push("");
      }
    }
  });
}

test("style snapshot: report", () => {
  mkdirSync(dirname(reportPath), { recursive: true });
  const heading = recording
    ? `# Style snapshot recorded\n\n${totalElements} element styles saved in ${snapshotDirectory}.\n`
    : `# Style snapshot comparison\n\n${totalElements} element styles compared, ${changedCaptures} pages differ.\n\n${report.join("\n")}`;
  writeFileSync(reportPath, heading);
  if (!recording) expect(changedCaptures, `Styles changed; see ${reportPath}`).toBe(0);
});
