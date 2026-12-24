"use client";

import { FileDown, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";

interface Asset { id: string; filename: string; sizeBytes: number }
const MAX_BYTES = 50 * 1024 * 1024;
const size = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`;

/**
 * The file shoppers get for a download. It is kept against the saved product, so `prepare` saves the draft first and
 * answers with a problem in plain words when it can't. `onCount` says how many files there are (null = not known).
 */
export function DownloadFile({ productId, error, prepare, onCount, onFocus }: { productId: string | null; error?: string; prepare: () => Promise<string | null>; onCount: (count: number | null) => void; onFocus: () => void }) {
  const { session, activeStore } = useAuth();
  const token = session?.access_token, storeId = activeStore?.id;
  const [files, setFiles] = useState<Asset[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const address = productId && storeId ? `${authApiOrigin()}/api/stores/${encodeURIComponent(storeId)}/digital-products/${encodeURIComponent(productId)}` : null;

  const call = useCallback(async (path = "", init: RequestInit = {}) => {
    const response = await fetch(address + path, { ...init, headers: { Authorization: `Bearer ${token}` } });
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.error?.message ?? "Couldn’t save the file. Try again.");
    return body as { assets?: Asset[] } | null;
  }, [address, token]);
  const load = useCallback(async () => { const assets = (await call())?.assets ?? []; setFiles(assets); onCount(assets.length); }, [call, onCount]);

  useEffect(() => {
    if (!address || !token) return;
    let active = true;
    void call().then((body) => { if (active) { setFiles(body?.assets ?? []); onCount(body?.assets?.length ?? 0); } }, () => { if (active) onCount(null); });
    return () => { active = false; };
  }, [address, token, call, onCount]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setProblem("");
    try { await action(); await load(); }
    catch (caught) { setProblem(caught instanceof Error ? caught.message : "Couldn’t save the file. Try again."); }
    finally { setBusy(false); }
  }
  async function add(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) { setProblem("That file is over 50 MB. Choose a smaller one."); return; }
    await run(async () => {
      const blocked = await prepare();
      if (blocked) throw new Error(blocked);
      const form = new FormData();
      form.append("file", file); form.append("maxDownloads", ""); form.append("expiresAfterDays", "");
      await call("/assets", { method: "POST", body: form });
    });
  }

  const message = problem || (files.length ? "" : error);
  return (
    <div className="ap-field">
      {files.length > 0 && <ul className="ap-files">{files.map((file) => (
        <li key={file.id}><FileDown size={18} aria-hidden="true" /><span>{file.filename}<small>{size(Number(file.sizeBytes))}</small></span>
          <button type="button" className="ap-text-button" disabled={busy} aria-label={`Remove ${file.filename}`} onClick={() => void run(() => call(`/assets/${file.id}`, { method: "DELETE" }))}>Remove</button></li>
      ))}</ul>}
      {productId
        ? <label className="ap-chip ap-file-button">{busy ? <Loader2 size={16} className="ap-spin" aria-hidden="true" /> : <FileDown size={16} aria-hidden="true" />}{busy ? "Saving…" : files.length ? "Add another file" : "Choose the file"}
            <input id="ap-file" type="file" className="ap-sr" disabled={busy} aria-describedby={message ? "ap-file-error" : undefined} onFocus={onFocus} onChange={(event) => { void add(event.target.files?.[0]); event.target.value = ""; }} /></label>
        : <p id="ap-file" tabIndex={-1} className="ap-hint">Add a name and a price first. Then you can choose the file here.</p>}
      {message && <p id="ap-file-error" role="alert" className="ap-error">{message}</p>}
      <p className="ap-hint">Up to 50 MB.</p>
    </div>
  );
}
