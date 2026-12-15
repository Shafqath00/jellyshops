import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import axe from "axe-core";
import type { ProductOption, ProductVariant } from "@/lib/domain";
import { withOptions, emptyDraft } from "../draft";
import { GuidedOptions } from "./guided-options";
import { GuidedVersions } from "./guided-versions";
import { groupVersions, quickValues, versionsSentence } from "./option-presets";

function Harness() {
  const [draft, setDraft] = useState({ ...emptyDraft, price: "20", stock: "0" });
  return (
    <>
      <GuidedOptions options={draft.options} templates={[]} currency="GBP" onChange={(options) => setDraft((current) => withOptions(current, options).draft)} />
      <p data-testid="formula">{versionsSentence(draft.options)}</p>
      <GuidedVersions options={draft.options} variants={draft.variants} currency="GBP" photos={[]} physical onChange={(variants: ProductVariant[]) => setDraft((current) => ({ ...current, variants }))} />
    </>
  );
}

describe("guided sizes and colours", () => {
  it("builds versions from preset choices and quick values", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    await user.click(screen.getByRole("button", { name: /^Size/ }));
    expect(screen.getByLabelText("Add size options")).toHaveFocus();
    await user.keyboard("S, M{Enter}");
    await user.click(screen.getByRole("button", { name: "Add L" }));
    expect(within(screen.getByRole("list", { name: "Size options" })).getAllByRole("listitem")).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: /^Colour/ }));
    await user.click(screen.getByRole("button", { name: "Add Black" }));
    await user.click(screen.getByRole("button", { name: "Add Navy" }));
    expect(screen.getByTestId("formula")).toHaveTextContent("3 sizes × 2 colours = 6 versions");
    expect(screen.getByRole("heading", { name: "Price and stock for each version" })).toBeInTheDocument();
    expect(screen.getByLabelText("Price for S / Black")).toHaveValue("20.00");

    await user.selectOptions(screen.getByLabelText("Which versions"), "Only Black");
    await user.type(screen.getByLabelText("Stock for these versions"), "7{Enter}");
    expect(screen.getByLabelText("Stock for M / Black")).toHaveValue("7");
    expect(screen.getByLabelText("Stock for M / Navy")).toHaveValue("0");
    expect(screen.getByRole("status")).toHaveTextContent("Stock set for every Black version.");

    await user.click(screen.getByRole("switch", { name: "Sell L / Navy" }));
    expect(screen.getByRole("switch", { name: "Sell L / Navy" })).toHaveAttribute("aria-checked", "false");

    await user.click(screen.getByRole("button", { name: "Remove M" }));
    expect(screen.getByTestId("formula")).toHaveTextContent("2 sizes × 2 colours = 4 versions");

    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("lets a choice change the price only, with an amount per option", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /^Something else/ }));
    await user.type(screen.getByRole("textbox", { name: "Choice 1" }), "Gift wrap");
    await user.type(screen.getByLabelText("Add gift wrap options"), "Paper{Enter}");
    await user.click(screen.getByText("Settings for gift wrap"));
    await user.click(screen.getByRole("radio", { name: /Optional extras/ }));
    await user.type(screen.getByLabelText("Adds"), "2.50");
    expect(screen.queryByRole("heading", { name: "Price and stock for each version" })).not.toBeInTheDocument();
  });

  it("helpers", () => {
    const size = { id: "o1", name: "Size", type: "variant", display: "buttons", required: true, position: 0, values: [{ id: "v", label: "S", priceAdjustmentMinor: 0, position: 0 }] } as ProductOption;
    expect(quickValues(size).map((value) => value.label)).toEqual(["XS", "M", "L", "XL", "XXL"]);
    expect(versionsSentence([size])).toBe("1 size = 1 version");
    expect(groupVersions([size], [])).toEqual([{ label: null, variants: [] }]);
  });
});
