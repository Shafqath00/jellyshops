"use client";

import { ChevronLeft, MousePointerClick, Plus, Settings2, Trash2, X } from "lucide-react";
import { blockLabel, getBlockDefinition } from "@jelly/storefront-registry";
import { GlobalSectionPanel } from "@/features/store-editor/components/global-section-panel";
import { SettingGroups } from "@/features/store-editor/components/inspector/setting-groups";
import { RichTextDocumentEditor } from "@/features/store-editor/components/inspector/rich-text-document-editor";
import { ThemeSettingsPanel } from "@/features/store-editor/components/inspector/theme-settings-panel";
import { DesignCopies } from "../design-copies";
import { ThemeLibraryPanel } from "@/features/store-editor/components/theme-library-panel";
import { ThemeStylesPanel } from "@/features/store-editor/components/theme-styles-panel";
import { applyThemeStyle, listThemeStyles, resolveTheme } from "@jelly/storefront-themes";
import { PublishDiagnostics } from "@/features/store-editor/components/publish-diagnostics";
import { SectionLibrary } from "@/features/store-editor/components/section-library";
import { blockIcon, sectionIcon } from "@/features/store-editor/components/outline-parts";
import { displayName } from "@/features/store-editor/editor-page-helpers";
import { mobileKeys } from "@/features/store-editor/mobile-settings";
import { MobileEditingNote } from "@/features/store-editor/components/mobile-editing-note";
import type { EditorViewContext } from "../../hooks/use-editor-controller";
import { ResetDesignButton } from "@/features/store-editor/components/inspector/reset-design-button";
import { ClickedWordCard, ShopWordsPanel } from "@/features/store-editor/components/shop-words-panel";

/** Add block choices grouped by kind (product blocks first), in their own order inside each group. */
export function blockPickerGroups(types: string[]): Array<[string, string[]]> {
  const groupOf = (type: string) => {
    const sets = getBlockDefinition(type)?.sets ?? [];
    return sets.includes("@product") ? "Product" : sets.includes("@app") ? "Apps" : sets.includes("@content") ? "Content" : "Blocks";
  };
  const order = ["Product", "Blocks", "Content", "Apps"];
  const groups = new Map<string, string[]>();
  for (const type of types) groups.set(groupOf(type), [...(groups.get(groupOf(type)) ?? []), type]);
  return [...groups.entries()].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
}

/** The settings panel on the side: theme settings and saved looks, the section library, the block picker, section and block settings and shared sections. */
export function EditorInspectorPanel({ ctx }: { ctx: EditorViewContext }) {
  const { backendStoreId, api, looks, looksError, looksBusy, dynamicSources, catalog, themeCatalog, themeConfiguration, selection, setSelection, activeGlobalId, setMobilePanel, diagnostics, libraryRegion, setLibraryRegion, blockPickerSectionId, setBlockPickerSectionId, blockPickerParentId, setBlockPickerParentId, activeTemplate, presetOptions, globalOptions, selectedGlobal, localSection, selectedLocation, selectedBlock, selectedElement, selectedChildOptions, sectionDefinition, baseControls, responsiveView, selectedControls, selectedSettings, builtInSections, blockPickerSection, blockPickerDefinition, blockPickerTypes, selectedTheme, persistThemeSetting, saveThemeLook, renameThemeLook, deleteThemeLook, insertPreset, saveToLibrary, deletePreset, insertBuiltIn, addBlock, removeSelectedSection, insertGlobal, makeGlobal, detachGlobal, updateSelectedSetting, updateSelectedSettings, resetSelectedDesign, saveRichTextDocument, openDiagnostic } = ctx;
  return (
    <>
      {ctx.clickedWords.length > 0 && selection?.kind !== "theme" && !libraryRegion && !blockPickerSection && (
        <ClickedWordCard keys={ctx.clickedWords} words={themeConfiguration?.settings.words} language={ctx.activeLanguage}
          onChange={(words) => { void persistThemeSetting("words", words); }}
          onShowAll={() => { ctx.setShopWordsOpen(true); setSelection({ kind: "theme" }); setMobilePanel("settings"); }} />
      )}
      {selection?.kind === "theme" && !libraryRegion && (
        <>
        <div className="sticky top-0 z-10 flex min-h-[52px] items-center gap-2 border-b border-[var(--line)] bg-card px-3 py-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--te-accent-soft)] text-[var(--te-accent)]"><Settings2 size={16} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[14px] font-semibold text-foreground">Theme settings</h2>
            <p className="truncate text-[11px] text-[var(--ink-soft)]">Colours, fonts and buttons for the whole store</p>
          </div>
          <button type="button" aria-label="Close theme settings" title="Close" onClick={() => setSelection(null)} className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--ink-soft)] transition-colors hover:bg-muted hover:text-foreground"><X size={17} /></button>
        </div>
        <details className="te-fold border-b border-[var(--line)]">
          <summary className="cursor-pointer px-4 py-3 text-[13px] font-medium">Ready-made styles</summary>
        <ThemeStylesPanel
          styles={listThemeStyles(themeConfiguration?.themeId)}
          settings={themeConfiguration ? resolveTheme(themeConfiguration.themeId, themeConfiguration.settings, themeConfiguration.themeVersion).settings : {}}
          busy={looksBusy}
          onApply={(style) => { void persistThemeSetting("", applyThemeStyle(themeConfiguration?.settings ?? {}, style)); }}
        />
        </details>
        {ctx.workspace && api.listDesigns && <DesignCopies key={backendStoreId} api={api} storeId={backendStoreId}
          generation={ctx.workspace.generation} disabled={ctx.isPublishing || ctx.isConverting || ctx.saveState !== "saved"}
          flush={() => ctx.saveQueueRef.current?.flush() ?? Promise.resolve(false)} />}
        <ThemeSettingsPanel
          schema={selectedTheme?.settingsSchema ?? []}
          settings={themeConfiguration?.settings ?? {}}
          saving={false}
          upload={(file, onProgress) => api.uploadMedia(backendStoreId, file, onProgress)}
          onChange={(path, value) => { void persistThemeSetting(path, value); }}
          bare
        />
        <details className="te-fold border-b border-[var(--line)]" open={ctx.shopWordsOpen} onToggle={(event) => ctx.setShopWordsOpen(event.currentTarget.open)}>
          <summary className="cursor-pointer px-4 py-3 text-[13px] font-medium">Shop words</summary>
          {ctx.shopWordsOpen && <ShopWordsPanel words={themeConfiguration?.settings.words} language={ctx.activeLanguage} languageName={ctx.activeLanguageName} onChange={(words) => { void persistThemeSetting("words", words); }} />}
        </details>
        <details className="te-fold border-b border-[var(--line)]">
          <summary className="cursor-pointer px-4 py-3 text-[13px] font-medium">Saved looks</summary>
        <ThemeLibraryPanel
          looks={looks}
          currentThemeName={selectedTheme?.name ?? "Current theme"}
          themeName={(themeId) => themeCatalog.find((theme) => theme.id === themeId)?.name ?? themeId}
          busy={looksBusy}
          error={looksError}
          onSave={(name) => { void saveThemeLook(name); }}
          onApply={(look) => { void persistThemeSetting("", undefined, false, look); }}
          onRename={(look, name) => { void renameThemeLook(look, name); }}
          onDelete={(look) => { void deleteThemeLook(look); }}
        />
        </details>
        </>
      )}

      {diagnostics.length > 0 && (
        <div className="border-b border-[var(--line)] p-3">
          <PublishDiagnostics diagnostics={diagnostics} onOpen={openDiagnostic} />
        </div>
      )}

      {libraryRegion && (
        <>
          <div className="flex h-14 items-center gap-2 border-b border-[var(--line)] px-3">
            <button
              type="button"
              aria-label="Back to sections"
              onClick={() => { setLibraryRegion(undefined); ctx.setLibraryPreviewId(undefined); setMobilePanel("sections"); }}
              className="grid size-8 place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--paper)]"
            >
              <ChevronLeft size={16} />
            </button>
            <div>
              <p className="text-[12px] text-[var(--ink-soft)]">{displayName(libraryRegion)}</p>
              <h2 className="text-[13px] font-semibold">Add section</h2>
            </div>
          </div>
          <SectionLibrary
            presets={presetOptions}
            builtIns={builtInSections}
            onInsertPreset={(section) => { void insertPreset(section); setLibraryRegion(undefined); }}
            onInsertBuiltIn={(sectionType) => { void insertBuiltIn(sectionType); }}
            onDeletePreset={(presetId) => { void deletePreset(presetId); }}
            onPreview={ctx.setLibraryPreviewId}
          />
          {globalOptions.length > 0 && (
            <div className="border-t border-[var(--line)]">
              <h3 className="px-4 pt-3 text-[11px] font-semibold text-[var(--ink-soft)]">Shared sections</h3>
              <GlobalSectionPanel
                globalSections={globalOptions}
                onMakeGlobal={() => {}}
                onInsertGlobal={(globalId) => { void insertGlobal(globalId); setLibraryRegion(undefined); }}
                onDetachGlobal={() => {}}
              />
            </div>
          )}
        </>
      )}

      {blockPickerSection && blockPickerDefinition && !libraryRegion && (
        <>
          <div className="flex h-14 items-center gap-2 border-b border-[var(--line)] px-3">
            <button
              type="button"
              aria-label="Back to section settings"
              onClick={() => { setBlockPickerSectionId(undefined); setBlockPickerParentId(undefined); setMobilePanel("settings"); }}
              className="grid size-8 place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--paper)]"
            >
              <ChevronLeft size={16} />
            </button>
            <div>
              <p className="text-[12px] text-[var(--ink-soft)]">{displayName(blockPickerSection.type, ctx.themeConfiguration?.themeVersion)}</p>
              <h2 className="text-[13px] font-semibold">{blockPickerParentId ? "Add block to group" : "Add block"}</h2>
            </div>
          </div>
          <div className="space-y-1 p-3">
            {blockPickerGroups(blockPickerTypes).map(([group, types], index, groups) => (
              <div key={group} className={index > 0 ? "pt-3" : undefined}>
                {groups.length > 1 && <h3 className="mb-1 px-3 text-[11px] font-semibold text-[var(--ink-soft)]">{group}</h3>}
                {types.map((blockType) => (
                  <button
                    key={blockType}
                    type="button"
                    onClick={() => { void addBlock(blockType); }}
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] font-medium hover:bg-[var(--paper)]"
                  >
                    <span className="grid size-8 place-items-center rounded-lg border border-[var(--line)] text-[var(--ink)]">
                      {(() => { const Glyph = blockIcon(blockType); return <Glyph size={15} aria-hidden="true" />; })()}
                    </span>
                    {blockLabel(blockType)}
                  </button>
                ))}
              </div>
            ))}
            {blockPickerTypes.length === 0 && (
              <p className="py-8 text-center text-[12px] text-[var(--ink-soft)]">{ctx.pickerFull ? "This area is full. Remove a block to make room." : "This section does not support content blocks."}</p>
            )}
          </div>
        </>
      )}

      {localSection && !libraryRegion && !blockPickerSectionId && (
        <>
          {(() => {
            const region = selection && selection.kind !== "theme" ? selection.region : "template";
            const atSection = !selectedBlock && !selectedElement;
            const backLabel = selectedElement && selectedBlock ? "Back to block settings" : selectedLocation?.parent ? "Back to group" : selectedBlock || selectedElement ? "Back to section settings" : "Back to sections";
            const goBack = () => {
              if (selectedElement) { setSelection(selectedBlock ? { kind: "block", region, sectionId: localSection.id, blockId: selectedBlock.id } : { kind: "section", region, sectionId: localSection.id }); return; }
              setSelection(selectedLocation?.parent
                ? { kind: "block", region, sectionId: localSection.id, blockId: selectedLocation.parent.id }
                : selectedBlock ? { kind: "section", region, sectionId: localSection.id } : null);
              if (!selectedBlock) setMobilePanel("sections");
            };
            const Glyph = selectedBlock && localSection.type !== "rich-text" ? blockIcon(selectedBlock.type) : sectionIcon(localSection.type);
            const sectionName = displayName(localSection.type, ctx.themeConfiguration?.themeVersion);
            return (
              <div className="sticky top-0 z-10 flex min-h-[52px] items-center gap-2 border-b border-[var(--line)] bg-card px-3 py-2">
                {!atSection && <button type="button" aria-label={backLabel} title={backLabel} onClick={goBack} className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--ink-soft)] transition-colors hover:bg-muted hover:text-foreground"><ChevronLeft size={17} /></button>}
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--te-accent-soft)] text-[var(--te-accent)]"><Glyph size={16} aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  {!atSection && localSection.type !== "rich-text" && (
                    <nav aria-label="You are editing" className="flex min-w-0 items-center gap-1 text-[11px] text-[var(--ink-soft)]">
                      <button type="button" className="truncate underline-offset-2 hover:text-[var(--ink)] hover:underline" onClick={() => setSelection({ kind: "section", region, sectionId: localSection.id })}>{sectionName}</button>
                      {selectedElement && selectedBlock && <><span aria-hidden="true">›</span><button type="button" className="truncate underline-offset-2 hover:text-[var(--ink)] hover:underline" onClick={() => setSelection({ kind: "block", region, sectionId: localSection.id, blockId: selectedBlock.id })}>{blockLabel(selectedBlock.type)}</button></>}
                    </nav>
                  )}
                  {atSection && <nav aria-label="You are editing" className="sr-only"><span>{activeTemplate.name}</span></nav>}
                  <h2 className="truncate text-[14px] font-semibold text-foreground">
                    {selectedElement ? selectedElement.label : localSection.type === "rich-text" || !selectedBlock ? sectionName : blockLabel(selectedBlock.type)}
                  </h2>
                </div>
                {atSection && <button type="button" aria-label={backLabel} title="Close" onClick={goBack} className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--ink-soft)] transition-colors hover:bg-muted hover:text-foreground"><X size={17} /></button>}
              </div>
            );
          })()}

          <div className="border-b border-[var(--line)] px-4 py-4">
            {responsiveView !== "desktop" && localSection.type !== "rich-text" && <MobileEditingNote device={responsiveView} phoneSettings={mobileKeys(baseControls).size} />}
            {selectedElement?.kind === "product-card" && (
              <div className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3 text-[12px] text-[var(--ink-soft)]">
                <p>The card design (corners, shadow, badges, what each card shows) is the same in every product list.</p>
                <button type="button" onClick={() => setSelection({ kind: "theme" })} className="mt-2 font-semibold text-[var(--ink)] underline underline-offset-2">Edit product card design</button>
              </div>
            )}
            {localSection.type === "rich-text" && !selectedElement ? (
              <RichTextDocumentEditor
                key={`${activeTemplate.id}:${localSection.id}`}
                section={localSection}
                onSave={saveRichTextDocument}
              />
            ) : selectedControls.length > 0 ? (
              <SettingGroups
                controls={selectedControls}
                settings={selectedSettings}
                catalog={catalog}
                upload={(file, onProgress) => api.uploadMedia(backendStoreId, file, onProgress)}
                dynamicSources={dynamicSources}
                onChange={(key, nextValue) => { void updateSelectedSetting(key, nextValue); }}
                onPatch={(patch) => { void updateSelectedSettings(patch); }}
              />
            ) : (
              <p className="py-8 text-center text-[12px] text-[var(--ink-soft)]">This item has no additional settings.</p>
            )}
          </div>

          {selectedGlobal && selectedBlock && !selectedElement && <div className="flex flex-wrap gap-2 p-3">
            {(["move-up", "move-down"] as const).map(action => <button type="button" key={action}
              className="rounded-lg border border-border px-3 py-2 text-xs hover:bg-muted"
              onClick={() => void ctx.runActionOn({ sectionId: selectedGlobal.id, blockId: selectedBlock.id }, action)}>
              {action === "move-up" ? "Move up" : "Move down"}
            </button>)}
          </div>}
          {selectedBlock && !selectedElement && selectedChildOptions.types.length > 0 && (
            <div className="border-b border-[var(--line)] p-3">
              <button
                type="button"
                disabled={selectedChildOptions.full}
                onClick={() => { setBlockPickerParentId(selectedBlock.id); setBlockPickerSectionId(localSection.id); }}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--paper-deep)] disabled:opacity-50"
              >
                <Plus size={15} /> {selectedChildOptions.full ? "This group is full" : "Add block to group"}
              </button>
            </div>
          )}
          {!selectedBlock && localSection.type !== "rich-text" && sectionDefinition && sectionDefinition.allowedBlockTypes.length > 0 && (
            <div className="border-b border-[var(--line)] p-3">
              <button
                type="button"
                onClick={() => { setBlockPickerParentId(undefined); setBlockPickerSectionId(localSection.id); }}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--paper-deep)]"
              >
                <Plus size={15} /> Add block
              </button>
            </div>
          )}
          {!selectedBlock && !selectedElement && (
            <div className="space-y-1 p-3">
              <details>
                <summary className="flex min-h-10 cursor-pointer items-center rounded-xl px-3 text-[13px] font-medium hover:bg-[var(--paper)]">{selectedGlobal ? "Shared section" : "Reuse this section"}</summary>
                <GlobalSectionPanel
                  globalSections={globalOptions}
                  localSection={selectedGlobal ? undefined : localSection}
                  attachedGlobalId={activeGlobalId}
                  onMakeGlobal={(section) => { void makeGlobal(section); }}
                  onInsertGlobal={(globalId) => { void insertGlobal(globalId); }}
                  onDetachGlobal={(section) => { void detachGlobal(section); }}
                  onSaveToLibrary={(section, name) => { void saveToLibrary(section, name); }}
                  suggestedName={displayName(localSection.type, ctx.themeConfiguration?.themeVersion)}
                />
              </details>
              {selection?.kind === "section" && <ResetDesignButton onReset={() => { void resetSelectedDesign(); }} />}
            </div>
          )}
          {!selectedBlock && !selectedElement && !selectedGlobal && (
            <div className="border-t border-[var(--line)] p-3">
              <button type="button" aria-label="Remove section" onClick={() => { void removeSelectedSection(); }} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl text-[13px] font-semibold text-[var(--destructive)] hover:bg-[var(--paper-deep)]">
                <Trash2 size={15} aria-hidden="true" /> Remove section
              </button>
            </div>
          )}
        </>
      )}

      {!localSection && selection?.kind !== "theme" && !libraryRegion && !blockPickerSectionId && (
        <div className="px-6 py-12 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[var(--jk-tone-lime-bg)] text-[var(--jk-tone-lime-fg)]"><MousePointerClick size={24} aria-hidden="true" /></span>
          <p className="mt-4 text-[15px] font-semibold">Select a section to edit</p>
          <p className="mx-auto mt-1 max-w-[240px] text-[13px] leading-5 text-[var(--ink-soft)]">Click anything in the preview, or pick a section in the list on the left. Its settings open here.</p>
          <div className="mt-5 flex flex-col items-center gap-2">
            <button type="button" onClick={() => { setLibraryRegion("template"); setMobilePanel("settings"); }} className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--jk-accent)] px-4 text-[13px] font-semibold text-[var(--jk-accent-text)]"><Plus size={15} aria-hidden="true" /> Add section</button>
            <button type="button" onClick={() => setSelection({ kind: "theme" })} className="inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--paper)]">Theme settings: colours and fonts</button>
          </div>
        </div>
      )}

    </>
  );
}
