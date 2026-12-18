import { describe, expect, it } from "vitest";
import { getStarterPack, listStarterPacks } from "@jelly/storefront-themes";
import { launchChecks } from "./checks.js";
import { unchangedStarterOffers } from "./starter-offers.js";

describe("starter offers", () => {
  const starter = { announcement: { text: "Free UK delivery over £40" }, hero: { heading: "Glow, gently", link: "/free-delivery" }, tabs: ["2-year warranty on everything", "Our story"] };

  it("lists offer lines the design still says word for word", () => {
    expect(unchangedStarterOffers(starter, starter)).toEqual(["Free UK delivery over £40", "2-year warranty on everything"]);
  });

  it("stops listing a line once the owner has changed it, and ignores links", () => {
    const draft = { announcement: { text: "Free UK delivery over £75" }, hero: { heading: "Glow, gently", link: "/free-delivery" }, tabs: ["2-year warranty on everything"] };
    expect(unchangedStarterOffers(starter, draft)).toEqual(["2-year warranty on everything"]);
  });

  it("finds offers in the real starters, and an untouched design lists them all", () => {
    const withOffers = listStarterPacks().filter((pack) => unchangedStarterOffers(pack, pack).length > 0).map((pack) => pack.id);
    expect(withOffers).toEqual(expect.arrayContaining(["jelly-halo", "jelly-avenue", "jelly-diode"]));
    expect(unchangedStarterOffers(getStarterPack("jelly-halo"), getStarterPack("jelly-halo")).join(" ")).toMatch(/free uk delivery/i);
  });

  it("is a gentle check: done when nothing is left, never listed as blocking", () => {
    const facts = { payments: true, plan: true, realProducts: 1, sampleProducts: 0, policies: true, business: true, shipping: true };
    const open = launchChecks({ ...facts, starterOffers: ["Free UK delivery over £40"] }).find((check) => check.id === "offers")!;
    expect(open.done).toBe(false);
    expect(open.blocking).toBe(false);
    expect(open.why).toContain("Free UK delivery over £40");
    expect(launchChecks({ ...facts, starterOffers: [] }).find((check) => check.id === "offers")!.done).toBe(true);
  });
});
