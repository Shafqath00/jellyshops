import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { listV4StarterPacks } from "./v4-starter-packs";

/**
 * The four built-in starter packs are what every new store starts from, so their content is locked
 * by hash. If this fails you changed a built-in pack (its copy, sections, settings or ids). If the
 * change is intended, update the hash below with the new value this test prints; if you were
 * refactoring how packs are built, you broke the output and must fix the refactor.
 */
const locked: Record<string, string> = {
  "jelly-avenue": "282c5472001c6c7d24aebd30704cba4032cd025f1480e16b02ea6552a20b167f", // 19 templates
  "jelly-signature": "fddaf32dc5b27aad786b027389c757298c09b108efa9ff8423d9b4f61a9d67e7", // 19 templates
  "fresh-market": "9bec151e4bcf280fada09b45ea19842342d9650c310eef243f44156e5eb807aa", // 9 templates
  "artisan-boutique": "a4a3a7a840c27a588a36067e1e9b4bc6228b4abd0342ce95c7d9d4d74b8b6256", // 9 templates
};

describe("built-in starter packs", () => {
  const packs = listV4StarterPacks();

  it("lists exactly the locked packs", () => {
    expect(packs.map((pack) => pack.id).sort()).toEqual(Object.keys(locked).sort());
  });

  it.each(Object.keys(locked))("%s is unchanged", (id) => {
    const pack = packs.find((item) => item.id === id)!;
    expect(createHash("sha256").update(JSON.stringify(pack)).digest("hex"), `${id} changed (${pack.templates.length} templates now)`).toBe(locked[id]);
  });
});
