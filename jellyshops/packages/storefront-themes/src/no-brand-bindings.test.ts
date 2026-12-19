import { describe, expect, it } from "vitest";
import { isBrandBinding } from "./brand-bindings";
import { currentLayoutRevision, layoutRevisionIsCurrent, layoutRevisions } from "./layout-revisions";
import { getStarterPack, listStarterPacks } from "./starter-packs";

/** "Make it yours" is gone: stores get plain words and photos the editor edits directly. */
const hasBinding = (value: unknown): boolean => isBrandBinding(value)
  || (Array.isArray(value) ? value.some(hasBinding) : typeof value === "object" && value !== null && Object.values(value).some(hasBinding));

describe("starters without Make it yours", () => {
  it("installs every design with plain words and photos, never brand-kit bindings", () => {
    for (const pack of listStarterPacks()) {
      expect(hasBinding(pack), pack.id).toBe(false);
      expect(hasBinding(getStarterPack(pack.id)), pack.id).toBe(false);
    }
  });

  it("offers no layout upgrade to a store on the layout recorded before Make it yours", () => {
    for (const pack of listStarterPacks()) {
      const revisions = layoutRevisions(pack.id);
      const before = revisions.find((revision) => revision.label.startsWith("Home page before Make it yours"));
      // Diode moved its product page to Main product after Make it yours, so its older layout rightly gets an upgrade.
      if (!before || pack.id === "jelly-diode") continue;
      expect(before.revision, pack.id).toBe(currentLayoutRevision(pack.id) - 1);
      expect(layoutRevisionIsCurrent(pack.id, before.revision), pack.id).toBe(true);
    }
  });
});
