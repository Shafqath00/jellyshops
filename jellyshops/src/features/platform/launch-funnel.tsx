"use client";

import { useEffect, useState } from "react";
import styles from "@/features/auth/components/merchant-auth.module.css";

/** How far new shops get toward selling (backend `GET /api/platform/launch-funnel`): counts and typical times only. */
export type FunnelStep = { id: string; label: string; shops: number; share: number; medianHours: number | null };
export type LaunchFunnelResult = { status: number; body: { days?: number; shops?: number; steps?: FunnelStep[]; worstStep?: { label: string; lost: number } | null; error?: { message?: string } } };

export function typicalTime(hours: number | null): string {
  if (hours === null) return "No timing kept";
  if (hours < 1) return "Under an hour";
  if (hours < 48) return `${Math.round(hours)} hour${Math.round(hours) === 1 ? "" : "s"}`;
  return `${Math.round(hours / 24)} days`;
}

export function LaunchFunnel({ load }: { load: () => Promise<LaunchFunnelResult> }) {
  const [result, setResult] = useState<LaunchFunnelResult | null>(null);
  useEffect(() => {
    let active = true;
    void load().then((value) => { if (active) setResult(value); });
    return () => { active = false; };
  }, [load]);

  if (!result) return null;
  if (result.status !== 200) return <p role="alert" className={styles.alert}>{result.body.error?.message ?? "Could not load the launch funnel."}</p>;
  const { shops = 0, days = 90, steps = [], worstStep } = result.body;
  if (shops === 0) return <section aria-labelledby="funnel-title" style={{ marginBottom: 32 }}><h2 id="funnel-title">Getting to a first sale</h2><p>No shops were created in the last {days} days.</p></section>;
  return <section aria-labelledby="funnel-title" style={{ marginBottom: 32 }}>
    <h2 id="funnel-title" style={{ marginBottom: 4 }}>Getting to a first sale</h2>
    <p style={{ marginTop: 0 }}>
      {shops} {shops === 1 ? "shop" : "shops"} created in the last {days} days. Each step counts the shops that did it at any point; a shop can skip steps.
      {worstStep ? ` The biggest drop is before “${worstStep.label}” (${worstStep.lost} fewer shops).` : ""}
    </p>
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <caption className="sr-only">Shops reaching each step</caption>
        <thead><tr>{["Step", "Shops", "Share", "Typical time from creation"].map((label) => <th key={label} scope="col" style={{ textAlign: "left", padding: "8px 12px" }}>{label}</th>)}</tr></thead>
        <tbody>{steps.map((step) => <tr key={step.id} style={{ borderTop: "1px solid color-mix(in srgb, currentColor 15%, transparent)" }}>
          <td style={{ padding: "8px 12px" }}>{step.label}</td>
          <td style={{ padding: "8px 12px" }}>{step.shops}</td>
          <td style={{ padding: "8px 12px" }}>{Math.round(step.share * 100)}%</td>
          <td style={{ padding: "8px 12px" }}>{step.id === "created" ? "–" : typicalTime(step.medianHours)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
