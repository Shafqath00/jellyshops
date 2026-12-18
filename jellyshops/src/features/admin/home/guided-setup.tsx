"use client";

import { useCallback, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ArrowRight, Check, CheckCircle2, CreditCard, Package, Palette, Rocket, Store, Wallet, type LucideIcon } from "lucide-react";
import Link from "@/features/admin/admin-routing";
import { Button, HelpTip, buttonClass } from "@/components/admin";
import { SKIPPABLE, nextStep, type GuidedStep, type SetupStepId } from "./setup-steps";
import "./guided-setup.css";

const ICONS: Record<SetupStepId, LucideIcon> = { design: Palette, product: Package, about: Store, payments: CreditCard, plan: Wallet, launch: Rocket };

const skipKey = (storeId: string) => `jelly-setup-skipped:${storeId}`;
const listeners = new Set<() => void>();
function readSkipped(storeId: string): string {
  try { return window.localStorage.getItem(skipKey(storeId)) ?? ""; } catch { return ""; }
}
/** Steps the owner put off, per store and device (they come back once everything else is done). */
function useSkipped(storeId: string) {
  const raw = useSyncExternalStore((change) => { listeners.add(change); return () => listeners.delete(change); }, () => readSkipped(storeId), () => "");
  const skipped = new Set(raw.split(",").filter(Boolean) as SetupStepId[]);
  const skip = useCallback((id: SetupStepId) => {
    const next = new Set(readSkipped(storeId).split(",").filter(Boolean)); next.add(id);
    try { window.localStorage.setItem(skipKey(storeId), [...next].join(",")); } catch { /* private mode: skipping lasts for this view only */ }
    listeners.forEach((change) => change());
  }, [storeId]);
  return { skipped, skip };
}

/**
 * First-run Home: one "Your next step" card with why it matters and one button, a slim progress bar, and every step
 * listed in order underneath (done ones ticked, any can be opened). Replaces the welcome banner, the launch card
 * and the old checklist for shops that are not open yet.
 */
export function GuidedSetup({ storeId, storeName, steps, welcome, onGoLive }: {
  storeId: string; storeName: string; steps: GuidedStep[]; welcome: boolean; onGoLive(): void;
}) {
  const { skipped, skip } = useSkipped(storeId);
  const suggested = nextStep(steps, skipped);
  const [picked, setPicked] = useState<SetupStepId | null>(null);
  const current = steps.find((step) => step.id === picked) ?? suggested;
  const index = steps.indexOf(current);
  const done = steps.filter((step) => step.done).length;
  const Icon = ICONS[current.id];

  return <section className="jk-guide" aria-labelledby="jk-guide-title">
    <header className="jk-guide-head">
      <div>
        <h2 id="jk-guide-title">{welcome ? `Welcome! Let's get ${storeName} ready` : `Get ${storeName} ready to open`}</h2>
        <p>{done === 0 ? `${steps.length} short steps. Do them in order, or skip one and come back.` : `${done} of ${steps.length} done. Keep going, you're nearly there.`}</p>
      </div>
      <div className="jk-guide-progress" role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done} aria-valuetext={`${done} of ${steps.length} steps done`}>
        {steps.map((step) => <span key={step.id} data-done={step.done || undefined} data-current={step === current || undefined} />)}
      </div>
    </header>

    <div className="jk-guide-next" key={current.id} data-done={current.done || undefined}>
      <span className="jk-guide-icon" aria-hidden="true">{current.done ? <Check size={22} /> : <Icon size={22} />}</span>
      <div className="jk-guide-body">
        <p className="jk-guide-eyebrow">{current === suggested && !current.done ? "Your next step" : current.done ? "Done" : "Up later"} · Step {index + 1} of {steps.length}</p>
        <h3>{current.title}</h3>
        <p className="jk-guide-why">{current.done && current.doneNote ? current.doneNote : current.why}</p>
        {current.subtasks && <ul className="jk-guide-subtasks">{current.subtasks.map((task) => <li key={task.label} data-done={task.done || undefined}>
          {task.done ? <CheckCircle2 size={18} aria-hidden="true" className="is-done" /> : <span className="jk-guide-ring" aria-hidden="true" />}
          <span>{task.label}<span className="sr-only">{task.done ? " (done)" : ""}</span></span>
          {!task.done && <Link href={task.href} className="jk-link">{task.action}</Link>}
        </li>)}</ul>}
        <div className="jk-guide-actions">
          {current.id === "launch"
            ? <Button variant="primary" size="large" onClick={onGoLive} disabled={current.done} icon={<Rocket size={16} aria-hidden="true" />}>Go live</Button>
            : current.done
              ? current.href && <Link href={current.href} className={buttonClass("secondary")}>Review</Link>
              : current.href && <Link href={current.href} className={buttonClass("primary", "large")}>{current.action}<ArrowRight size={16} aria-hidden="true" /></Link>}
          {!current.done && SKIPPABLE.has(current.id) && current === suggested && <button type="button" className="jk-guide-skip" onClick={() => { skip(current.id); setPicked(null); }}>Skip for now</button>}
          {current !== suggested && <button type="button" className="jk-guide-skip" onClick={() => setPicked(null)}>Back to your next step</button>}
        </div>
      </div>
    </div>

    <ol className="jk-guide-list" aria-label="All setup steps">
      {steps.map((step, position) => <li key={step.id} data-done={step.done || undefined} data-current={step === current || undefined}>
        <button type="button" className="jk-guide-row" aria-current={step === current ? "step" : undefined} onClick={() => setPicked(step.id)}>
          <span className="jk-guide-dot" aria-hidden="true">{step.done ? <Check size={14} /> : position + 1}</span>
          <span className="jk-guide-row-title">{step.title}</span>
          {(step.done || step === suggested || skipped.has(step.id)) && <span className="jk-guide-row-state"><span className="sr-only">, </span>{step.done ? "Done" : step === suggested ? "Next" : "Skipped"}</span>}
        </button>
        <span className="jk-guide-why-tip"><HelpTip label={`Why this: ${step.title}`}>{step.why}</HelpTip></span>
      </li>)}
    </ol>
  </section>;
}

/** Shown once, right after the shop goes live. */
export function LiveCelebration({ storeUrl, onClose }: { storeUrl: string; onClose(): void }) {
  return <section className="jk-celebrate" aria-labelledby="jk-celebrate-title" role="status">
    <div className="jk-confetti" aria-hidden="true">{Array.from({ length: 18 }, (_, piece) => <i key={piece} style={{ "--i": piece } as CSSProperties} />)}</div>
    <span className="jk-guide-icon is-live" aria-hidden="true"><Rocket size={24} /></span>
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
