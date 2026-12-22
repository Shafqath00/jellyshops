"use client";

import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowRight, CheckCircle2, ChevronDown, Circle } from "lucide-react";
import { Banner, Button, buttonClass } from "@/components/admin";
import Link from "@/features/admin/admin-routing";
import { JugglingMascot } from "@/features/mascot/juggling-mascot";
import { FlatMascot } from "@/features/mascot/flat-mascot";
import "./launch.css";
import { LaunchRequestError, isRequired, type GoLiveResult, type LaunchApi, type LaunchCheck, type LaunchStatus } from "./api";

/**
 * Go live. Shows only what stops the shop from taking orders (a plan, payments, and an answer about sample
 * products) and folds everything else into "Can wait until after you open". While something needed is missing the
 * button says so instead of letting the owner open a shop nobody can buy from.
 */
export function GoLiveDialog({ api, status, open, onClose, onDone }: {
  api: LaunchApi; status: LaunchStatus; open: boolean; onClose(): void; onDone(result: GoLiveResult): void;
}) {
  const samples = status.checks.find((check) => check.id === "samples" && !check.done);
  const needed = status.checks.filter((check) => isRequired(check) && check.id !== "samples" && !check.done);
  // Wording the shop would show shoppers is worth reading before opening, so it is not folded away with the rest.
  const offers = status.checks.find((check) => check.id === "offers" && !check.done);
  const later = status.checks.filter((check) => !isRequired(check) && !check.done && check.id !== "offers");
  const [choice, setChoice] = useState<"archive" | "keep">("archive");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = needed.length === 0;

  async function submit() {
    setBusy(true); setProblem(null);
    try {
      onDone(await api.goLive(samples ? { samples: choice } : {}));
    } catch (error) {
      setProblem(error instanceof LaunchRequestError ? error.message : "Something went wrong. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return <DialogPrimitive.Root open={open} onOpenChange={(value) => { if (!value && !busy) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="jk-overlay" />
      <DialogPrimitive.Content className="jk-dialog jk-launch-dialog">
        <div className="jk-launch-head">
          {busy ? <JugglingMascot size={64} /> : <FlatMascot state={ready ? "hello" : "idle"} size={64} />}
          <DialogPrimitive.Title className="jk-dialog-title">{ready ? "Ready to open your shop" : needed.length === 1 ? "One thing before you open" : `${needed.length} things before you open`}</DialogPrimitive.Title>
        </div>
        <div className="jk-dialog-body">
          <DialogPrimitive.Description className="jk-muted">
            {ready
              ? "When you go live, shoppers can visit your shop and buy straight away. Your design and shop pages are published and the password page is switched off."
              : "Shoppers can't buy from your shop until these are done. Everything else can wait."}
          </DialogPrimitive.Description>
          {problem && <Banner tone="critical" title="Your shop did not go live">{problem}</Banner>}

          {needed.length > 0 && <ul className="jk-launch-needed" aria-label="Needed before you open">
            {needed.map((check) => <li key={check.id}>
              <Circle aria-hidden="true" className="jk-launch-icon" />
              <span className="jk-launch-text"><strong>{check.label}</strong><span className="jk-muted">{check.why}</span></span>
              <Link href={check.href} className={buttonClass("secondary", "small")} onClick={onClose}>{check.action}<ArrowRight size={14} aria-hidden="true" /></Link>
            </li>)}
          </ul>}

          {samples && ready && <fieldset className="jk-launch-choice">
            <legend>Your shop has sample products for sale. What should happen to them?</legend>
            <label><input type="radio" name="go-live-samples" checked={choice === "archive"} onChange={() => setChoice("archive")} /> <span>Take them off sale <span className="jk-muted">(recommended, you can bring them back from Products)</span></span></label>
            <label><input type="radio" name="go-live-samples" checked={choice === "keep"} onChange={() => setChoice("keep")} /> <span>Keep them, they are real products</span></label>
          </fieldset>}

          {offers && <div className="jk-launch-offers" role="note">
            <span className="jk-launch-text"><strong>{offers.label}</strong><span className="jk-muted">{offers.why}</span></span>
            <Link href={offers.href} className="jk-link" onClick={onClose}>{offers.action}</Link>
          </div>}

          {later.length > 0 && <details className="jk-launch-later">
            <summary><ChevronDown size={16} aria-hidden="true" />{later.length === 1 ? "1 thing can wait until after you open" : `${later.length} things can wait until after you open`}</summary>
            <ul>{later.map((check: LaunchCheck) => <li key={check.id}>
              <span className="jk-launch-text"><strong>{check.label}</strong><span className="jk-muted">{check.why}</span></span>
              <Link href={check.href} className="jk-link" onClick={onClose}>{check.action}</Link>
            </li>)}</ul>
          </details>}

          {ready && later.length === 0 && !offers && <p className="jk-launch-all-done"><CheckCircle2 size={16} aria-hidden="true" /> Everything on your setup list is done.</p>}
        </div>
        <div className="jk-dialog-footer">
          <DialogPrimitive.Close asChild><button type="button" className="jk-button" disabled={busy}>Not yet</button></DialogPrimitive.Close>
          <Button variant="primary" loading={busy} loadingLabel="Opening your shop…" disabled={!ready} onClick={submit}>Go live</Button>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
