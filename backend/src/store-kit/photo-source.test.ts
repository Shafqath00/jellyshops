import { describe, expect, it, vi } from "vitest";
import { firstPhotoSource, folderPhotoSource, sitePhotoSource, storeKitPhotoSource } from "./photo-source.js";

describe("store kit photo sources", () => {
  it("reads a theme's photo from the theme folders in this repository", async () => {
    const bytes = await storeKitPhotoSource({}).read("jelly-resthaven", "hero");
    expect(bytes?.length).toBeGreaterThan(1000);
  });

  it("refuses names that could leave the theme's assets folder", async () => {
    const source = folderPhotoSource(".");
    expect(await source.read("..", "hero")).toBeNull();
    expect(await source.read("jelly-resthaven", "../theme")).toBeNull();
  });

  it("downloads from the site's theme folder and accepts images only", async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => String(url).endsWith("/hero.webp")
      ? new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/webp" } })
      : new Response("<html>", { headers: { "content-type": "text/html" } }));
    const source = sitePhotoSource("https://jellyshop.io/", fetcher as typeof fetch);
    expect(await source.read("jelly-resthaven", "hero")).toEqual(Buffer.from([1, 2, 3]));
    expect(fetcher).toHaveBeenCalledWith("https://jellyshop.io/themes/jelly-resthaven/hero.webp", expect.objectContaining({ redirect: "error" }));
    expect(await source.read("jelly-resthaven", "other")).toBeNull();
  });

  it("tries each source in turn", async () => {
    const source = firstPhotoSource({ read: async () => null }, { read: async () => Buffer.from("second") });
    expect((await source.read("a", "b"))?.toString()).toBe("second");
  });
});
