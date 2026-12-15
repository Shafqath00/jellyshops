import { describe, expect, it } from "vitest";
import { buildCategoryPaths } from "../taxonomy";
import { suggestCategories, wordsOf } from "./category-suggestions";

const cat = (id: string, name: string, parentId: string | null = null) => ({ id, storeId: "s", parentId, name, slug: name.toLowerCase(), position: 0, source: "platform" as const });
const paths = buildCategoryPaths([
  cat("fashion", "Fashion"), cat("men", "Men", "fashion"), cat("tees", "T-Shirts", "men"), cat("hoodies", "Hoodies", "men"),
  cat("home", "Home"), cat("candles", "Candles", "home"), cat("sofas", "Sofas", "home"), cat("mugs", "Mugs & Cups", "home"),
]);
const ids = (title: string) => suggestCategories(title, paths).map((path) => path.id);

describe("category suggestions", () => {
  it("reads plurals, hyphens and case", () => {
    expect(wordsOf("Linen T-Shirts")).toEqual(["linen", "tshirt"]);
    expect(wordsOf("Soy CANDLES")).toEqual(["soy", "candle"]);
  });
  it("suggests the category named in the product name", () => {
    expect(ids("Organic cotton t-shirt")).toEqual(["tees"]);
    expect(ids("Lavender soy candle")).toEqual(["candles"]);
    expect(ids("Stoneware mug")[0]).toBe("mugs");
  });
  it("understands everyday synonyms", () => {
    expect(ids("Corner couch")).toEqual(["sofas"]);
    expect(ids("Oversized jumper")).toEqual(["hoodies"]);
  });
  it("suggests nothing when no word matches, or for an empty name", () => {
    expect(ids("Zorbulator 3000")).toEqual([]);
    expect(ids("   ")).toEqual([]);
  });
  it("ranks the specific category above a broad one that is also named", () => {
    expect(ids("Hoodie for men")).toEqual(["hoodies", "men"]);
  });
  it("does not suggest a category only because its parent is named", () => {
    expect(ids("Fashion watch")).toEqual(["fashion"]);
  });
  it("returns at most three, best first", () => {
    expect(suggestCategories("Candle sofa mug hoodie shirt", paths).length).toBeLessThanOrEqual(3);
  });
});
