"use client";

import { useEffect, useId, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from "react";
import { useReducedMotion } from "@/features/brand/motion";
import { GRAPE, ICON_RADIUS, ICON_TRANSFORM, flatMascotMarkup } from "./flat-art";
import { FlatMascot } from "./flat-mascot";
import type { MascotEngine, MascotView } from "./mascot-engine";
import "./mascot.css";

export type MascotHandle = Pick<MascotEngine, "emerge" | "settle" | "play" | "gesture" | "look" | "lookAt">;

let verdict: boolean | null = null;
/** 3D needs a real graphics card: software WebGL and very small machines keep the flat mascot, so typing stays smooth. */
export function canShow3D() {
  if (verdict !== null) return verdict;
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return (verdict = false);
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    verdict = !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(card) && (navigator.hardwareConcurrency || 8) > 2 && memory > 2;
  } catch { verdict = false; }
  return verdict;
}

/** Room for every scene: the parcel, the stars and the coin toss. */
export const STAGE_VIEW: MascotView = { x: 0, y: 85, w: 640, h: 560 };

/**
 * The live 3D mascot. three.js loads only when this is on screen. `logo` starts it as the flat app icon, which
 * `emerge()` turns into the mascot; otherwise it is already standing. Decorative, so hidden from screen readers.
 */
export function Mascot3D({ ref, view = STAGE_VIEW, logo = false, sparkles = true, followPointer = true, onReady, className = "", style }: {
  ref?: Ref<MascotHandle>; view?: MascotView; logo?: boolean; sparkles?: boolean; followPointer?: boolean;
  /** Called once: true when the 3D mascot is running, false when the flat one stays. */
  onReady?: (live: boolean) => void; className?: string; style?: CSSProperties;
}) {
  const id = `j3${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const reduced = useReducedMotion();
  const host = useRef<HTMLDivElement>(null), tile = useRef<SVGRectElement>(null), flat = useRef<SVGGElement>(null), overlay = useRef<SVGGElement>(null);
  const engine = useRef<MascotEngine | null>(null);
  const ready = useRef(onReady);
  const [live, setLive] = useState(false);
  useEffect(() => { ready.current = onReady; }, [onReady]);

  useImperativeHandle(ref, () => ({
    emerge: () => engine.current?.emerge() ?? 0,
    settle: () => engine.current?.settle() ?? 0,
    play: (name) => engine.current?.play(name) ?? 0,
    gesture: (name) => engine.current?.gesture(name),
    look: (x, y, hold) => engine.current?.look(x, y, hold),
    lookAt: (x, y, hold) => engine.current?.lookAt(x, y, hold),
  }), []);

  const { x, y, w, h } = view;
  useEffect(() => {
    let gone = false;
    const element = host.current;
    if (!element) return;
    const settleFor = (value: boolean) => { if (gone) return; setLive(value); ready.current?.(value); };
    if (!canShow3D() || typeof IntersectionObserver === "undefined") { settleFor(false); return; }
    // The sign and tags are painted once, so their lettering has to be loaded first.
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-dm-sans").trim();
    const lettering = family && document.fonts ? document.fonts.load(`800 40px ${family}`).catch(() => []) : null;
    const start = () => void Promise.all([import("./mascot-engine"), lettering]).then(([{ createMascotEngine }]) => {
      if (gone) return;
      engine.current = createMascotEngine({
        host: element, view: { x, y, w, h }, tile: tile.current, flat: flat.current, overlay: overlay.current,
        start: logo ? "logo" : "standing", followPointer, still: reduced,
        fontFamily: `${family ? `${family}, ` : ""}system-ui, sans-serif`,
        onLost: () => { engine.current?.destroy(); engine.current = null; settleFor(false); },
      });
      settleFor(true);
    }).catch(() => settleFor(false));
    // Panels that are hidden on small screens never load three.js.
    const seen = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) { seen.disconnect(); start(); } });
    seen.observe(element);
    return () => { gone = true; seen.disconnect(); engine.current?.destroy(); engine.current = null; };
  }, [x, y, w, h, logo, followPointer, reduced]);

  const box = `${x - w / 2} ${-y - h / 2} ${w} ${h}`;
  return <div className={`jelly-mascot-3d ${className}`} style={style} aria-hidden="true" data-live={live || undefined}>
    {logo && <svg viewBox={box}>
      <defs><clipPath id={`${id}t`}><rect width={1000} height={1000} rx={ICON_RADIUS} /></clipPath></defs>
      <g transform="translate(-130 -130) scale(.26)">
        <rect ref={tile} width={1000} height={1000} rx={ICON_RADIUS} fill={GRAPE} />
        <g ref={flat} clipPath={`url(#${id}t)`}><g transform={ICON_TRANSFORM} dangerouslySetInnerHTML={{ __html: flatMascotMarkup(id) }} /></g>
      </g>
    </svg>}
    <div ref={host} style={{ position: "absolute", inset: 0 }} />
    {sparkles && <svg viewBox={box}><g ref={overlay} /></svg>}
    {!logo && !live && <span className="jelly-mascot-still" style={{ left: "50%", bottom: `${((y * -1 + h / 2 - 146) / h) * 100}%`, width: `${(352 / w) * 100}%`, transform: "translateX(-50%)" }}><FlatMascot size="100%" /></span>}
  </div>;
}
