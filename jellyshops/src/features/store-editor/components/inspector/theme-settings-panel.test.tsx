import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ThemeSettingsPanel, themeSettingRows } from "./theme-settings-panel";

const schema = [
  { id: "colors.accent", type: "color" as const, label: "Accent color", default: "#315e24", group: "Colors" },
  { id: "layout.containerWidth", type: "select" as const, label: "Page width", default: "standard", group: "Layout", options: [{ value: "standard", label: "Standard" }, { value: "wide", label: "Wide" }] },
];

describe("ThemeSettingsPanel", () => {
  it("renders manifest-defined controls and emits stable setting paths", async () => {
    const onChange = vi.fn();
    render(<ThemeSettingsPanel schema={schema} settings={{ colors: { accent: "#a75b38" }, layout: { containerWidth: "standard" } }} saving={false} onChange={onChange} />);

    expect(screen.getByRole("complementary", { name: "Theme settings" })).toHaveClass("bg-[var(--white)]");
    await userEvent.click(screen.getByText("Layout"));
    await userEvent.click(screen.getByText("Colours"));
    // Two choices show as buttons, like section settings.
    await userEvent.click(screen.getByRole("button", { name: "Wide" }));
    expect(screen.getByLabelText("Accent color colour picker")).toHaveValue("#a75b38");
    expect(onChange).toHaveBeenCalledWith("layout.containerWidth", "wide");
  });

  it("folds numbered colour schemes and text styles into one row each", () => {
    const rows = themeSettingRows([
      { id: "colorSchemes.scheme1.background", label: "Background", type: "color", group: "Colour scheme 1" },
      { id: "colorSchemes.scheme2.background", label: "Background", type: "color", group: "Colour scheme 2" },
      { id: "type.h1.size", label: "Size", type: "range", group: "Text style: Heading 1" },
      { id: "colors.accent", label: "Accent", type: "color", group: "Colors" },
    ] as never);
    expect(rows.map(([name]) => name)).toEqual(["Colour schemes", "Text styles", "Colours"]);
    expect(rows[0][1].map(([sub]) => sub)).toEqual(["Colour scheme 1", "Colour scheme 2"]);
    expect(rows[1][1][0][0]).toBe("Heading 1");
  });
});
