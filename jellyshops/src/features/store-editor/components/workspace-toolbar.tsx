"use client";
import type { ReactNode } from "react";
import { ArrowLeft, Layers3, Settings2, Monitor, Smartphone, Tablet, MousePointer2, Undo2, Redo2 } from "lucide-react";
import clsx from "clsx";
import type { EditorViewport } from "../state/types";

/**
 * The editor's top bar, laid out like Shopify's: exit and the two panel tabs (Sections, Theme settings) on the left,
 * the theme and the page being edited in the middle, preview and history tools and Publish on the right.
 */
export function WorkspaceToolbar({ themeName, designName, pagePicker, languagePicker, actions, viewport, inspector, themeSelected, canUndo, canRedo, onBack, onSections, onTheme, onViewport, onInspector, onUndo, onRedo }: {
  themeName: string; /** The open design copy, shown instead of the theme name when known. */ designName?: string; pagePicker: ReactNode; languagePicker?: ReactNode; actions: ReactNode; viewport: EditorViewport; inspector: boolean; themeSelected: boolean; canUndo: boolean; canRedo: boolean;
  onBack(): void; onSections(): void; onTheme(): void; onViewport(value: EditorViewport): void; onInspector(): void; onUndo(): void; onRedo(): void;
}) {
  const icon = "grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-35 disabled:hover:bg-transparent";
  const devices = [["desktop", "Desktop preview", Monitor], ["tablet", "Tablet preview", Tablet], ["mobile", "Mobile preview", Smartphone]] as const;
  return <header className="relative z-40 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-2 text-foreground" aria-label="Theme editor toolbar">
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" aria-label="Back to templates" title="Exit the editor" onClick={onBack} className={icon}><ArrowLeft size={18} /></button>
      <span className="mx-1 h-6 w-px bg-border" aria-hidden="true" />
      <button type="button" aria-label="Sections" title="Sections on this page" aria-pressed={!themeSelected} onClick={onSections} className={clsx(icon, "te-tab hidden sm:grid")}><Layers3 size={18} /></button>
      <button type="button" aria-label="Theme settings" title="Theme settings: colours, fonts and buttons for the whole store" aria-pressed={themeSelected} onClick={onTheme} className={clsx(icon, "te-tab hidden sm:grid")}><Settings2 size={18} /></button>
    </div>
    <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
      <span className="hidden max-w-[160px] truncate rounded-md px-2 text-[13px] font-medium text-muted-foreground xl:inline" title={designName ? `Design: ${designName} (theme: ${themeName})` : "Theme"}>{designName ?? themeName}</span>
      {pagePicker}
    </div>
    <div className="flex shrink-0 items-center gap-1">
      {languagePicker}
      <button type="button" aria-label="Toggle preview inspector" title="Click things in the preview to select them" aria-pressed={inspector} onClick={onInspector} className={clsx(icon, "te-tab hidden sm:grid")}><MousePointer2 size={17} /></button>
      <div className="te-segment" role="group" aria-label="Preview size">
        {devices.map(([value, label, Icon]) => <button key={value} type="button" aria-label={label} title={label} aria-pressed={viewport === value} onClick={() => onViewport(value)} className={clsx("grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring", value === "tablet" && "hidden lg:grid", value === "desktop" && "hidden sm:grid")}><Icon size={16} /></button>)}
      </div>
      <span className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
      <button type="button" aria-label="Undo last editor change" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={onUndo} className={clsx(icon, "hidden sm:grid")}><Undo2 size={17} /></button>
      <button type="button" aria-label="Redo editor change" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={onRedo} className={clsx(icon, "hidden sm:grid")}><Redo2 size={17} /></button>
      {actions}
    </div>
  </header>;
}
