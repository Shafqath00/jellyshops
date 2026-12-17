"use client";

import { useCallback, useEffect, useState } from "react";
import { Rocket } from "lucide-react";
import { Button, useToast } from "@/components/admin";
import { GoLiveDialog } from "./go-live-dialog";
import { useLaunchApi, type LaunchStatus } from "./api";
import "./launch.css";

/** Home: where the shop is on its way to opening, and the Go live button. Shows nothing once the shop is live. */
export function LaunchCard() {
  const api = useLaunchApi();
  const toast = useToast();
  const [status, setStatus] = useState<LaunchStatus | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => { api?.status().then(setStatus, () => setStatus(null)); }, [api]);
  useEffect(() => { load(); }, [load]);

  if (!api || !status || !Array.isArray(status.checks) || status.state === "live") return null;
  const done = status.checks.filter((check) => check.done).length;
  return <section className="jk-card jk-launch-card" aria-labelledby="jk-launch-title">
    <Rocket aria-hidden="true" className="jk-launch-card-icon" />
    <div className="jk-launch-card-text">
      <h2 id="jk-launch-title">{status.ready ? "Your shop is ready to open" : "Ready to open your shop?"}</h2>
      <p className="jk-muted">{status.ready ? "Everything on the list is done." : `${done} of ${status.checks.length} things done. You can open now and finish the rest afterwards.`}</p>
    </div>
    <Button variant="primary" onClick={() => setOpen(true)}>Go live</Button>
    <GoLiveDialog api={api} status={status} open={open} onClose={() => setOpen(false)} onDone={(result) => {
      setOpen(false);
      toast([
        "Your shop is live.",
        result.samplesArchived > 0 ? `${result.samplesArchived} sample products were taken off sale.` : "",
        result.pagesToWrite.length > 0 ? `${result.pagesToWrite.length} shop page${result.pagesToWrite.length === 1 ? " is" : "s are"} still drafts until you write them (Content, Pages).` : "",
      ].filter(Boolean).join(" "));
      load();
    }} />
  </section>;
}
