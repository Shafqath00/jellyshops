"use client";

import { MascotLoader } from "@/features/mascot/mascot-loader";
import { useRef, useState } from "react";
import { Copy, Pencil, Trash2 } from "lucide-react";
import type { DesignList, StoreEditorApi } from "../api/client";
import { announceDesignName } from "../active-design-name";

type DesignCopy = DesignList["designs"][number];
type Action = { kind: "list" } | { kind: "duplicate" } | { kind: "open"; copy: DesignCopy } | { kind: "rename"; id: string; name: string } | { kind: "delete"; copy: DesignCopy };

const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted disabled:opacity-50";

function RenameForm({ label, name, busy, onChange, onCancel, onSave }: { label: string; name: string; busy: boolean; onChange(name: string): void; onCancel(): void; onSave(): void }) {
  return <form className="flex min-w-0 flex-1 gap-2" onSubmit={event => { event.preventDefault(); if (name.trim()) onSave(); }}>
    <input aria-label={`New name for ${label}`} value={name} maxLength={80} autoFocus onChange={event => onChange(event.target.value)}
      onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); onCancel(); } }}
      className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-card px-2" />
    <button className={button} disabled={busy || !name.trim()}>Save</button>
  </form>;
}

/** Theme settings > Duplicate design: keep whole copies of the draft (templates, settings, menus, shared sections). */
export function DesignCopies({ api, storeId, generation, disabled, flush }: {
  api: StoreEditorApi; storeId: string; generation: number; disabled: boolean; flush(): Promise<boolean>;
}) {
  const [library, setLibrary] = useState<DesignList>();
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string }>();
  const [opening, setOpening] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const modal = useRef<HTMLDialogElement>(null);
  const iconButton = "inline-flex size-9 items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-50";

  async function run(action: Action) {
    if (lock.current || !api.listDesigns || !api.duplicateDesign || !api.openDesign) return;
    if (action.kind !== "list" && disabled) return;
    setOpening(undefined);
    if (action.kind === "delete" && !window.confirm(`Delete “${action.copy.name}”? This copy can't be brought back. Your published store stays unchanged.`)) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if ((action.kind === "duplicate" || action.kind === "open") && !await flush()) throw new Error("Save your changes before switching designs.");
      if (action.kind === "open") {
        // Prevent edits while switching the complete draft and discard the old editor's undo stack.
        modal.current?.showModal();
        await api.openDesign(storeId, action.copy.id, generation);
        window.location.replace(window.location.pathname);
        return;
      }
      if (action.kind === "duplicate") {
        await api.duplicateDesign(storeId, name.trim(), generation);
        setNotice(`Saved “${name.trim()}”. Open it to edit the copy.`);
        setName("");
      }
      if (action.kind === "rename") {
        await api.renameDesign?.(storeId, action.id, action.name.trim());
        setRenaming(undefined);
        setNotice(`Renamed to “${action.name.trim()}”.`);
      }
      if (action.kind === "delete") {
        await api.deleteDesign?.(storeId, action.copy.id);
        setNotice(`Deleted “${action.copy.name}”.`);
      }
      const next = await api.listDesigns(storeId);
      setLibrary(next);
      announceDesignName(next);
    } catch (reason) {
      modal.current?.close();
      setError(reason instanceof Error ? reason.message : "Could not load designs. Try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const renameButton = (id: string, label: string) => api.renameDesign
    ? <button type="button" className={iconButton} aria-label={`Rename ${label}`} title="Rename" disabled={disabled || busy} onClick={() => setRenaming({ id, name: label })}><Pencil size={14} /></button>
    : null;

  return <details className="te-fold border-b border-[var(--line)]" onToggle={event => {
    if (event.currentTarget.open && !library) void run({ kind: "list" });
  }}>
    <summary className="cursor-pointer px-4 py-3 text-[13px] font-medium">Duplicate design</summary>
    <div className="grid gap-3 px-4 pb-4 text-xs">
      <p className="leading-5 text-muted-foreground">Copy all templates, settings, shared sections, menus and assignments. Products and uploaded files stay shared. Publishing always publishes the design you are editing.</p>
      {library && <>
        <div className="flex items-center gap-2">
          {renaming?.id === "active" ? <RenameForm label={library.activeName} name={renaming.name} busy={busy} onChange={next => setRenaming({ id: "active", name: next })} onCancel={() => setRenaming(undefined)} onSave={() => void run({ kind: "rename", ...renaming })} /> : <>
            <p className="min-w-0 flex-1">Editing <strong className="break-words">{library.activeName}</strong></p>
            {renameButton("active", library.activeName)}
          </>}
        </div>
        <form className="grid gap-2" onSubmit={event => { event.preventDefault(); if (name.trim()) void run({ kind: "duplicate" }); }}>
          <label className="grid gap-1">Copy name<input value={name} required maxLength={80} onChange={event => setName(event.target.value)} className="h-9 min-w-0 rounded-lg border border-border bg-card px-2" /></label>
          <button className={button} disabled={disabled || busy || !name.trim()}><Copy size={14} />Duplicate design</button>
        </form>
        {library.designs.map(copy => <div key={copy.id} className="flex items-center gap-2 border-t border-border pt-3">
          {opening === copy.id ? <div role="group" aria-label="Confirm design switch" className="min-w-0 space-y-2">
            <p className="break-words">Open “{copy.name}” for editing? Your draft will be kept as “{library.activeName}”. Your published store stays unchanged.</p>
            <div className="flex flex-wrap gap-2">
              <button autoFocus type="button" className={button} onClick={() => setOpening(undefined)}>Cancel</button>
              <button type="button" className={button} disabled={disabled || busy} onClick={() => void run({ kind: "open", copy })}>Open for editing</button>
            </div>
          </div> : renaming?.id === copy.id ? <RenameForm label={copy.name} name={renaming.name} busy={busy} onChange={next => setRenaming({ id: copy.id, name: next })} onCancel={() => setRenaming(undefined)} onSave={() => void run({ kind: "rename", ...renaming })} /> : <>
            <div className="min-w-0 flex-1"><p className="break-words font-medium">{copy.name}</p><p className="text-muted-foreground">{copy.templateCount} templates</p></div>
            <button type="button" className={button} aria-label={`Open ${copy.name}`} disabled={disabled || busy} onClick={() => setOpening(copy.id)}>Open</button>
            {renameButton(copy.id, copy.name)}
            {api.deleteDesign && <button type="button" className={iconButton} aria-label={`Delete ${copy.name}`} title="Delete" disabled={disabled || busy} onClick={() => void run({ kind: "delete", copy })}><Trash2 size={14} /></button>}
          </>}
        </div>)}
      </>}
      {notice && <p role="status">{notice}</p>}
      {busy && <MascotLoader label="Loading designs" size={72} />}
      {error && <div role="alert">{error} <button type="button" className="underline" onClick={() => void run({ kind: "list" })}>Refresh list</button></div>}
      <dialog ref={modal} aria-label="Opening design" onCancel={event => event.preventDefault()} className="m-auto rounded-xl bg-card p-5 text-foreground backdrop:bg-black/30"><MascotLoader label="Opening design" className="px-8 pt-8" /></dialog>
    </div>
  </details>;
}
