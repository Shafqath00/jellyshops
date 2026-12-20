import { ApiError } from "../http/errors.js";

/**
 * Free photos for the designer's image fields, from Pexels (free to use, no credit required; the photographer is
 * still shown). The key stays on the server. A shopper-facing address is never taken from the browser: an import
 * asks Pexels for the photo by its number and downloads it from Pexels' own image host only.
 */
export interface StockPhoto {
  id: string;
  alt: string;
  width: number;
  height: number;
  thumbnailUrl: string;
  photographer: string;
  photographerUrl: string;
  pageUrl: string;
}

interface PexelsPhoto {
  id: number; width: number; height: number; url: string; photographer: string; photographer_url: string; alt?: string;
  src: { large2x: string; medium: string; large: string };
}

const API = "https://api.pexels.com/v1";
const IMAGE_HOST = "images.pexels.com";
const MAX_BYTES = 12 * 1024 * 1024;

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export class StockPhotoService {
  constructor(private readonly apiKey: string | undefined, private readonly fetcher: Fetcher = fetch) {}

  get available() { return Boolean(this.apiKey); }

  private async pexels<T>(path: string): Promise<T> {
    if (!this.apiKey) throw new ApiError(503, "STOCK_PHOTOS_OFF", "Free photos are not switched on for this server yet.");
    const response = await this.fetcher(`${API}${path}`, { headers: { Authorization: this.apiKey }, signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!response) throw new ApiError(502, "STOCK_PHOTOS_DOWN", "Free photos could not be reached. Try again in a moment.");
    if (response.status === 429) throw new ApiError(429, "STOCK_PHOTOS_BUSY", "Lots of people are searching photos right now. Try again in a minute.");
    if (!response.ok) throw new ApiError(502, "STOCK_PHOTOS_DOWN", "Free photos could not be reached. Try again in a moment.");
    return await response.json() as T;
  }

  private shape(photo: PexelsPhoto): StockPhoto {
    return { id: String(photo.id), alt: photo.alt ?? "", width: photo.width, height: photo.height, thumbnailUrl: photo.src.medium, photographer: photo.photographer, photographerUrl: photo.photographer_url, pageUrl: photo.url };
  }

  async search(query: string, page: number): Promise<{ photos: StockPhoto[]; hasMore: boolean }> {
    const q = query.trim().slice(0, 80);
    const number = Math.min(Math.max(Math.trunc(page) || 1, 1), 20);
    const data = q
      ? await this.pexels<{ photos: PexelsPhoto[]; next_page?: string }>(`/search?query=${encodeURIComponent(q)}&per_page=24&page=${number}`)
      : await this.pexels<{ photos: PexelsPhoto[]; next_page?: string }>(`/curated?per_page=24&page=${number}`);
    return { photos: data.photos.map((photo) => this.shape(photo)), hasMore: Boolean(data.next_page) };
  }

  /** The photo's file and a file name, fetched from Pexels' image host only. */
  async download(id: string): Promise<{ buffer: Buffer; fileName: string; credit: StockPhoto }> {
    if (!/^\d{1,12}$/.test(id)) throw new ApiError(400, "STOCK_PHOTO_INVALID", "That photo could not be found.");
    const photo = await this.pexels<PexelsPhoto>(`/photos/${id}`);
    const url = new URL(photo.src.large2x);
    if (url.protocol !== "https:" || url.hostname !== IMAGE_HOST) throw new ApiError(502, "STOCK_PHOTOS_DOWN", "Free photos could not be reached. Try again in a moment.");
    const response = await this.fetcher(url.toString(), { signal: AbortSignal.timeout(15000), redirect: "error" }).catch(() => null);
    if (!response?.ok) throw new ApiError(502, "STOCK_PHOTOS_DOWN", "That photo could not be downloaded. Try another.");
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_BYTES) throw new ApiError(413, "STOCK_PHOTO_TOO_BIG", "That photo is too large. Try another.");
    return { buffer, fileName: `pexels-${id}.jpg`, credit: this.shape(photo) };
  }
}
