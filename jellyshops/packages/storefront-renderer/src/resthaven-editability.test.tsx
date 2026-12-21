import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { getSectionDefinition, validateSectionAgainstRegistry } from "@jelly/storefront-registry";
import type { BlockNode, SectionNode } from "@jelly/storefront-schema";
import starter from "../../storefront-themes/src/themes/jelly-resthaven/starter.json";
import { RegistrySectionRenderer } from "./registry-section-renderer";

const grouped: BlockNode = { type: "group", enabled: true, id: "outer", settings: {}, responsive: { mobile: { groupGap: 8, groupDirection: "vertical" } }, blocks: [
  { type: "group", enabled: true, id: "inner", settings: {}, blocks: [
    { type: "text", enabled: true, id: "child", settings: { text: "Delivery in three days" } },
  ] },
] };
const commerce = { getProducts: async () => [] };

it("allows nested editable content on every section in the Resthaven starter", () => {
  const types = new Set(Object.values(starter.globalSections).map(section => section.type));
  for (const page of Object.values(starter.templates)) {
    for (const placement of page.sections) if ("section" in placement && placement.section) types.add(placement.section.type);
  }
  expect(types.size).toBeGreaterThanOrEqual(25);
  for (const type of types) {
    const definition = getSectionDefinition(type)!;
    expect(definition.allowedBlockTypes, type).toContain("group");
    const section: SectionNode = { id: type, type, enabled: true, settings: definition.defaultSettings, blocks: [...definition.defaultBlocks, grouped] };
    expect(validateSectionAgainstRegistry(section, definition.supportedPages[0]).filter(issue => issue.code === "BLOCK_NOT_ALLOWED" || issue.code === "BLOCK_LIMIT_EXCEEDED"), type).toEqual([]);
  }
});

it("selects the deepest child and does not pass it to the specialised section", () => {
  const section: SectionNode = { id: "signup", type: "newsletter", enabled: true, settings: { groupPosition: "before" }, blocks: [grouped] };
  const onSelect = vi.fn();
  const view = render(<RegistrySectionRenderer section={section} commerce={commerce} themeId="jelly-resthaven" mode="editor" region="template" onSelect={onSelect} />);
  const child = screen.getByText("Delivery in three days");
  fireEvent.click(child);
  expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ sectionId: "signup", blockId: "child" }));
  expect(child.closest(".jelly-framed-groups")).toBeTruthy();
  view.rerender(<RegistrySectionRenderer section={{ ...section, blocks: [{ ...grouped, enabled: false }] }} commerce={commerce} mode="published" region="template" />);
  expect(screen.queryByText("Delivery in three days")).toBeNull();
});

const placements = [
  ...Object.values(starter.globalSections),
  ...Object.values(starter.templates).flatMap(page => page.sections.flatMap(item =>
    "section" in item && item.section ? [item.section] : [])),
];

it.each(placements.map((item, index) => ({ type: item.type, index, item })))(
  "keeps desktop and mobile padding and nested selection on copied $type ($index)",
  ({ item, index }) => {
    const source = item as SectionNode;
    const section: SectionNode = {
      ...source, id: `copy-${index}`, enabled: true,
      settings: { ...source.settings, stylePaddingTop: 48 },
      responsive: { mobile: { stylePaddingTop: 0 } },
      blocks: [...(source.blocks ?? []), grouped],
    };
    const onSelect = vi.fn();
    const view = render(<RegistrySectionRenderer section={section} commerce={commerce}
      themeId="jelly-resthaven" mode="editor" region="template" onSelect={onSelect} />);
    const frame = view.getByTestId(`section-${section.type}`);
    expect(frame.style.getPropertyValue("--section-pad-top")).toBe("48px");
    expect(frame.style.getPropertyValue("--section-pad-top-m")).toBe("0px");
    fireEvent.click(view.getByText("Delivery in three days"));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ sectionId: section.id, blockId: "child" }));
  },
);
