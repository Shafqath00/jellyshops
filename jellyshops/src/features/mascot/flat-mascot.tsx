import { useId } from "react";
import { GLINT_PATH, GRAPE, INK, LENS_X, LILAC, LIME, asterisk, flatMascotMarkup, iconMarkup, lensTransform } from "./flat-art";
import "./mascot.css";

/**
 * The mascot as a flat drawing: SVG and CSS only, so it is light enough for loading, error and "well done" moments and
 * for phones. The moving 3D version is mascot-3d.tsx.
 */
export type MascotState = "idle" | "hello" | "busy" | "celebrate" | "oops";

const SPARKS = [[170, 250, GRAPE], [835, 235, LIME], [110, 560, LIME], [890, 580, GRAPE]] as const;

function Shades() {
  return LENS_X.map((x) => <g key={x} transform={lensTransform(x)}>
    <rect x={-17.5} y={-13.5} width={35} height={27} rx={13.5} fill={INK} />
    <path d={GLINT_PATH} fill="none" stroke="#fff" strokeOpacity={0.85} strokeWidth={2.4} strokeLinecap="round" />
  </g>);
}

export function FlatMascot({ state = "idle", size = 96, className = "" }: { state?: MascotState; size?: number | string; className?: string }) {
  const id = `jm${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return <svg className={`jelly-mascot ${className}`} data-state={state} viewBox="60 40 880 940" style={{ width: size }} aria-hidden="true" focusable="false">
    <ellipse className="jm-shadow" cx={500} cy={935} rx={300} ry={28} fill={GRAPE} opacity={0.22} />
    {state === "busy" && <g className="jm-parcel">
      <rect x={400} y={60} width={200} height={150} rx={14} fill={LILAC} stroke={INK} strokeWidth={16} />
      <path d="M500 68V202" stroke={LIME} strokeWidth={44} /><path d="M478 68V202M522 68V202" stroke={INK} strokeWidth={8} />
    </g>}
    <g className="jm-body">
      <g dangerouslySetInnerHTML={{ __html: flatMascotMarkup(id, false) }} />
      {state === "oops" ? <>
        {[405, 595].map((x) => <g key={x} className="jm-eye"><circle cx={x} cy={690} r={34} fill={INK} /><circle cx={x - 11} cy={678} r={11} fill="#fff" /></g>)}
        <g transform="translate(0 -205) rotate(-5 500 690)"><Shades /></g>
        <path className="jm-sweat" d="M800 560c44 56 50 92 0 116c-50 -24 -44 -60 0 -116Z" fill="#8fd3ff" stroke={INK} strokeWidth={14} strokeLinejoin="round" />
      </> : <g className="jm-shades"><Shades /></g>}
    </g>
    {state === "hello" && <circle className="jm-hand" cx={850} cy={620} r={52} fill={LIME} stroke={INK} strokeWidth={16} />}
    {state === "celebrate" && SPARKS.map(([x, y, colour], i) => <g key={i} transform={`translate(${x} ${y})`}>
      <path className={`jm-spark jm-spark-${i}`} d={asterisk(42)} fill="none" stroke={colour} strokeWidth={20} strokeLinecap="round" />
    </g>)}
  </svg>;
}

/** The app icon: the purple tile with the mascot leaning out of it. */
export function MascotIcon({ size, className }: { size: number; className?: string }) {
  const id = `ji${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return <svg className={className} width={size} height={size} viewBox="0 0 1000 1000" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: iconMarkup(id) }} />;
}

/** The mascot tossing a parcel while something large loads. The label is read out and shown. */
export function MascotLoader({ label, note, size = 116, className = "" }: { label: string; note?: string; size?: number; className?: string }) {
  return <div className={`jelly-mascot-loader ${className}`} role="status">
    <FlatMascot state="busy" size={size} />
    <strong>{label}</strong>
    {note && <span>{note}</span>}
  </div>;
}
