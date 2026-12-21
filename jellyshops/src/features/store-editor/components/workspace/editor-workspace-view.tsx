"use client";

import { type CSSProperties } from "react";
import clsx from "clsx";
import { ColorPaletteProvider } from "@/features/store-editor/components/inspector/color-palette-context";
import { EditorPanelNavigation } from "@/features/store-editor/components/editor-panel-navigation";
import { EditorPreviewPane } from "./editor-preview-pane";
import { EditorInspectorPanel } from "./editor-inspector-panel";
import { EditorTopBar } from "./editor-top-bar";
import { EditorSidebar } from "./editor-sidebar";
import { EditorTour } from "@/features/store-editor/components/editor-tour";
import type { EditorViewContext } from "../../hooks/use-editor-controller";
import "../../theme-editor.css";

/** A key for what the settings panel shows, so its contents slide in when that changes. */
function panelKey(ctx: EditorViewContext): string {
  const { selection, activeGlobalId, libraryRegion, blockPickerSectionId, blockPickerParentId } = ctx;
  if (libraryRegion) return `library:${libraryRegion}`;
  if (blockPickerSectionId) return `blocks:${blockPickerSectionId}:${blockPickerParentId ?? ""}`;
  if (selection?.kind === "theme") return "theme";
  if (selection) return [selection.sectionId, selection.kind === "block" ? selection.blockId : "", selection.elementId ?? ""].join(":");
  return activeGlobalId ? `global:${activeGlobalId}` : "empty";
}

/** The full-screen editor layout. */
export function EditorWorkspaceView({ ctx }: { ctx: EditorViewContext }) {
  const { selection, activeGlobalId, mobilePanel, setMobilePanel, desktopSidebarOpen, libraryRegion, blockPickerSectionId, isConverting, isPublishing, selectedGlobal, colorPalette, diagnostics } = ctx;
  // Like Shopify, the settings column opens only when there is something to edit; otherwise the preview gets the room.
  const settingsOpen = Boolean(selection || activeGlobalId || libraryRegion || blockPickerSectionId || diagnostics.length);
  const key = panelKey(ctx);
  return (
    <div
      data-testid="theme-editor-shell"
      style={{ "--paper": "var(--card)", "--paper-deep": "var(--background)", "--ink": "var(--foreground)", "--ink-soft": "var(--muted-foreground)", "--line": "var(--border)", "--white": "var(--card)" } as CSSProperties}
      className="admin-store-editor fixed inset-0 z-[60] flex h-dvh flex-col overflow-hidden text-[var(--ink)]"
    >
      <EditorTopBar ctx={ctx} />
      <EditorTour />


      <EditorPanelNavigation value={mobilePanel} onChange={setMobilePanel} editPanel={selection || activeGlobalId || libraryRegion || blockPickerSectionId ? "settings" : "sections"} />

      <div
        className={clsx(
          "te-columns grid min-h-0 flex-1 grid-cols-1 grid-rows-1 gap-1.5 p-1.5",
          // Desktop: page outline | live preview | settings of the selection. The settings column shrinks to nothing while empty.
          desktopSidebarOpen
            ? settingsOpen
              ? "lg:grid-cols-[264px_minmax(0,1fr)_320px] xl:grid-cols-[280px_minmax(0,1fr)_348px] lg:grid-rows-1"
              : "lg:grid-cols-[264px_minmax(0,1fr)_0px] xl:grid-cols-[280px_minmax(0,1fr)_0px] lg:grid-rows-1"
            : settingsOpen
              ? "lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_348px] lg:grid-rows-1"
              : "lg:grid-cols-[minmax(0,1fr)_0px] lg:grid-rows-1",
        )}
        inert={isConverting || isPublishing}
        aria-busy={isConverting || isPublishing}
      >
        <EditorSidebar ctx={ctx} />

        <EditorPreviewPane ctx={ctx} />

        <aside
          className={clsx(
            "te-card min-h-0 overflow-y-auto overflow-x-hidden",
            mobilePanel !== "settings" && "hidden lg:block",
            !settingsOpen && "lg:invisible lg:border-0",
            desktopSidebarOpen ? "lg:col-start-3 lg:row-start-1" : "lg:col-start-2 lg:row-start-1",
          )}
          aria-label="Section settings"
        >
          <div key={key} className="te-panel-enter">
            {selectedGlobal && <p className="mx-3 mt-3 rounded-lg bg-[var(--te-accent-soft)] px-3 py-2.5 text-[12px] text-foreground">Shared section: changes show on every page that uses it.</p>}
            <ColorPaletteProvider value={colorPalette}><EditorInspectorPanel ctx={ctx} /></ColorPaletteProvider>
          </div>
        </aside>
      </div>
    </div>
  );
}
