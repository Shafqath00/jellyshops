"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/features/brand/motion";
import { GRAPE, asterisk } from "@/features/mascot/flat-art";
import { MascotIcon } from "@/features/mascot/flat-mascot";
import { Mascot3D, type MascotHandle } from "@/features/mascot/mascot-3d";
import { SMALL_SHOW } from "@/features/mascot/mascot-moves";
import { pause, react } from "@/features/mascot/use-mascot-show";
import { BASELINE, JELLY, SHOP, WORD_STROKE } from "@/features/mascot/wordmark.generated";

const HEIGHT = 36;
const UNIT = HEIGHT / 72;
/** The live stage reaches past the icon (260 units) so hops and signs are not cut off. */
const VIEW = { x: 0, y: 40, w: 440, h: 420 };
const STAGE = HEIGHT / 260;
const STAR = 17;
/** Seconds: how long the star turns, how long the mascot plays, how long everything is still. */
const STAR_TURNS = [10, 16] as const, PLAY = 70, STILL = 180;
const SPIN = 900, CRUISE = 40;
const EASE = [0.22, 1, 0.36, 1] as const;

function Word({ d, width }: { d: string; width: number }) {
  const w = (width + 1) * UNIT;
  return <svg viewBox={`0 0 ${width + 1} 72`} width={w} height={HEIGHT} aria-hidden="true" focusable="false">
    <path transform={`translate(0 ${BASELINE})`} d={d} fill="currentColor" stroke="currentColor" strokeWidth={WORD_STROKE} strokeLinejoin="round" />
  </svg>;
}

/**
 * The sidebar logo, in one loop: a star flies between "jelly" and "shop" and spins, the icon inflates into the 3D
 * mascot and plays for about a minute, it slips back into the icon, then all is still for three minutes. It says hello
 * when pointed at. With reduced motion, or without a graphics card for the 3D part, the logo stays a still picture.
 */
export function LiveLogo() {
  const root = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const mascot = useRef<MascotHandle>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const open = useMotionValue(0), fly = useMotionValue(0), rotate = useMotionValue(0);
  const starWidth = useTransform(open, (v) => v * (STAR + 6));
  const starX = useTransform(fly, (v) => v * 48);

  useEffect(() => {
    if (reduced || live === null) return;
    const controller = new AbortController(), { signal } = controller;
    const play = (controls: ReturnType<typeof animate>) => { signal.addEventListener("abort", () => controls.stop(), { once: true }); return Promise.resolve(controls); };
    void (async () => {
      await pause(1200, signal);
      while (!signal.aborted) {
        open.set(0); fly.set(1); rotate.set(0);
        await Promise.all([
          play(animate(open, 1, { duration: 1.1, ease: EASE })), play(animate(fly, 0, { duration: 1.5, ease: EASE })),
          play(animate(rotate, SPIN, { duration: 3.2, ease: [0.2, 0.8, 0.3, 0.98] })),
        ]);
        if (signal.aborted) return;
        const hold = STAR_TURNS[0] + Math.random() * (STAR_TURNS[1] - STAR_TURNS[0]);
        await play(animate(rotate, SPIN + CRUISE * hold, { duration: hold, ease: "easeOut" }));
        if (signal.aborted) return;
        await play(animate(open, 0, { duration: 0.7, ease: [0.65, 0, 0.35, 1] }));
        if (live && !signal.aborted) {
          await pause((mascot.current?.emerge() ?? 0) + 1500, signal);
          const until = performance.now() + PLAY * 1000;
          for (let i = 0; !signal.aborted && performance.now() < until; i++) await pause((mascot.current?.play(SMALL_SHOW[i % SMALL_SHOW.length]) ?? 0) + 6000 + Math.random() * 3000, signal);
          if (signal.aborted) return;
          await pause(mascot.current?.settle() ?? 0, signal);
        }
        await pause(STILL * 1000, signal);
      }
    })();
    return () => { controller.abort(); open.set(0); fly.set(0); rotate.set(0); };
  }, [reduced, live, open, fly, rotate]);

  useEffect(() => {
    const element = root.current?.closest("a") ?? root.current;
    if (!element || !live || reduced) return;
    const greet = () => react(mascot.current);
    element.addEventListener("pointerenter", greet);
    return () => element.removeEventListener("pointerenter", greet);
  }, [live, reduced]);

  return <span ref={root} className="jelly-lockup" aria-hidden="true">
    <span className="jelly-lockup-icon" style={{ width: HEIGHT, height: HEIGHT }}>
      {reduced ? <MascotIcon size={HEIGHT} /> : <span className="jelly-lockup-stage" style={{
        width: VIEW.w * STAGE, height: VIEW.h * STAGE, left: (HEIGHT - VIEW.w * STAGE) / 2, top: HEIGHT / 2 - (VIEW.h / 2 + VIEW.y) * STAGE,
      }}>
        <Mascot3D ref={mascot} logo view={VIEW} sparkles={false} onReady={setLive} style={{ width: "100%", height: "100%" }} />
      </span>}
    </span>
    <span className="jelly-lockup-word">
      <Word {...JELLY} />
      <motion.span className="jelly-lockup-star" style={{ width: starWidth, opacity: open, x: starX }}>
        <motion.svg viewBox="-60 -60 120 120" width={STAR} height={STAR} style={{ rotate, flex: "none", marginTop: 4 }}>
          <path d={asterisk(44)} stroke={GRAPE} strokeWidth={24} strokeLinecap="round" fill="none" />
        </motion.svg>
      </motion.span>
      <Word {...SHOP} />
    </span>
  </span>;
}
