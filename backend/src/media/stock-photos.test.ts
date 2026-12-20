import { describe, expect, it, vi } from "vitest";
import { StockPhotoService } from "./stock-photos.js";

const photo = { id: 77, width: 4000, height: 3000, url: "https://www.pexels.com/photo/77/", photographer: "Sam", photographer_url: "https://www.pexels.com/@sam", alt: "A bed",
  src: { large2x: "https://images.pexels.com/photos/77/a.jpeg", medium: "https://images.pexels.com/photos/77/m.jpeg", large: "x" } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("free photos", () => {
  it("is off without a key and never calls out", async () => {
    const fetcher = vi.fn();
    const service = new StockPhotoService(undefined, fetcher);
    expect(service.available).toBe(false);
    await expect(service.search("bed", 1)).rejects.toMatchObject({ code: "STOCK_PHOTOS_OFF" });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("searches with the key and returns plain photo cards", async () => {
    const fetcher = vi.fn().mockResolvedValue(json({ photos: [photo], next_page: "x" }));
    const result = await new StockPhotoService("k".repeat(12), fetcher).search("cosy bed", 2);
    expect(fetcher.mock.calls[0][0]).toContain("/search?query=cosy%20bed&per_page=24&page=2");
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("k".repeat(12));
    expect(result).toEqual({ hasMore: true, photos: [{ id: "77", alt: "A bed", width: 4000, height: 3000, thumbnailUrl: photo.src.medium, photographer: "Sam", photographerUrl: photo.photographer_url, pageUrl: photo.url }] });
  });
  it("downloads only from Pexels' image host, by photo number", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json(photo)).mockResolvedValueOnce(new Response(Buffer.from("img")));
    const got = await new StockPhotoService("k".repeat(12), fetcher).download("77");
    expect(got.fileName).toBe("pexels-77.jpg");
    expect(fetcher.mock.calls[1][0]).toBe(photo.src.large2x);
    const bad = vi.fn().mockResolvedValueOnce(json({ ...photo, src: { ...photo.src, large2x: "https://evil.example/a.jpg" } }));
    await expect(new StockPhotoService("k".repeat(12), bad).download("77")).rejects.toMatchObject({ code: "STOCK_PHOTOS_DOWN" });
    await expect(new StockPhotoService("k".repeat(12), fetcher).download("../x")).rejects.toMatchObject({ code: "STOCK_PHOTO_INVALID" });
  });
  it("says so when Pexels is busy", async () => {
    await expect(new StockPhotoService("k".repeat(12), vi.fn().mockResolvedValue(json({}, 429))).search("a", 1)).rejects.toMatchObject({ code: "STOCK_PHOTOS_BUSY" });
  });
});
