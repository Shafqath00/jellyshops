"use client";

import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CheckCircle2, Circle } from "lucide-react";
import { Banner, Button } from "@/components/admin";
import Link from "@/features/admin/admin-routing";
import { LaunchRequestError, type GoLiveResult, type LaunchApi, type LaunchStatus } from "./api";

/**
 * Go live: the one list of checks and the one button. Sample products still for sale need an answer (take them off
 * sale, or keep them because they are real); everything else on the list is advice the owner can act on later.
 */
export function GoLiveDialog({ api, status, open, onClose, onDone }: {
  api: LaunchApi; status: LaunchStatus; open: boolean; onClose(): void; onDone(result: GoLiveResult): void;
}) {
  const samples = status.checks.find((check) => check.id === "samples" && !check.done);
  const [choice, setChoice] = useState<"archive" | "keep">("archive");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const todo = status.checks.filter((check) => !check.done && check.id !== "samples").length;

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
        <DialogPrimitive.Title className="jk-dialog-title">Go live</DialogPrimitive.Title>
        <div className="jk-dialog-body">
          <DialogPrimitive.Description className="jk-muted">
            Shoppers will be able to visit your shop straight away: your design and shop pages are published and the password page is switched off.
            {todo > 0 && ` ${todo === 1 ? "One thing" : `${todo} things`} below can still be finished after you open.`}
          </DialogPrimitive.Description>
          {problem && <Banner tone="critical" title="Your shop did not go live">{problem}</Banner>}
          <ul className="jk-launch-list">
            {status.checks.map((check) => <li key={check.id} data-done={check.done || undefined}>
              {check.done ? <CheckCircle2 aria-hidden="true" className="jk-launch-icon" /> : <Circle aria-hidden="true" className="jk-launch-icon" />}
              <span className="jk-launch-text">
                <strong>{check.label}</strong>
                {check.done ? <span className="sr-only">(done)</span> : <span className="jk-muted">{check.why}</span>}
              </span>
              {!check.done && check.id !== "samples" && <Link href={check.href} className="jk-link jk-launch-action" onClick={onClose}>{check.action}</Link>}
            </li>)}
          </ul>
          {samples && <fieldset className="jk-launch-choice">
            <legend>What should happen to the sample products?</legend>
            <label><input type="radio" name="go-live-samples" checked={choice === "archive"} onChange={() => setChoice("archive")} /> Take them off sale <span className="jk-muted">(recommended, you can bring them back from Products)</span></label>
            <label><input type="radio" name="go-live-samples" checked={choice === "keep"} onChange={() => setChoice("keep")} /> Keep them, they are real products</label>
          </fieldset>}
        </div>
        <div className="jk-dialog-footer">
          <DialogPrimitive.Close asChild><button type="button" className="jk-button" disabled={busy}>Not yet</button></DialogPrimitive.Close>
          <Button variant="primary" loading={busy} onClick={submit}>Go live</Button>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
