"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ImageIcon } from "lucide-react";
import Link from "@/features/admin/admin-routing";
import { AdminPage, Banner, Button, Card, Field, Picker, SkeletonBlock, buttonClass } from "@/components/admin";
import "./make-it-yours.css";
import { LayoutUpgradePanel } from "@/features/theme-upgrade/layout-upgrade-panel";
import type { BrandSlotValue, KitSlot } from "@jelly/storefront-schema";
import { useAuth, authApiOrigin } from "@/features/auth/providers/auth-provider";
import { useContentApi } from "@/features/content-admin/shared";
import type { MediaRecord } from "@/features/store-editor/api/types";
import { LIVE_PREVIEW_MESSAGE } from "@/features/theme-preview/live-preview-links";
import { BrandKitRequestError, useBrandKitApi, type BrandKitApi, type BrandKitState } from "./api";
import { answersToSave, listBoxes, previewValues, requiredLeft, sameAnswers, shapeAdvice, slotProblem, stepLabel, type Draft } from "./wizard-state";

const SAVE_DELAY_MS = 1200;

/** "Make it yours": the template's few questions, one at a time, with the shop drawn beside them. */
export function MakeItYours() {
  const { activeStore } = useAuth();
  return <MakeItYoursScreen key={activeStore?.id ?? "loading"} />;
}

function MakeItYoursScreen() {
  const api = useBrandKitApi();
  const { activeStore, session } = useAuth();
  const { listImages, media } = useContentApi();
  const [state, setState] = useState<BrandKitState | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [step, setStep] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "failed">("saved");
  const [saveError, setSaveError] = useState("");
  const [files, setFiles] = useState<MediaRecord[]>([]);
  const revision = useRef(0);
  const saved = useRef<Draft>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!api) return;
    let active = true;
    void api.get().then((next) => {
      if (!active) return;
      revision.current = next.revision;
      saved.current = next.document.slots as Draft;
      setDraft(next.document.slots as Draft);
      setState(next);
    }).catch((reason: unknown) => { if (active) setLoadError(reason instanceof Error ? reason.message : "We couldn't load this page."); });
    return () => { active = false; };
  }, [api]);
  useEffect(() => { void listImages?.().then(setFiles).catch(() => undefined); }, [listImages]);

  const slots = useMemo(() => state?.kit?.slots ?? [], [state]);

  const save = useCallback(async (next: Draft, client: BrandKitApi) => {
    if (sameAnswers(next, saved.current)) { setSaveState("saved"); return; }
    setSaveState("saving");
    try {
      const result = await client.save(revision.current, answersToSave(next));
      revision.current = result.revision;
      saved.current = next;
      setSaveError("");
      setSaveState("saved");
    } catch (reason) {
      setSaveError(reason instanceof BrandKitRequestError && reason.status === 409 ? "This was changed in another window. Reload the page to see the latest." : reason instanceof Error ? reason.message : "We couldn't save that.");
      setSaveState("failed");
    }
  }, []);

  function change(id: string, value: BrandSlotValue) {
    const next = { ...draft, [id]: value };
    setDraft(next);
    setSaveState("saving");
    clearTimeout(timer.current);
    if (api) timer.current = setTimeout(() => void save(next, api), SAVE_DELAY_MS);
  }
  // Leaving a step (or the page) saves at once.
  function go(to: number) {
    clearTimeout(timer.current);
    if (api) void save(draft, api);
    setStep(to);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  const photoUrl = useCallback((id: string) => {
    const url = files.find((file) => file.id === id)?.url;
    return url?.startsWith("/api/") ? `${authApiOrigin()}${url}` : url;
  }, [files]);
  const preview = useMemo(() => previewValues(slots, draft, photoUrl), [slots, draft, photoUrl]);

  if (loadError) return <AdminPage title="Make it yours" width="narrow"><Banner tone="critical" title="We couldn't open this page">{loadError}</Banner></AdminPage>;
  if (!state) return <AdminPage title="Make it yours" width="narrow"><Card><SkeletonBlock height={24} width="60%" /><SkeletonBlock height={80} /></Card></AdminPage>;
  if (!state.available) return <AdminPage title="Make it yours" width="narrow"><Banner tone="warning" title="Not ready yet">This part of your store is still being set up. Please try again later.</Banner></AdminPage>;
  if (!state.kit || !slots.length) return (
    <AdminPage title="Make it yours" width="narrow">
      <Card><p>Your current design doesn&apos;t have a guided setup yet. You can still change every word and photo in the designer.</p>
        <p><Link href="/admin/online-store/editor" className={buttonClass("primary")}>Open the designer</Link></p></Card>
    </AdminPage>
  );

  const done = step >= slots.length;
  const slot = slots[Math.min(step, slots.length - 1)];
  const left = requiredLeft(slots, draft);
  return (
    <AdminPage title="Make it yours" description="A few answers and your shop looks like yours. Everything saves as you go.">
      {activeStore?.id && session?.access_token && <LayoutUpgradePanel kitOnly storeId={activeStore.id} token={session.access_token} />}
      <div className="jk-miy">
        <div className="jk-miy-form">
          {done
            ? <Finish left={left} onBack={() => go(slots.length - 1)} onJump={(id) => go(slots.findIndex((item) => item.id === id))} />
            : <Card>
              <div className="jk-stack-sm">
                <p className="jk-miy-step">{stepLabel(step, slots.length)}</p>
                <progress className="jk-miy-progress" value={step + 1} max={slots.length} aria-label={stepLabel(step, slots.length)} />
                <SlotInput key={slot.id} slot={slot} value={draft[slot.id]} onChange={(value) => change(slot.id, value)} files={files} photoUrl={photoUrl}
                  listImages={listImages} upload={media?.upload ? async (file) => { const item = await media.upload!(file); setFiles((all) => [{ id: item.id, url: item.url, originalName: item.name ?? "", width: item.width ?? 0, height: item.height ?? 0, mimeType: "image/*", storeId: "", byteSize: 0, referenced: false, createdAt: "" }, ...all]); return item.id; } : undefined} />
                <div className="jk-miy-actions">
                  <Button variant="quiet" onClick={() => go(step - 1)} disabled={step === 0}>Back</Button>
                  <Button variant="primary" onClick={() => go(step + 1)}>{step === slots.length - 1 ? "Finish" : slot.required || draft[slot.id] ? "Next" : "Skip for now"}</Button>
                </div>
                <p className="jk-miy-saved" role="status">{saveState === "saving" ? "Saving…" : saveState === "failed" ? <span className="jk-miy-failed">{saveError}</span> : "Saved"}</p>
              </div>
            </Card>}
        </div>
        <Preview themeId={state.themeId} name={activeStore?.name} values={preview} />
      </div>
    </AdminPage>
  );
}

function Finish({ left, onBack, onJump }: { left: KitSlot[]; onBack: () => void; onJump: (id: string) => void }) {
  return (
    <Card>
      <div className="jk-stack-sm">
        <h2 className="jk-subheading">{left.length ? "Almost there" : "Your shop looks like yours"}</h2>
        {left.length > 0 && <Banner tone="warning" title="Still needed before you go live">
          <ul className="jk-miy-left">{left.map((slot) => <li key={slot.id}><button type="button" className="jk-link-button" onClick={() => onJump(slot.id)}>{slot.label}</button></li>)}</ul>
        </Banner>}
        <p>Next, add the products you sell. The sample ones can stay until you&apos;re ready to replace them.</p>
        <div className="jk-miy-actions">
          <Button variant="quiet" onClick={onBack}>Back</Button>
          <Link href="/admin/products/new" className={buttonClass("primary")}>Add your first product</Link>
        </div>
        <p className="jk-muted">Want to change the layout? <Link href="/admin/online-store/editor">Open the designer</Link>. You never have to.</p>
      </div>
    </Card>
  );
}

function SlotInput({ slot, value, onChange, files, photoUrl, listImages, upload }: {
  slot: KitSlot; value: BrandSlotValue | undefined; onChange: (value: BrandSlotValue) => void; files: MediaRecord[];
  photoUrl: (id: string) => string | undefined; listImages?: () => Promise<MediaRecord[]>; upload?: (file: File) => Promise<string>;
}) {
  const id = `slot-${slot.id}`;
  const problem = slotProblem(slot, value);
  const example = Array.isArray(slot.example) ? slot.example.join(" · ") : slot.example;
  const hint = <>{slot.help}{slot.help && example ? " " : ""}{example && <span className="jk-miy-example">For example: {example}</span>}</>;
  if (slot.kind === "list") {
    const boxes = listBoxes(slot);
    const list = Array.isArray(value) ? value : [];
    return (
      <fieldset className="jk-miy-fieldset">
        <legend className="jk-subheading">{slot.label}{slot.required ? " *" : ""}</legend>
        <p className="jk-muted">{hint}</p>
        {Array.from({ length: boxes }, (_, index) => (
          <Field key={index} id={`${id}-${index}`} label={`Reason ${index + 1}`} error={index === 0 ? problem : undefined}>
            <input id={`${id}-${index}`} value={list[index] ?? ""} maxLength={200}
              onChange={(event) => { const next = Array.from({ length: boxes }, (_, place) => list[place] ?? ""); next[index] = event.target.value; onChange(next); }} />
          </Field>
        ))}
      </fieldset>
    );
  }
  if (slot.kind === "photo") {
    return <PhotoInput slot={slot} value={typeof value === "object" && !Array.isArray(value) ? value : undefined} onChange={onChange} files={files} photoUrl={photoUrl} listImages={listImages} upload={upload} hint={hint} />;
  }
  const text = typeof value === "string" ? value : "";
  const limit = slot.max ?? 2000;
  return (
    <Field id={id} label={<>{slot.label}{slot.required ? " *" : ""}</>} help={<>{hint} <span className="jk-miy-count">{text.length} of {limit}</span></>} error={problem}>
      {slot.multiline
        ? <textarea id={id} rows={4} value={text} onChange={(event) => onChange(event.target.value)} />
        : <input id={id} value={text} onChange={(event) => onChange(event.target.value)} />}
    </Field>
  );
}

function PhotoInput({ slot, value, onChange, files, photoUrl, listImages, upload, hint }: {
  slot: KitSlot; value: { mediaId: string; alt?: string } | undefined; onChange: (value: BrandSlotValue) => void; files: MediaRecord[];
  photoUrl: (id: string) => string | undefined; listImages?: () => Promise<MediaRecord[]>; upload?: (file: File) => Promise<string>; hint: React.ReactNode;
}) {
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = value?.mediaId ? photoUrl(value.mediaId) : undefined;
  async function onFile(file: File | undefined) {
    if (!file || !upload) return;
    setBusy(true); setError("");
    try { const mediaId = await upload(file); onChange({ mediaId, alt: value?.alt }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "That photo couldn't be uploaded."); }
    finally { setBusy(false); }
  }
  return (
    <div className="jk-stack-sm">
      <h2 className="jk-subheading">{slot.label}{slot.required ? " *" : ""}</h2>
      <p className="jk-muted">{hint} {shapeAdvice(slot.shape)}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- the merchant's own photo */}
      {url ? <img src={url} alt="" className="jk-miy-photo" /> : <span className="jk-miy-photo jk-miy-photo-empty"><ImageIcon size={22} aria-hidden />{value?.mediaId ? "Photo chosen" : "No photo yet"}</span>}
      <div className="jk-miy-actions">
        {upload && <label className={buttonClass("primary")}>{busy ? "Uploading…" : value ? "Upload a different photo" : "Upload a photo"}
          <input type="file" accept="image/*" hidden disabled={busy} onChange={(event) => { void onFile(event.target.files?.[0]); event.target.value = ""; }} /></label>}
        {listImages && files.length > 0 && <Button onClick={() => setPicking(true)}>Choose from your files</Button>}
        {value && <Button variant="quiet" onClick={() => onChange({ mediaId: "" })}>Remove</Button>}
      </div>
      {error && <p className="jk-field-error" role="alert">{error}</p>}
      {value?.mediaId && <Field id={`slot-${slot.id}-alt`} label="Describe the photo (optional)" help="Read aloud to people who can't see it, and used by search engines.">
        <input id={`slot-${slot.id}-alt`} value={value.alt ?? ""} maxLength={200} onChange={(event) => onChange({ mediaId: value.mediaId, alt: event.target.value })} />
      </Field>}
      <Picker open={picking} onOpenChange={setPicking} title="Choose a photo" searchLabel="Search photos" multiple={false} doneLabel="Use photo"
        load={async (query) => files.filter((item) => item.mimeType.startsWith("image/") && item.originalName.toLowerCase().includes(query.toLowerCase()))
          // eslint-disable-next-line @next/next/no-img-element -- small preview
          .map((item) => ({ id: item.id, label: item.originalName || "Photo", detail: `${item.width} × ${item.height}`, media: <img src={photoUrl(item.id)} alt="" className="jk-thumb" /> }))}
        onDone={(items) => { const picked = items[0]; if (picked) onChange({ mediaId: picked.id, alt: value?.alt }); }} />
    </div>
  );
}

/** The design's sample shop in a frame, told what the merchant typed. */
function Preview({ themeId, name, values }: { themeId: string | null; name?: string; values: Record<string, unknown> }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready) return;
    frame.current?.contentWindow?.postMessage({ type: LIVE_PREVIEW_MESSAGE, kind: "brand", name, values }, window.location.origin);
  }, [ready, name, values]);
  if (!themeId) return null;
  return (
    <div className="jk-miy-preview">
      <p className="jk-muted">How your home page will look. Other parts of the page use sample products until you add yours.</p>
      <iframe ref={frame} title="Preview of your shop" src={`/theme-preview/live/${encodeURIComponent(themeId)}`} onLoad={() => setReady(true)} />
    </div>
  );
}
