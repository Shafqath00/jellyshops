import { describe, expect, it } from "vitest";
import { matchesSearch, searchSettings } from "./settings-search";
import { settingsGroupsFor } from "./settings-sections";

const labels = (query: string, advanced = false) => {
  const found = searchSettings(settingsGroupsFor(advanced), query);
  return { pages: found.groups.flatMap((group) => group.items.map((item) => item.label)), topics: found.topics.map((topic) => topic.label) };
};

describe("settings search", () => {
  it("matches the start of each word typed, in any order", () => {
    expect(matchesSearch("Taxes and VAT whether you charge VAT", "vat")).toBe(true);
    expect(matchesSearch("Shipping and delivery", "deliv ship")).toBe(true);
    expect(matchesSearch("Shipping and delivery", "ivery")).toBe(false);
  });

  it("finds pages by the words merchants use, not only their names", () => {
    expect(labels("stripe").pages).toEqual(["Payments"]);
    expect(labels("vat").pages).toEqual(["Taxes and VAT"]);
    expect(labels("postage").pages).toEqual(["Shipping and delivery"]);
  });

  it("finds parts inside Site preferences", () => {
    expect(labels("logo").topics).toEqual(["Logo, favicon and sharing image"]);
    expect(labels("password").topics).toContain("Store password and cookie banner");
    expect(labels("refund").topics).toEqual(["Policies"]);
  });

  it("leaves hidden advanced pages out and shows everything for an empty search", () => {
    expect(labels("token").pages).toEqual([]);
    expect(labels("token", true).pages).toEqual(["Developer access"]);
    expect(labels("  ").pages.length).toBe(settingsGroupsFor(false).flatMap((group) => group.items).length);
    expect(labels("zzz")).toEqual({ pages: [], topics: [] });
  });
});

describe("SettingsResults", () => {
  it("lists matches as links, or says nothing matched", async () => {
    const { render, screen } = await import("@testing-library/react");
    const { SettingsResults, searchSettings } = await import("./settings-search");
    const { settingsGroupsFor } = await import("./settings-sections");
    const groups = settingsGroupsFor(false);
    const hit = render(<SettingsResults found={searchSettings(groups, "vat")} query="vat" />);
    expect(screen.getByRole("link", { name: "Taxes and VAT" })).toBeTruthy();
    hit.unmount();
    render(<SettingsResults found={searchSettings(groups, "zzzz")} query="zzzz" />);
    expect(screen.getByRole("status").textContent).toMatch(/Nothing matches/);
  });
});
