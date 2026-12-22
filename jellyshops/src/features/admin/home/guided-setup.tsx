"use client";

import { useState, type CSSProperties } from "react";
import { ArrowRight, Check, Rocket, Store, Wallet } from "lucide-react";
import Link from "@/features/admin/admin-routing";
import { Button, buttonClass } from "@/components/admin";
import { FlatMascot } from "@/features/mascot/flat-mascot";
import { GuideButton } from "../guide/feature-guide";
import { SKIPPABLE, nextStep, type GuidedStep, type SetupStepId } from "./setup-steps";
import "./guided-setup.css";

export function GuidedSetup({ storeId, steps, onGoLive }: {
  storeId: string; steps: GuidedStep[]; onGoLive(): void;
}) {
  const key = `jelly-setup-skipped:${storeId}`;
  const [skipped, setSkipped] = useState(() => {
    try { return new Set((window.localStorage.getItem(key) ?? "").split(",").filter(Boolean) as SetupStepId[]); }
    catch { return new Set<SetupStepId>(); }
  });
  const suggested = nextStep(steps, skipped);
  const done = steps.filter(step => step.done).length;
  function focusNext() {
    const action = document.querySelector<HTMLElement>(".jk-guide [aria-current=step] .jk-button");
    action?.focus({ preventScroll: true });
    action?.scrollIntoView?.({ block: "center" });
  }

  function skip() {
    const next = new Set(skipped).add(suggested.id);
    setSkipped(next);
    try { window.localStorage.setItem(key, [...next].join(",")); }
    catch { /* Keep the selection for this visit when storage is unavailable. */ }
    requestAnimationFrame(focusNext);
  }

  function task(step: GuidedStep, index: number) {
    const current = suggested === step;
    const Icon = step.done ? Check : step.id === "launch" ? Rocket : step.id === "plan" ? Wallet : Store;
    const status = step.done ? "Done" : current ? "Next" : skipped.has(step.id) ? "Skipped" : null;
    return <li key={step.id} data-task={step.id} data-done={step.done || undefined} aria-current={current ? "step" : undefined}>
      {index < 3 ? <div className="jk-task-art" aria-hidden="true" /> : <span className="jk-task-icon"><Icon size={19} aria-hidden="true" /></span>}
      <div className="jk-task-copy">
        <div className="jk-task-title"><h3>{step.title}</h3>{status && <span className="jk-task-state">{step.done && <Check size={12} aria-hidden="true" />}{status}</span>}</div>
        <p>{step.doneNote && step.done ? step.doneNote : step.why}</p>
        {step.subtasks && <ul>{step.subtasks.map(item => <li key={item.label}>
          {item.done ? <><Check size={14} aria-label="Done" /> {item.label}</> : <Link className="jk-link" href={item.href}>{item.label}</Link>}
        </li>)}</ul>}
      </div>
      <div className="jk-guide-actions">
        {step.id === "launch"
          ? <Button variant={current ? "primary" : "secondary"} onClick={onGoLive}>Go live</Button>
          : step.href && <Link href={step.href} className={buttonClass(current ? "primary" : "secondary")}
              aria-label={step.done ? `Review – ${step.title}` : undefined}>
              {step.done ? "Review" : step.action}
            </Link>}
        {current && SKIPPABLE.has(step.id) && <button type="button" className="jk-guide-skip" onClick={skip}>Skip for now</button>}
      </div>
    </li>;
  }

  return <section className="jk-guide" aria-labelledby="jk-guide-title">
    <header className="jk-guide-head">
      <div>
        <h2 id="jk-guide-title">Build your shop</h2>
        <p aria-live="polite">Up next · <button type="button" className="jk-link" aria-label={`Jump to ${suggested.title}`} onClick={focusNext}>{suggested.title}</button></p>
      </div>
      <div className="jk-guide-actions"><GuideButton home /></div>
    </header>
    <div className="jk-guide-progress">
      <div role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
        <span style={{ width: `${100 * done / steps.length}%` }} />
      </div>
      <span>{done} of {steps.length} complete</span>
    </div>
    <ol className="jk-task-grid">{steps.slice(0, 3).map(task)}</ol>
    <h2>Before you open</h2>
    <ol start={4} className="jk-task-list">{steps.slice(3).map((step, i) => task(step, i + 3))}</ol>
  </section>;
}

/** Shown once, right after the shop goes live. */
export function LiveCelebration({ storeUrl, onClose }: { storeUrl: string; onClose(): void }) {
  return <section className="jk-celebrate" aria-labelledby="jk-celebrate-title" role="status">
    <div className="jk-confetti" aria-hidden="true">{Array.from({ length: 18 }, (_, piece) => <i key={piece} style={{ "--i": piece } as CSSProperties} />)}</div>
    <FlatMascot state="celebrate" size={112} />
    <div className="jk-guide-body">
      <h2 id="jk-celebrate-title">Your shop is live!</h2>
      <p className="jk-guide-why">Shoppers can visit and buy now. Share your link and tell people you&rsquo;re open.</p>
      <div className="jk-guide-actions">
        <a href={storeUrl} className={buttonClass("primary", "large")} target="_blank" rel="noreferrer">View your shop<ArrowRight size={16} aria-hidden="true" /></a>
        <button type="button" className="jk-guide-skip" onClick={onClose}>Close</button>
      </div>
    </div>
  </section>;
}
