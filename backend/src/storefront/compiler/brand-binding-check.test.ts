import { describe, expect, it } from "vitest";
import { brandBindingProblem } from "./validate-bindings.js";

const theme = "jelly-resthaven";

describe("brand slot binding check", () => {
  it("accepts a slot that suits the setting it fills", () => {
    expect(brandBindingProblem({ kind: "brand", slot: "tagline" }, "string", theme)).toBeNull();
    expect(brandBindingProblem({ kind: "brand", slot: "heroPhoto" }, "image", theme)).toBeNull();
    expect(brandBindingProblem({ kind: "brand", slot: "promise", index: 0 }, "string", theme)).toBeNull();
  });

  it("names the problem for a missing slot, a wrong kind, or a list with no position", () => {
    expect(brandBindingProblem({ kind: "brand", slot: "nope" }, "string", theme)).toMatch(/no content slot/);
    expect(brandBindingProblem({ kind: "brand", slot: "heroPhoto" }, "string", theme)).toMatch(/is a photo/);
    expect(brandBindingProblem({ kind: "brand", slot: "promise" }, "string", theme)).toMatch(/needs a position/);
  });

  it("lets a theme without a kit keep its own starter text", () => {
    expect(brandBindingProblem({ kind: "brand", slot: "anything" }, "string", "jelly-signature")).toBeNull();
  });
});
