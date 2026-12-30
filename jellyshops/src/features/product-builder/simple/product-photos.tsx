"use client";

import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import type { MediaRecord } from "@/features/store-editor/api/types";
import type { ProductMediaLike } from "@jelly/storefront-schema";

const SLOTS = ["Front", "Close up", "In use"];
const MAX_PHOTOS = 30;
type Upload = { id: number; file: File; preview: string; progress: number; error?: string };

type Props = {
  media: ProductMediaLike[];
  onAdd: (photo: MediaRecord) => void;
  onChange: (media: ProductMediaLike[]) => void;
  onUpload?: (file: File, progress: (percent: number) => void) => Promise<MediaRecord>;
  onBusy: (busy: boolean) => void;
  onFailed: () => void;
  onFocus: () => void;
};

/** Three named places for photos. More are welcome, but three is what the page asks for. */
export function ProductPhotos({ media, onAdd, onChange, onUpload, onBusy, onFailed, onFocus }: Props) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [problem, setProblem] = useState("");
  const [dropping, setDropping] = useState(false);
  const serial = useRef(0);
  const running = useRef(0);
  const patch = (id: number, change: Partial<Upload>) => setUploads((all) => all.map((item) => item.id === id ? { ...item, ...change } : item));
  const drop = (upload: Upload) => { if (upload.preview) URL.revokeObjectURL(upload.preview); setUploads((all) => all.filter((item) => item.id !== upload.id)); };

  async function send(upload: Upload) {
    if (!onUpload) return;
    patch(upload.id, { error: undefined, progress: 0 });
    try {
      onAdd(await onUpload(upload.file, (progress) => patch(upload.id, { progress })));
      drop(upload);
    } catch (caught) {
      patch(upload.id, { error: caught instanceof Error ? caught.message : "It didn’t upload." });
      onFailed();
    }
  }
  /** One after another, so photos land in the order they were chosen. */
  async function sendAll(items: Upload[]) {
    running.current += 1; onBusy(true);
    try { for (const item of items) await send(item); }
    finally { running.current -= 1; onBusy(running.current > 0); }
  }
  function choose(files: FileList | null) {
    const chosen = Array.from(files ?? []);
    const images = chosen.filter((file) => file.type.startsWith("image/"));
    const room = images.slice(0, Math.max(0, MAX_PHOTOS - media.length - uploads.length));
    setProblem(images.length < chosen.length ? "Only photos can go here. The other files were left out." : room.length < images.length ? `A product can have ${MAX_PHOTOS} photos. The rest were left out.` : "");
    if (!room.length || !onUpload) return;
    const items = room.map((file) => ({ id: ++serial.current, file, preview: typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : "", progress: 0 }));
    setUploads((all) => [...all, ...items]);
    void sendAll(items);
  }

  const used = media.length + uploads.length;
  const empty = used < SLOTS.length ? SLOTS.length - used : used < MAX_PHOTOS ? 1 : 0;
  const caption = (index: number) => SLOTS[index] ?? `Photo ${index + 1}`;
  return (
    <>
      <ul className={`ap-photos ${dropping ? "is-dropping" : ""}`} aria-label="Photos"
        onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); setDropping(true); } }}
        onDragLeave={() => setDropping(false)}
        onDrop={(event) => { if (!event.dataTransfer.files.length) return; event.preventDefault(); setDropping(false); choose(event.dataTransfer.files); }}>
        {media.map((photo, index) => (
          <li key={photo.id}>
            <span className="ap-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt={photo.altText || `Photo ${index + 1}`} />
              <button type="button" className="ap-photo-remove" aria-label={`Remove photo: ${caption(index)}`} onClick={() => onChange(media.filter((item) => item.id !== photo.id))}><X size={16} aria-hidden="true" /></button>
            </span>
            <span className="ap-photo-caption">{caption(index)}{index > 0 && <button type="button" className="ap-text-button" aria-label={`Show first: ${caption(index)}`} onClick={() => onChange([photo, ...media.filter((item) => item.id !== photo.id)])}>Show first</button>}</span>
          </li>
        ))}
        {uploads.map((upload) => (
          <li key={`upload-${upload.id}`}>
            <span className="ap-photo is-loading">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {upload.preview && <img src={upload.preview} alt="" />}
              {!upload.error && <progress max={100} value={upload.progress} aria-label={`Adding ${upload.file.name}`} />}
              {upload.error && <button type="button" className="ap-photo-remove" aria-label={`Leave out ${upload.file.name}`} onClick={() => drop(upload)}><X size={16} aria-hidden="true" /></button>}
            </span>
            {upload.error
              ? <span className="ap-photo-caption ap-error" role="alert">{upload.error}<button type="button" className="ap-text-button" onClick={() => void sendAll([upload])}>Try again</button></span>
              : <span className="ap-photo-caption">Adding…</span>}
          </li>
        ))}
        {Array.from({ length: empty }, (_, position) => {
          const index = used + position;
          return (
            <li key={`slot-${index}`}>
              <label className="ap-photo is-empty"><ImagePlus size={24} aria-hidden="true" />
                <input type="file" accept="image/*" multiple className="ap-sr" disabled={!onUpload} aria-label={`Add photo: ${index < SLOTS.length ? SLOTS[index] : "one more"}`} onFocus={onFocus} onChange={(event) => { choose(event.target.files); event.target.value = ""; }} /></label>
              <span className="ap-photo-caption" aria-hidden="true">{index < SLOTS.length ? SLOTS[index] : "Add another"}</span>
            </li>
          );
        })}
      </ul>
      {problem && <p role="alert" className="ap-error">{problem}</p>}
    </>
  );
}
