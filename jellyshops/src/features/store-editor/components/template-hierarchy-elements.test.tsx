import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TemplateHierarchy } from "./template-hierarchy";

const template = {
  id: "home",
  name: "Home page",
  layout: { sections: [{ kind: "inline", section: { id: "grid-1", type: "product-grid", enabled: true, settings: { heading: "New in", text: "", viewAllLabel: "" }, blocks: [] } }] },
};

describe("TemplateHierarchy section parts", () => {
  it("selects nested content in a shared header and adds children to the right parent", async () => {
    const add = vi.fn();
    const select = vi.fn();
    const header = { id: "global-1", name: "Header", sectionType: "header", sectionId: "inside", blocks: [
      { id: "row", type: "group", blocks: [{ id: "message", type: "text", settings: { text: "Weekend delivery" } }] },
    ] };
    render(<TemplateHierarchy template={{ ...template, layout: { sections: [{ kind: "global", globalSectionId: "global-1" }] } }}
      globalSections={{ "global-1": header }} selection={null} onSelect={select} onAddBlock={add} />);
    await userEvent.click(screen.getByRole("button", { name: "Expand Header" }));
    await userEvent.click(screen.getByRole("button", { name: /Text: Weekend delivery/ }));
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ sectionId: "inside", blockId: "message" }));
    await userEvent.click(screen.getByRole("button", { name: /Add block to Group/i }));
    expect(add).toHaveBeenCalledWith("global-1", "row");
  });
  it("lists the parts that have content, selects one, and marks it as current", async () => {
    const onSelect = vi.fn();
    const view = render(<TemplateHierarchy template={template} globalSections={{}} selection={{ kind: "section", region: "template", sectionId: "grid-1", elementId: "heading" }} onSelect={onSelect} />);
    // Heading has text and product cards always show; the empty intro and View all link are left out.
    expect(screen.getByRole("button", { name: /^Heading \(part of/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: /^Product card \(part of/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Text \(part of/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^View all link/ })).toBeNull();
    // The section row itself is not current while one of its parts is selected.
    expect(view.container.querySelectorAll('[aria-current="true"]')).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: /^Product card \(part of/ }));
    expect(onSelect).toHaveBeenCalledWith({ kind: "section", region: "template", sectionId: "grid-1", elementId: "productCard" });
  });
});
