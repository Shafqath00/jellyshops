import { act, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it } from "vitest";
import { adminDestinations } from "@/components/layout/admin-nav";
import { ADVANCED_OPTIONS_KEY, everyday, useAdvancedOptions } from "./advanced-options";
import { settingsGroupsFor, SETTINGS_GROUPS } from "./settings-sections";

function Toggle() {
  const [advanced, set] = useAdvancedOptions();
  return <label><input type="checkbox" checked={advanced} onChange={(event) => set(event.target.checked)} />Show advanced options</label>;
}

afterEach(() => window.localStorage.removeItem(ADVANCED_OPTIONS_KEY));

describe("show advanced options", () => {
  it("keeps bulk import, extra fields and developer access out of the everyday menus", () => {
    const labels = (advanced: boolean) => adminDestinations(advanced).map((page) => page.label);
    expect(labels(false)).not.toEqual(expect.arrayContaining(["Import"]));
    expect(labels(false)).not.toContain("Extra fields");
    expect(labels(false)).not.toContain("Developer access");
    expect(labels(false)).toContain("All products");
    expect(labels(true)).toEqual(expect.arrayContaining(["Import", "Add photos in bulk", "Custom content", "Extra fields", "Developer access"]));
  });

  it("settings groups lose only the advanced items", () => {
    const everydayItems = settingsGroupsFor(false).flatMap((group) => group.items.map((item) => item.label));
    expect(everydayItems).not.toContain("Developer access");
    expect(everydayItems).toContain("Plan and billing");
    expect(settingsGroupsFor(true)).toEqual(SETTINGS_GROUPS);
    expect(everyday([{ advanced: true }, {}], false)).toHaveLength(1);
  });

  it("is off by default, turns on and off, and is remembered on this device", async () => {
    render(<Toggle />);
    const box = screen.getByRole("checkbox", { name: "Show advanced options" });
    expect(box).not.toBeChecked();
    await act(async () => { box.click(); });
    expect(box).toBeChecked();
    expect(window.localStorage.getItem(ADVANCED_OPTIONS_KEY)).toBe("1");
    await act(async () => { box.click(); });
    expect(box).not.toBeChecked();
    expect(window.localStorage.getItem(ADVANCED_OPTIONS_KEY)).toBeNull();
    const { container } = render(<Toggle />);
    expect((await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
  });
});
