import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { demoPackPhotos, demoPackProblems, getDemoPack, listDemoPackThemeIds, type DemoPack } from "./demo-content.js";

const themes = join(dirname(fileURLToPath(import.meta.url)), "themes");
const folderOf = (packId: string) => packId.split(":")[0]; // theme folders are named after their id; a preset uses its theme's photos

describe("sample content packs", () => {
  it("lists the themes that ship one", () => {
    expect(listDemoPackThemeIds()).toContain("jelly-resthaven");
    expect(getDemoPack("no-such-theme")).toBeNull();
  });

  it.each(listDemoPackThemeIds())("%s can be installed as it is, with every photo present", (themeId) => {
    const pack = getDemoPack(themeId)!;
    const photo = (name: string) => existsSync(join(themes, folderOf(themeId), "assets", `${name}.webp`));
    expect(demoPackProblems(pack, photo)).toEqual([]);
    expect(demoPackPhotos(pack).length).toBeGreaterThan(0);
  });

  it("gives a fresh copy each time", () => {
    const first = getDemoPack("jelly-resthaven")!;
    first.products.length = 0;
    expect(getDemoPack("jelly-resthaven")!.products.length).toBeGreaterThan(0);
  });

  it("explains what is wrong with a broken pack", () => {
    const pack: DemoPack = {
      currency: "pounds",
      collections: [{ handle: "Beds", title: "", image: "bed", description: "" }],
      products: [
        { handle: "bed", title: "Bed", type: "Bed", vendor: "", collections: ["sofas"], description: "", images: [], variants: [{ sku: "A", options: {}, priceMinor: 0, stock: 1 }], tags: [], specifications: {}, compareAtPriceMinor: 0 },
        { handle: "bed", title: "Bed two", type: "Bed", vendor: "", collections: [], description: "", images: ["bed"], options: [{ name: "Size", values: ["Single", "Double"] }], variants: [{ sku: "A", options: { Size: "Single" }, priceMinor: 100, stock: 1 }], tags: [], specifications: {} },
      ],
      reviews: [{ product: "sofa", rating: 6, title: "", body: "", author: "" }],
      pages: [{ handle: "about", title: "About", body: [] }],
    };
    const problems = demoPackProblems(pack, () => false);
    expect(problems).toEqual(expect.arrayContaining([
      'Currency "pounds" is not a three-letter code.',
      'Collection handle "Beds" is not lowercase words joined by hyphens.',
      'Product "bed" is listed twice.',
      'Product "bed" has no photo.',
      'Product "bed" is in "sofas", which is not one of the pack\'s collections.',
      'Stock code "A" is used twice.',
      'Product "bed": the "Size" choices do not match its variants.',
      'A review is for "sofa", which is not in the pack.',
      'Page "about" has no text.',
      'Photo "bed.webp" is missing from the theme\'s assets.',
    ]));
  });
});
