import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { ChevronDown, ChevronRight, CirclePlus, Eye, EyeOff, Image as ImageIcon, LayoutGrid, Link2, Lock, MousePointerClick, Search, Type, X } from "lucide-react";

/** Icon for a part of a section, by what it is. */
const ELEMENT_ICONS = { image: ImageIcon, button: MousePointerClick, link: Link2, "product-card": LayoutGrid } as const;
import type { EditorSelection } from "../model/types";
import type { StorefrontTemplateRecord } from "../api/types";
import { blockLabel as blockTypeLabel, getBlockDefinition, getSectionDefinition, isStaticBlock } from "@jelly/storefront-registry";
import { displayName } from "../editor-page-helpers";
import { RowMenu, blockIcon, sectionIcon } from "./outline-parts";

/** Block name plus a short preview of its text, so merchants can tell blocks apart. */
function describeBlock(block: { type: string; settings?: Record<string, unknown> }): string {
  const label = blockTypeLabel(block.type);
  const text = [block.settings?.text, block.settings?.label, block.settings?.heading, block.settings?.title, block.settings?.question, block.settings?.quote].find((value): value is string => typeof value === "string" && value.trim().length > 0);
  return text ? `${label}: ${text.trim().slice(0, 40)}${text.trim().length > 40 ? "…" : ""}` : label;
}

type TreeBlock = { id: string; type: string; enabled?: boolean; settings?: Record<string, unknown>; blocks?: TreeBlock[] };

/** Whether the section or block (or anything inside it) matches the search words. */
function blockMatches(block: TreeBlock, query: string): boolean {
  return describeBlock(block).toLowerCase().includes(query) || (block.blocks ?? []).some((child) => blockMatches(child, query));
}

type InlinePlacement = {
  kind: "inline";
  section: {
    id: string;
    type: string;
    enabled?: boolean;
    settings?: Record<string, unknown>;
    blocks: TreeBlock[];
  };
};

/** The parts of a section (section-elements.ts) that have something to show: their own settings hold a value. Product cards always do. */
function shownElements(section: InlinePlacement["section"], themeVersion?: string) {
  const elements = getSectionDefinition(section.type, themeVersion)?.elements ?? [];
  return elements.filter((element) => element.kind === "product-card" || element.controls.some((key) => {
    const value = section.settings?.[key];
    return typeof value === "string" ? value.trim().length > 0 : value !== undefined && value !== null && typeof value !== "boolean";
  }));
}

/** Saved blocks with their children (blocks inside a group). */
function treeBlocks(value: unknown): TreeBlock[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((block): TreeBlock[] => {
    if (!block || typeof block !== "object" || Array.isArray(block)) return [];
    const item = block as Record<string, unknown>;
    return typeof item.id === "string" && typeof item.type === "string"
      ? [{ id: item.id, type: item.type, enabled: item.enabled !== false, settings: item.settings as Record<string, unknown> | undefined, ...(Array.isArray(item.blocks) ? { blocks: treeBlocks(item.blocks) } : {}) }]
      : [];
  });
}

type GlobalPlacement = {
  kind: "global";
  globalSectionId: string;
};

type TemplatePlacement = (InlinePlacement | GlobalPlacement) & { sourceIndex: number };
type HierarchyRegion = "header" | "template" | "footer" | "overlay";
const REGION_TITLES: Record<HierarchyRegion, string> = { header: "Header", template: "Template", footer: "Footer", overlay: "Overlays" };

type GlobalLabel = {
  id: string;
  name: string;
  sectionType?: string;
  sectionId?: string;
  blocks?: TreeBlock[];
};

function placements(template: Pick<StorefrontTemplateRecord, "layout">): TemplatePlacement[] {
  const sections = template.layout.sections;
  if (!Array.isArray(sections)) return [];
  return sections.flatMap((item, sourceIndex): TemplatePlacement[] => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const candidate = item as Record<string, unknown>;
    if (candidate.kind === "global" && typeof candidate.globalSectionId === "string") {
      return [{ kind: "global", globalSectionId: candidate.globalSectionId, sourceIndex }];
    }
    if (candidate.kind === "inline" && candidate.section && typeof candidate.section === "object" && !Array.isArray(candidate.section)) {
      const section = candidate.section as Record<string, unknown>;
      if (typeof section.id === "string" && typeof section.type === "string") {
        return [{
          kind: "inline",
          sourceIndex,
          section: {
          id: section.id,
          type: section.type,
          enabled: section.enabled !== false,
            settings: section.settings && typeof section.settings === "object" && !Array.isArray(section.settings) ? section.settings as Record<string, unknown> : undefined,
            blocks: treeBlocks(section.blocks),
          },
        }];
      }
    }
    return [];
  });
}

function placementRegion(
  placement: TemplatePlacement,
  globalSections: Record<string, GlobalLabel>,
): HierarchyRegion {
  const type = placement.kind === "inline"
    ? placement.section.type
    : globalSections[placement.globalSectionId]?.sectionType;
  if (type === "header") return "header";
  if (type === "footer") return "footer";
  return "template";
}

function PlacementRow({ placement, globalSections, selection, activeGlobalId, onSelect, onGlobalSelect, onAddBlock, onMove, onToggle, onRemove, onRemoveShared, onBlockAction, onDuplicate, index, count, region, expanded, onExpand, query, themeVersion }: {
  placement: TemplatePlacement; globalSections: Record<string, GlobalLabel>; selection: EditorSelection; activeGlobalId?: string;
  onSelect(selection: EditorSelection): void; onGlobalSelect?(id: string): void; onAddBlock?(id: string, parentId?: string): void; onMove?(id: string, direction: "up" | "down"): void; onToggle?(id: string, enabled: boolean): void;
  onRemove?(id: string): void; onBlockAction?(sectionId: string, blockId: string, action: "toggle" | "remove" | "duplicate"): void; onDuplicate?(id: string): void;
  /** Takes a shared section out of the header or footer group (not offered for the header and footer themselves). */
  onRemoveShared?(id: string): void;
  index: number; count: number; region: HierarchyRegion; expanded: boolean; onExpand(): void; query: string;
  themeVersion?: string;
}) {
  const shared = placement.kind === "global" ? globalSections[placement.globalSectionId] : undefined;
  const id = placement.kind === "inline" ? placement.section.id : placement.globalSectionId;
  const label = placement.kind === "inline" ? displayName(placement.section.type, themeVersion) : shared?.name ?? "Missing global section";
  const selected = placement.kind === "global" ? activeGlobalId === id : selection?.kind !== "theme" && selection?.sectionId === id;
  const allBlocks = placement.kind === "inline" ? placement.section.blocks : shared?.blocks ?? [];
  // While searching, a section whose own name matches shows all its blocks; otherwise only the blocks that match.
  const sectionMatches = !query || label.toLowerCase().includes(query);
  const blocks = sectionMatches ? allBlocks : allBlocks.filter((block) => blockMatches(block, query));
  const hidden = placement.kind === "inline" && placement.section.enabled === false;
  const SectionGlyph = sectionIcon(placement.kind === "inline" ? placement.section.type : shared?.sectionType ?? "");
  return <div className="group/row">
    <div data-selected={selected ? (selection?.kind === "section" && !selection.elementId ? "section" : "inside") : undefined} className={clsx("te-row flex min-h-8 items-center rounded-lg text-[13px]", !selected && "hover:bg-muted")}>
      <button type="button" aria-label={`${expanded ? "Collapse" : "Expand"} ${label}`} aria-expanded={expanded} onClick={onExpand} className="grid size-7 shrink-0 place-items-center rounded text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>
      <button type="button" aria-label={label} aria-current={selected && selection?.kind === "section" && !selection.elementId ? "true" : undefined} onClick={() => placement.kind === "global" ? onGlobalSelect?.(id) : onSelect({ kind: "section", region: region === "overlay" ? "footer" : region, sectionId: id })} className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left" title={label}><SectionGlyph size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" /><span className={clsx("truncate", hidden && "text-muted-foreground line-through decoration-muted-foreground/60")}>{label}</span>{hidden && <span className="text-[9px] text-muted-foreground">Hidden</span>}{shared && <span className="shrink-0 rounded-full border border-current/20 px-1.5 text-[10px] opacity-70" title="Shared: changes show on every page that uses it">Shared</span>}</button>
      {onMove && <div className="flex shrink-0 items-center gap-0.5 pr-1">
        {onToggle && placement.kind === "inline" && <button type="button" aria-label={`${hidden ? "Show" : "Hide"} ${label}`} title={hidden ? "Show on the page" : "Hide from the page"} onClick={() => onToggle(id, hidden)} className={clsx("grid size-6 place-items-center rounded text-muted-foreground hover:bg-card hover:text-foreground", !hidden && "opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 [@media(hover:none)]:opacity-100")}>{hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>}
        <div className="opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 has-[details[open]]:opacity-100 [@media(hover:none)]:opacity-100"><RowMenu label={label} actions={[
          { label: "Move up", ariaLabel: `Move ${label} up`, disabled: index === 0, onAction: () => onMove(id, "up") },
          { label: "Move down", ariaLabel: `Move ${label} down`, disabled: index === count - 1, onAction: () => onMove(id, "down") },
          ...(onDuplicate && placement.kind === "inline" ? [{ label: "Duplicate", ariaLabel: `Duplicate ${label}`, onAction: () => onDuplicate(id) }] : []),
          ...(onRemove && placement.kind === "inline" ? [{ label: "Delete", ariaLabel: `Delete ${label}`, destructive: true, onAction: () => onRemove(id) }] : []),
          ...(onRemoveShared && placement.kind === "global" && shared?.sectionType !== region ? [{ label: `Remove from ${region === "overlay" ? "overlays" : region}`, ariaLabel: `Remove ${label} from the ${region}`, destructive: true, onAction: () => onRemoveShared(id) }] : []),
        ]} /></div>
      </div>}
    </div>
    {expanded && <div className="te-tree-children ml-5 border-l border-border pl-2">{placement.kind === "inline" && sectionMatches && shownElements(placement.section, themeVersion).map((element) => {
      const elementSelected = selection?.kind === "section" && selection.sectionId === id && selection.elementId === element.id;
      return <button key={`element:${element.id}`} type="button" aria-label={`${element.label} (part of ${label})`} aria-current={elementSelected ? "true" : undefined} onClick={() => onSelect({ kind: "section", region: region === "overlay" ? "footer" : region, sectionId: id, elementId: element.id })} className={clsx("flex min-h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors hover:bg-muted", elementSelected && "bg-[var(--te-accent-soft)] font-medium text-[var(--te-accent)]")}>{(() => { const Icon = ELEMENT_ICONS[element.kind as keyof typeof ELEMENT_ICONS] ?? Type; return <Icon size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />; })()}<span className="truncate">{element.label}</span></button>;
    })}{blocks.map(function renderBlock(block: TreeBlock): React.ReactNode {
      const sectionId = placement.kind === "inline" ? id : shared?.sectionId ?? id;
      const blockSelected = selection?.kind === "block" && selection.sectionId === sectionId && selection.blockId === block.id;
      const blockHidden = block.enabled === false;
      // A static block is a fixed part of its section: it can be edited but not hidden, copied or deleted.
      const fixed = placement.kind === "inline" && blocks.includes(block) && isStaticBlock(placement.section.type, block.type, themeVersion);
      const row = <div key={block.id} className="group/block flex items-center rounded-md hover:bg-muted">
        <button type="button" aria-label={describeBlock(block)} aria-current={blockSelected ? "true" : undefined} onClick={() => onSelect({ kind: "block", region: region === "overlay" ? "footer" : region, sectionId, blockId: block.id })} title={describeBlock(block)} className={clsx("flex min-h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors", blockSelected && "bg-[var(--te-accent-soft)] font-medium text-[var(--te-accent)]")}>{(() => { const Glyph = blockIcon(block.type); return <Glyph size={14} className="shrink-0" aria-hidden="true" />; })()}<span className={clsx("truncate", blockHidden && "text-muted-foreground line-through decoration-muted-foreground/60")}>{describeBlock(block)}</span>{blockHidden && <span className="text-[9px] text-muted-foreground">Hidden</span>}{fixed && <span className="ml-auto flex shrink-0 items-center gap-0.5 text-[9px] text-muted-foreground" title="A fixed part of this section"><Lock size={10} aria-hidden="true" />Fixed</span>}</button>
        {onBlockAction && (placement.kind === "inline" || shared?.sectionId) && !fixed && <div className="flex shrink-0 items-center gap-0.5 pr-1">
          <button type="button" aria-label={`${blockHidden ? "Show" : "Hide"} ${describeBlock(block)}`} title={blockHidden ? "Show" : "Hide"} onClick={() => onBlockAction(id, block.id, "toggle")} className={clsx("grid size-6 place-items-center rounded text-muted-foreground hover:bg-card hover:text-foreground", !blockHidden && "opacity-0 group-hover/block:opacity-100 group-focus-within/block:opacity-100 [@media(hover:none)]:opacity-100")}>{blockHidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>
          <div className="opacity-0 group-hover/block:opacity-100 group-focus-within/block:opacity-100 has-[details[open]]:opacity-100 [@media(hover:none)]:opacity-100"><RowMenu label={describeBlock(block)} actions={[
            { label: "Duplicate", ariaLabel: `Duplicate ${describeBlock(block)}`, onAction: () => onBlockAction(id, block.id, "duplicate") },
            { label: "Delete", ariaLabel: `Delete ${describeBlock(block)}`, destructive: true, onAction: () => onBlockAction(id, block.id, "remove") },
          ]} /></div>
        </div>}
      </div>;
      // Only blocks that can hold blocks (groups) open a level; others may carry an empty list from older saves.
      if (!block.blocks?.length && !(getBlockDefinition(block.type)?.allowedBlockTypes?.length)) return row;
      const children = block.blocks ?? [];
      // A group: its blocks sit one step in, with their own "Add block".
      const shownChildren = !query || sectionMatches || describeBlock(block).toLowerCase().includes(query) ? children : children.filter((child) => blockMatches(child, query));
      return <div key={block.id}>{row}<div className="te-tree-children ml-4 border-l border-border pl-2">{shownChildren.map(renderBlock)}{onAddBlock && (placement.kind === "inline" || shared?.sectionId) && <button type="button" aria-label={`Add block to ${describeBlock(block)}`} onClick={() => onAddBlock(id, block.id)} className="te-add flex min-h-8 items-center gap-2 rounded-md px-2 text-[13px] font-medium"><CirclePlus size={15} aria-hidden="true" /> Add block</button>}</div></div>;
    })}{onAddBlock && (placement.kind === "inline" || shared?.sectionId) && <button type="button" aria-label={`Add block to ${label}`} onClick={() => onAddBlock(id)} className="te-add flex min-h-8 items-center gap-2 rounded-md px-2 text-[13px] font-medium"><CirclePlus size={15} aria-hidden="true" /> Add block</button>}</div>}
  </div>;
}

function SortablePlacement({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });
  return <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className="group/sort flex items-start">
    <button type="button" aria-label={`Reorder ${label}`} className="mt-0.5 grid size-6 shrink-0 touch-none place-items-center rounded text-muted-foreground opacity-0 group-hover/sort:opacity-100 group-focus-within/sort:opacity-100 [@media(hover:none)]:opacity-100" {...attributes} {...listeners}><GripVertical size={15} /></button>
    <div className="min-w-0 flex-1">{children}</div>
  </div>;
}

export function TemplateHierarchy({
  template,
  globalSections,
  selection,
  activeGlobalId,
  onSelect,
  onGlobalSelect,
  onAddSection,
  onAddBlock,
  onMove,
  onReorder,
  onToggle,
  onRemove,
  onBlockAction,
  onDuplicate,
  sectionGroups,
  onGroupMove,
  onGroupRemove,
  themeVersion,
}: {
  themeVersion?: string;
  /**
   * The shared header and footer groups (T6). When given, the Header and Footer areas list these (every page shows
   * them) and the Template area only the page's own sections.
   */
  sectionGroups?: { header: string[]; footer: string[]; overlay?: string[] };
  onGroupMove?(group: "header" | "footer" | "overlay", id: string, direction: "up" | "down"): void;
  onGroupRemove?(group: "header" | "footer" | "overlay", id: string): void;
  template: Pick<StorefrontTemplateRecord, "id" | "name" | "layout">;
  globalSections: Record<string, GlobalLabel>;
  selection: EditorSelection;
  activeGlobalId?: string;
  onSelect(selection: EditorSelection): void;
  onGlobalSelect?(globalSectionId: string): void;
  onAddSection?(region: HierarchyRegion): void;
  onAddBlock?(sectionId: string, parentId?: string): void;
  onMove?(id: string, direction: "up" | "down"): void;
  onReorder?(from: number, to: number): void;
  onToggle?(id: string, enabled: boolean): void;
  /** Deletes a section of this template. */
  onRemove?(id: string): void;
  /** Hides/shows or deletes one block of a section. */
  onBlockAction?(sectionId: string, blockId: string, action: "toggle" | "remove" | "duplicate"): void;
  /** Copies a section of this template and selects the copy. */
  onDuplicate?(id: string): void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const [expandedItems, setExpandedItems] = useState<Set<string>>(() => new Set([...(selection && selection.kind !== "theme" ? [selection.sectionId] : []), ...(activeGlobalId ? placements(template).filter((item) => item.kind === "global" && item.globalSectionId === activeGlobalId).map((item) => `global:${item.sourceIndex}`) : [])]));
  // Selecting something in the preview opens its section here and scrolls it into view, like Shopify.
  const selectedSectionId = selection && selection.kind !== "theme" ? selection.sectionId : undefined;
  const selectedBlockId = selection?.kind === "block" ? selection.blockId : selection?.kind === "section" ? selection.elementId : undefined;
  const [shownSectionId, setShownSectionId] = useState(selectedSectionId);
  if (shownSectionId !== selectedSectionId) {
    setShownSectionId(selectedSectionId);
    if (selectedSectionId && !expandedItems.has(selectedSectionId)) setExpandedItems((current) => new Set([...current, selectedSectionId]));
  }
  const treeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    treeRef.current?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [selectedSectionId, selectedBlockId]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const templatePlacements = placements(template);
  const groups: Record<HierarchyRegion, TemplatePlacement[]> = {
    header: [],
    template: [],
    footer: [],
    overlay: [],
  };
  // While searching, only sections whose name or blocks match are listed, and they open to show the matching blocks.
  const placementMatches = (placement: TemplatePlacement) => {
    if (!query) return true;
    const label = placement.kind === "inline" ? displayName(placement.section.type, themeVersion) : globalSections[placement.globalSectionId]?.name ?? "";
    const blocks = placement.kind === "inline" ? placement.section.blocks : (globalSections[placement.globalSectionId]?.blocks ?? []) as TreeBlock[];
    return label.toLowerCase().includes(query) || blocks.some((block) => blockMatches(block, query));
  };
  if (sectionGroups) {
    // Group rows get their own keys (negative, so they never clash with the template's placement indexes).
    const grouped = new Set([...sectionGroups.header, ...sectionGroups.footer, ...(sectionGroups.overlay ?? [])]);
    (["header", "footer", "overlay"] as const).forEach((group, groupIndex) => {
      groups[group] = (sectionGroups[group] ?? []).map((id, index): TemplatePlacement => ({ kind: "global", globalSectionId: id, sourceIndex: -1 - groupIndex * 1000 - index })).filter(placementMatches);
    });
    groups.template = templatePlacements.filter((placement) => {
      if (placement.kind === "global" && grouped.has(placement.globalSectionId)) return false;
      const type = placement.kind === "inline" ? placement.section.type : globalSections[placement.globalSectionId]?.sectionType;
      return !["header", "footer", "announcement-bar"].includes(type ?? "") && placementMatches(placement);
    });
  } else {
    templatePlacements.filter(placementMatches).forEach((placement) => groups[placementRegion(placement, globalSections)].push(placement));
  }
  const matchCount = groups.header.length + groups.template.length + groups.footer.length + groups.overlay.length;

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = Number(active.id);
    const to = Number(over.id);
    const source = templatePlacements.find((item) => item.sourceIndex === from);
    const target = templatePlacements.find((item) => item.sourceIndex === to);
    if (source && target && placementRegion(source, globalSections) === placementRegion(target, globalSections)) onReorder?.(from, to);
  };
  return (
    <aside className="flex min-h-0 flex-1 flex-col bg-[var(--white)]" aria-label="Template hierarchy">
      <div className="h-10 shrink-0 border-b border-[var(--line)] px-4 py-2.5">
        <h1 className="truncate text-[14px] font-semibold text-[var(--ink)]">{template.name}</h1>
      </div>

      <div className="shrink-0 border-b border-[var(--line)] px-3 py-2">
        <label className="flex h-8 items-center gap-2 rounded-lg border border-border bg-card px-2 focus-within:ring-2 focus-within:ring-black/[0.06]">
          <Search size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <input type="search" aria-label="Search sections and blocks" placeholder="Search sections and blocks" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape" && search) { event.stopPropagation(); setSearch(""); } }} className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden" />
          {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="grid size-5 place-items-center rounded text-muted-foreground hover:text-foreground"><X size={13} /></button>}
        </label>
      </div>

      <div ref={treeRef} className="min-h-0 flex-1 overflow-y-auto p-2">
        {query && matchCount === 0 && <p role="status" className="px-2 py-3 text-[12px] text-muted-foreground">Nothing matches &ldquo;{search.trim()}&rdquo;.</p>}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        {(sectionGroups ? ["header", "template", "footer", "overlay"] as const : ["header", "template", "footer"] as const).map((region) => (
          <section key={region} className="mb-2 border-b border-border pb-2 last:mb-0 last:border-b-0">
            <h2 className="px-2 pb-1 pt-2 text-[13px] font-semibold text-foreground">
              {REGION_TITLES[region]}
              {sectionGroups && region !== "template" && <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">{region === "overlay" ? "Pop-ups and the slide-out bag" : "On every page"}</span>}
            </h2>
            <div className="space-y-1">
              <SortableContext items={groups[region].map((placement) => String(placement.sourceIndex))} strategy={verticalListSortingStrategy}>
              {groups[region].map((placement, index) => {
                const inGroup = Boolean(sectionGroups) && region !== "template";
                const row = <PlacementRow
                  placement={placement}
                  expanded={Boolean(query) || expandedItems.has(placement.kind === "inline" ? placement.section.id : `global:${placement.sourceIndex}`)}
                  query={query}
                  themeVersion={themeVersion}
                  onExpand={() => { const key = placement.kind === "inline" ? placement.section.id : `global:${placement.sourceIndex}`; setExpandedItems((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; }); }}
                  globalSections={globalSections}
                  selection={selection}
                  activeGlobalId={activeGlobalId}
                  onSelect={onSelect}
                  onGlobalSelect={onGlobalSelect}
                  onAddBlock={onAddBlock}
                  onMove={inGroup ? (onGroupMove ? (id, direction) => onGroupMove(region as "header" | "footer" | "overlay", id, direction) : undefined) : onReorder ? (_id, direction) => {
                    const target = groups[region][index + (direction === "up" ? -1 : 1)];
                    if (target) onReorder(placement.sourceIndex, target.sourceIndex);
                  } : onMove}
                  onToggle={onToggle}
                  onRemove={onRemove}
                  onRemoveShared={inGroup && onGroupRemove ? (id) => onGroupRemove(region as "header" | "footer" | "overlay", id) : undefined}
                  onBlockAction={onBlockAction}
                  onDuplicate={onDuplicate}
                  index={index}
                  count={groups[region].length}
                  region={region}
                />;
                return inGroup
                  ? <div key={placement.sourceIndex} className="pl-6">{row}</div>
                  : <SortablePlacement key={placement.sourceIndex} id={String(placement.sourceIndex)} label={placement.kind === "global" ? globalSections[placement.globalSectionId]?.name ?? "shared section" : displayName(placement.section.type, themeVersion)}>{row}</SortablePlacement>;
              })}
              </SortableContext>
              {groups[region].length === 0 && !query && (
                <p className="px-2 py-2 text-[11px] text-[var(--ink-soft)]">{region === "overlay" ? "No pop-ups or slide-out bag." : `No ${region} sections.`}</p>
              )}
              {onAddSection && !query && (
                <button
                  type="button"
                  aria-label={`Add section to ${REGION_TITLES[region]}`}
                  onClick={() => onAddSection(region)}
                  className="te-add mt-0.5 ml-6 flex min-h-8 w-[calc(100%-1.5rem)] items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-medium"
                >
                  <CirclePlus size={15} aria-hidden="true" /> Add section
                </button>
              )}
            </div>
          </section>
        ))}
        </DndContext>
      </div>
    </aside>
  );
}
