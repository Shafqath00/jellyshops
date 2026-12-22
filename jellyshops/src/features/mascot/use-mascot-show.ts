"use client";

import { useEffect, type RefObject } from "react";
import type { MascotHandle } from "./mascot-3d";
import type { MascotGesture, MascotScene } from "./mascot-moves";

/** Resolves after `ms`, or at once when `signal` ends. */
export const pause = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) return resolve();
  const timer = window.setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { window.clearTimeout(timer); resolve(); }, { once: true });
});

/** Plays the scenes in turn with a rest after each, for as long as `running` is true. */
export function useMascotShow(mascot: RefObject<MascotHandle | null>, running: boolean, scenes: readonly MascotScene[], { first = 1200, rest = 3200 } = {}) {
  useEffect(() => {
    if (!running) return;
    const controller = new AbortController(), { signal } = controller;
    void (async () => {
      await pause(first, signal);
      for (let i = 0; !signal.aborted; i++) await pause((mascot.current?.play(scenes[i % scenes.length]) ?? 0) + rest, signal);
    })();
    return () => controller.abort();
  }, [mascot, running, scenes, first, rest]);
}

const REACTIONS: readonly MascotGesture[] = ["hello", "twirl", "nod"];
let turn = 0;
/** What the mascot does when someone points at or taps it: a different small move each time. */
export const react = (mascot: MascotHandle | null) => mascot?.gesture(REACTIONS[turn++ % REACTIONS.length]);
