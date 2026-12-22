"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GRAPE, INK, LILAC, LIME, asterisk, flatMascotMarkup } from "./flat-art";
import { Shades } from "./flat-mascot";
import "./mascot.css";

const LINE = { stroke: INK, strokeWidth: 16, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const PINK = "#ff8fb1", GOLD = "#ffd23f";
const STAR = "M0-92 27-32 92-26 43 18 57 82 0 48-57 82-43 18-92-26-27-32Z";
const HEART = "M0 78C-88 20-94-20-84-46-66-86-18-80 0-44 18-80 66-86 84-46 94-20 88 20 0 78Z";

/** What it tosses, one after another. Each is drawn around 0,0. */
const GOODS = [
  { colour: LILAC, art: <><rect x={-88} y={-68} width={176} height={136} rx={16} fill={LILAC} {...LINE} /><path d="M0-62V62" stroke={LIME} strokeWidth={38} /><path d="M-19-62V62M19-62V62" stroke={INK} strokeWidth={8} /></> },
  { colour: GOLD, art: <path d={STAR} fill={GOLD} {...LINE} /> },
  { colour: LIME, art: <><circle r={78} fill={LIME} {...LINE} /><path d={asterisk(34)} stroke={INK} strokeWidth={15} strokeLinecap="round" /></> },
  { colour: PINK, art: <path d={HEART} fill={PINK} {...LINE} /> },
  { colour: GRAPE, art: <><path d="M0-96 66-40V72Q66 86 52 86H-52Q-66 86-66 72V-40Z" fill={LIME} {...LINE} /><circle cy={-42} r={12} fill={INK} /><path d="M-24 46 24-6M-22 0h2M20 40h2" {...LINE} strokeWidth={13} /></> },
];
const BURST = [-150, -118, -90, -62, -30].map((angle) => (angle * Math.PI) / 180);
const WORDS = ["Boop!", "Hehe, that tickles!", "Hi there!", "Again, again!", "Wheeee!"];

const POKES: Record<"hop" | "squish" | "spin", { frames: Keyframe[]; ms: number }> = {
  squish: { ms: 620, frames: [{ transform: "none" }, { transform: "scale(1.16,.8)", offset: 0.22 }, { transform: "scale(.93,1.08)", offset: 0.5 }, { transform: "scale(1.03,.97)", offset: 0.75 }, { transform: "none" }] },
  hop: { ms: 760, frames: [{ transform: "none" }, { transform: "scale(1.1,.88)", offset: 0.15 }, { transform: "translateY(-150px) rotate(-6deg)", offset: 0.48 }, { transform: "scale(1.1,.88)", offset: 0.8 }, { transform: "none" }] },
  spin: { ms: 1000, frames: [{ transform: "none" }, { transform: "scale(1.1,.86)", offset: 0.14 }, { transform: "translateY(-170px) scaleX(-1)", offset: 0.4 }, { transform: "translateY(-170px) scaleX(1)", offset: 0.6 }, { transform: "scale(1.12,.86)", offset: 0.84 }, { transform: "none" }] },
};
const calm = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The mascot keeping itself busy while something loads: it tosses parcels, stars, coins and hearts and catches them in
 * its awning. It watches the pointer, waves when pointed at, and hops, squishes or twirls (with a word) when tapped.
 * Only a bit of fun, so it is hidden from screen readers and never takes keyboard focus.
 */
export function JugglingMascot({ size = 132 }: { size?: number }) {
  const id = `jg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const root = useRef<HTMLSpanElement>(null), body = useRef<SVGGElement>(null);
  const [caught, setCaught] = useState(0), [pokes, setPokes] = useState(0), [word, setWord] = useState<string | null>(null);

  // Its shades and body turn towards the pointer.
  useEffect(() => {
    let frame = 0;
    const follow = (event: PointerEvent) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const element = root.current;
        if (!element) return;
        const box = element.getBoundingClientRect();
        const toward = (distance: number) => Math.max(-1, Math.min(1, distance / 260)).toFixed(3);
        element.style.setProperty("--look-x", toward(event.clientX - box.left - box.width / 2));
        element.style.setProperty("--look-y", toward(event.clientY - box.top - box.height * 0.65));
      });
    };
    window.addEventListener("pointermove", follow, { passive: true });
    return () => { window.removeEventListener("pointermove", follow); cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => {
    if (!word) return;
    const timer = window.setTimeout(() => setWord(null), 1300);
    return () => window.clearTimeout(timer);
  }, [word, pokes]);

  function poke() {
    const move = POKES[pokes % 5 === 4 ? "spin" : pokes % 2 ? "hop" : "squish"];
    setWord(WORDS[pokes % WORDS.length]);
    setPokes(pokes + 1);
    if (!calm()) body.current?.animate?.(move.frames, { duration: move.ms, easing: "ease-in-out" });
  }

  const goods = GOODS[caught % GOODS.length], last = GOODS[(caught + GOODS.length - 1) % GOODS.length];
  return <span ref={root} className="jelly-juggler" style={{ width: size }} data-happy={word ? "" : undefined} aria-hidden="true" onPointerDown={poke}>
    {word && <span key={pokes} className="jelly-juggler-word">{word}</span>}
    <svg viewBox="0 -190 1000 1170" focusable="false">
      <ellipse className="jg-shadow" cx={500} cy={935} rx={300} ry={28} fill={GRAPE} opacity={0.22} />
      <g transform="translate(500 250)">
        <g className="jg-toss" onAnimationIteration={(event) => { if (event.target === event.currentTarget) setCaught((count) => count + 1); }}>
          <g className="jg-turn">{goods.art}</g>
        </g>
      </g>
      <g className="jg-lean"><g ref={body} className="jg-poke"><g className="jg-body">
        <g dangerouslySetInnerHTML={{ __html: flatMascotMarkup(id, false) }} />
        <g className="jg-blush" fill={PINK}><ellipse cx={318} cy={765} rx={42} ry={24} /><ellipse cx={682} cy={765} rx={42} ry={24} /></g>
        <g className="jg-gaze"><g className="jg-peek"><Shades /></g></g>
        {[[150, "l"], [850, "r"]].map(([x, side]) => <circle key={side} className={`jg-hand jg-hand-${side}`} cx={x} cy={650} r={48} fill={LIME} stroke={INK} strokeWidth={16} />)}
      </g></g></g>
      {caught > 0 && <Burst key={`c${caught}`} colour={last.colour} y={230} />}
      {pokes > 0 && <Burst key={`p${pokes}`} colour={PINK} y={330} hearts />}
    </svg>
  </span>;
}

function Burst({ colour, y, hearts = false }: { colour: string; y: number; hearts?: boolean }) {
  return <g transform={`translate(500 ${y})`}>
    {BURST.map((angle, i) => <g key={angle} className="jg-burst" style={{ "--to-x": `${Math.cos(angle) * (hearts ? 430 : 300)}px`, "--to-y": `${Math.sin(angle) * (hearts ? 330 : 190)}px` } as React.CSSProperties}>
      {hearts ? <path d={HEART} transform={`scale(${i % 2 ? 0.42 : 0.55})`} fill={colour} {...LINE} strokeWidth={20} /> : <path d={asterisk(26)} stroke={i % 2 ? GRAPE : colour} strokeWidth={14} strokeLinecap="round" />}
    </g>)}
  </g>;
}
