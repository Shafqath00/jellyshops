import type { CategoryPath } from "../taxonomy";

/** Words shoppers and merchants use for the same thing, so "sofa" also finds "Couches". */
const SAME_AS: Array<string[]> = [
  ["tee", "tshirt", "shirt"], ["trainer", "sneaker", "shoe", "footwear"], ["couch", "sofa", "settee"], ["mug", "cup"],
  ["jumper", "sweater", "sweatshirt", "hoodie"], ["trouser", "pant", "jean"], ["bag", "handbag", "backpack", "tote"],
  ["necklace", "pendant", "jewellery", "jewelry"], ["candle", "wax"], ["cushion", "pillow"], ["rug", "carpet", "mat"], ["lamp", "light"],
];

/** Lower-case words with simple plurals removed: "Candles" and "candle" match. */
export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/t[\s-]?shirt/g, "tshirt")
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1)
    .map(norm);
}

/** "hoodie" and "hoodies" end up the same. */
const norm = (word: string) => stem(word).replace(/ie$/, "y");

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function related(a: string, b: string): boolean {
  if (a === b) return true;
  return SAME_AS.some((group) => group.map(norm).includes(a) && group.map(norm).includes(b));
}

/**
 * The categories a product name most likely belongs in, best first. A category counts only when a word in
 * the name matches the category's own name (or a close synonym); its parents' names only break ties.
 */
export function suggestCategories(title: string, paths: CategoryPath[], limit = 3): CategoryPath[] {
  const words = wordsOf(title);
  if (words.length === 0) return [];
  const scored: Array<{ path: CategoryPath; score: number }> = [];
  for (const path of paths) {
    const own = wordsOf(path.names[path.names.length - 1] ?? "");
    if (own.length === 0) continue;
    const exact = own.filter((word) => words.includes(word)).length;
    const alike = own.filter((word) => words.some((entry) => related(entry, word))).length;
    if (alike === 0) continue;
    const parents = path.names.slice(0, -1).flatMap(wordsOf).filter((word) => words.some((entry) => related(entry, word))).length;
    // Every word of the category found in the name beats one stray word; a specific (leaf) category beats a broad one.
    const score = exact * 10 + (alike - exact) * 6 + (alike === own.length ? 4 : 0) + parents * 2 + (path.hasChildren ? 0 : 1);
    scored.push({ path, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.path.label.localeCompare(b.path.label)).slice(0, limit).map((entry) => entry.path);
}
