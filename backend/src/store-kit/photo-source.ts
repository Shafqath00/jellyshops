import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Where the store kit installer gets a template's sample photos (`<name>.webp` from the theme's assets).
 *
 * Locally the theme folders are next to the backend, so photos are read from disk. A deployed backend has no
 * theme folders: it downloads the copies the storefront serves at `<site>/themes/<themeId>/<name>.webp`
 * (written there by scripts/generate-theme-assets.mjs). The site address is configuration, never something a
 * merchant typed, so this is not a general web fetch.
 */
export interface PhotoSource {
  /** The photo's bytes, or null when it cannot be found. */
  read(themeId: string, name: string): Promise<Buffer | null>;
}

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_BYTES = 8 * 1024 * 1024;

export function folderPhotoSource(themesFolder: string): PhotoSource {
  return {
    async read(themeId, name) {
      if (!NAME.test(themeId) || !NAME.test(name)) return null;
      return readFile(path.join(themesFolder, themeId, "assets", `${name}.webp`)).catch(() => null);
    },
  };
}

export function sitePhotoSource(siteUrl: string, fetcher: typeof fetch = fetch, timeoutMs = 10_000): PhotoSource {
  const base = siteUrl.replace(/\/+$/, "");
  return {
    async read(themeId, name) {
      if (!NAME.test(themeId) || !NAME.test(name)) return null;
      try {
        const response = await fetcher(`${base}/themes/${themeId}/${name}.webp`, { redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
        if (!response.ok || !(response.headers.get("content-type") ?? "").startsWith("image/")) return null;
        const bytes = Buffer.from(await response.arrayBuffer());
        return bytes.length > 0 && bytes.length <= MAX_BYTES ? bytes : null;
      } catch {
        return null;
      }
    },
  };
}

/** Tries each source in turn. */
export function firstPhotoSource(...sources: PhotoSource[]): PhotoSource {
  return {
    async read(themeId, name) {
      for (const source of sources) {
        const bytes = await source.read(themeId, name);
        if (bytes) return bytes;
      }
      return null;
    },
  };
}

/**
 * The installer's photo source for this server: the theme folders next to the backend when they are there (local
 * development), else the storefront site (`STORE_KIT_PHOTO_BASE`, default `STOREFRONT_PUBLIC_URL`).
 */
export function storeKitPhotoSource(environment: NodeJS.ProcessEnv = process.env): PhotoSource {
  const sources: PhotoSource[] = [folderPhotoSource(fileURLToPath(new URL("../../../jellyshops/packages/storefront-themes/src/themes/", import.meta.url)))];
  const site = environment.STORE_KIT_PHOTO_BASE || environment.STOREFRONT_PUBLIC_URL;
  if (site) sources.push(sitePhotoSource(site));
  return firstPhotoSource(...sources);
}
