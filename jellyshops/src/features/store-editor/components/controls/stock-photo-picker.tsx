"use client";

import { MascotLoader } from "@/features/mascot/mascot-loader";
import { useCallback, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Images, Loader2, Search } from "lucide-react";
import { Button } from "@/components/admin";
import { authApiOrigin, useOptionalAuth } from "@/features/auth/providers/auth-provider";
import type { MediaRecord } from "../../api/types";

interface StockPhoto { id: string; alt: string; thumbnailUrl: string; photographer: string }
interface Page { available: boolean; photos: StockPhoto[]; hasMore: boolean }
export interface ChosenStockPhoto { media: MediaRecord; credit: { photographer: string; alt: string } }

async function readError(response: Response, fallback: string) {
  const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
  return body.error?.message ?? fallback;
}

/**
 * "Choose from free photos" beside Upload in an image field. Searches Pexels through our server (the key never
 * reaches the browser) and saves the chosen photo into the shop's files, so it is an ordinary upload from then on.
 * Draws nothing when signed out or when the server has no key.
 */
export function StockPhotoPicker({ onChosen, disabled }: { onChosen(photo: ChosenStockPhoto): void; disabled?: boolean }) {
  const auth = useOptionalAuth();
  const storeId = auth?.activeStore?.id, token = auth?.session?.access_token;
  const base = storeId ? `${authApiOrigin()}/api/stores/${encodeURIComponent(storeId)}/stock-photos` : "";
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [query, setQuery] = useState("");
  const [photos, setPhotos] = useState<StockPhoto[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState("");
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const latest = useRef(0);

  const load = useCallback(async (words: string, number: number, append: boolean) => {
    if (!base || !token) return;
    const mine = ++latest.current;
    setLoading(true); setError("");
    try {
      const response = await fetch(`${base}?q=${encodeURIComponent(words)}&page=${number}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error(await readError(response, "Free photos could not load. Try again."));
      const result = await response.json() as Page;
      if (mine !== latest.current) return;
      setAvailable(result.available);
      setPhotos((current) => append ? [...current, ...result.photos] : result.photos);
      setHasMore(result.hasMore); setPage(number);
    } catch (failure) {
      if (mine === latest.current) setError(failure instanceof Error ? failure.message : "Free photos could not load. Try again.");
    } finally { if (mine === latest.current) setLoading(false); }
  }, [base, token]);

  const changeOpen = (next: boolean) => { setOpen(next); if (next && available === null) void load("", 1, false); };
  if (!base || !token) return null;
  if (available === false && !open) return null;

  async function choose(photo: StockPhoto) {
    setImporting(photo.id); setError("");
    try {
      const response = await fetch(`${base}/import`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ id: photo.id }) });
      if (!response.ok) throw new Error(await readError(response, "That photo could not be added. Try another."));
      const body = await response.json() as { media: MediaRecord; credit: { photographer: string; alt: string } };
      onChosen(body); setOpen(false);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "That photo could not be added. Try another."); }
    finally { setImporting(""); }
  }

  function renderButton() {
    return <DialogPrimitive.Root open={open} onOpenChange={changeOpen}>
      <DialogPrimitive.Trigger asChild>
        <button type="button" disabled={disabled} className="jk-button jk-stock-open"><Images size={14} aria-hidden="true" />Choose from free photos</button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="jk-overlay" />
        <DialogPrimitive.Content className="jk-dialog jk-stock-dialog" aria-describedby={undefined}>
          <DialogPrimitive.Title className="jk-dialog-title">Free photos</DialogPrimitive.Title>
          <div className="jk-dialog-body">
            <form role="search" className="jk-stock-search" onSubmit={(event) => { event.preventDefault(); void load(query, 1, false); }}>
              <Search size={15} aria-hidden="true" />
              <input type="search" aria-label="Search free photos" placeholder="Search, like “bedroom” or “fabric”" value={query} onChange={(event) => setQuery(event.target.value)} />
              <Button type="submit" variant="primary" size="small">Search</Button>
            </form>
            {error && <p className="jk-field-error" role="alert">{error}</p>}
            {available === false && <p className="jk-muted">Free photos are not switched on yet. Upload your own photo for now.</p>}
            <ul className="jk-stock-grid" aria-busy={loading || Boolean(importing)}>
              {photos.map((photo) => <li key={photo.id}>
                <button type="button" disabled={Boolean(importing)} onClick={() => void choose(photo)} aria-label={`Use photo by ${photo.photographer}${photo.alt ? `: ${photo.alt}` : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.thumbnailUrl} alt="" loading="lazy" />
                  {importing === photo.id && <span className="jk-stock-busy"><Loader2 size={18} className="animate-spin" aria-hidden="true" /></span>}
                </button>
              </li>)}
            </ul>
            {loading && <MascotLoader label="Loading photos" size={84} />}
            {!loading && available && photos.length === 0 && !error && <p className="jk-muted">No photos found. Try another word.</p>}
            {hasMore && !loading && <Button onClick={() => void load(query, page + 1, true)}>Show more</Button>}
            <p className="jk-hint">Photos from <a href="https://www.pexels.com" target="_blank" rel="noreferrer">Pexels</a>, free to use in your shop. The photo is copied to your files.</p>
          </div>
          <div className="jk-dialog-footer"><DialogPrimitive.Close asChild><button type="button" className="jk-button">Close</button></DialogPrimitive.Close></div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>;
  }
  return renderButton();
}
