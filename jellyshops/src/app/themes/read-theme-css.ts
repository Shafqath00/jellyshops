import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Reads a theme stylesheet with its relative `@import "./…"` lines replaced by the imported files, in order, so tests
 * can look at the CSS as the browser gets it (storefront-base.css is a list of parts under ./base/).
 */
export function readThemeCss(file: string): string {
  const directory = path.dirname(file);
  return readFileSync(file, "utf8").replace(/^@import "(\.[^"]+)"(?: layer\([\w.]+\))?;\r?$/gm, (_line, relative: string) => readThemeCss(path.join(directory, relative)));
}

/** storefront-base.css with all of its parts. */
export function readStorefrontBase(): string {
  return readThemeCss(path.join(__dirname, "storefront-base.css"));
}
