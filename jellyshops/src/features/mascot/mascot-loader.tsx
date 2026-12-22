"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { JugglingMascot } from "./juggling-mascot";

const WAITING = ["Still working on it…", "Taking a little longer than usual…", "Thanks for waiting…"];
const tidy = (label: string) => `${label.replace(/(…|\.+)$/, "")}…`;

/** The label, which changes after a while so a slow page doesn't look stuck. */
function Words({ label, note }: { label: string; note?: string }) {
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setWaited((count) => count + 1), 6000);
    return () => window.clearInterval(timer);
  }, []);
  const line = waited ? WAITING[(waited - 1) % WAITING.length] : note;
  return <>
    <strong>{tidy(label)}</strong>
    <span className="jelly-loader-dots"><i /><i /><i /></span>
    {line && <span key={line} className="jelly-loader-note">{line}</span>}
  </>;
}

/** A whole screen (or panel) waiting: the busy mascot with what is loading written under it. */
export function MascotLoader({ label, note, size = 150, className = "" }: { label: string; note?: string; size?: number; className?: string }) {
  return <div className={`jelly-loader ${className}`} role="status">
    <span className="sr-only">{tidy(label)}</span>
    <div className="jelly-loader-inner" aria-hidden="true"><JugglingMascot size={size} /><Words label={label} note={note} /></div>
  </div>;
}

/* One mascot at a time: a page often has several grey placeholders, and only the first gets the mascot. */
type Seat = { small: boolean };
let seats: Seat[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

const Outlined = createContext(false);
/** Grey outlines inside another outline leave the mascot to the outer one. */
export function MascotOutline({ children }: { children: ReactNode }) { return <Outlined value>{children}</Outlined>; }

/**
 * The mascot over a grey outline of the page (put it inside an element with the class `jelly-loading`). The outline
 * keeps the page from jumping when the content arrives. `small` is for a single card or list, `screen` covers the window.
 */
export function LoadingMascot({ label, size = "page" }: { label: string; size?: "small" | "page" | "screen" }) {
  const small = size === "small", outlined = useContext(Outlined);
  const [seat] = useState<Seat>(() => ({ small }));
  useEffect(() => {
    if (outlined) return;
    seats = [...seats, seat]; changed();
    return () => { seats = seats.filter((item) => item !== seat); changed(); };
  }, [outlined, seat]);
  const shown = useSyncExternalStore(subscribe, () => (seats.find((item) => !item.small) ?? seats[0]) === seat, () => !small);
  if (outlined || !shown) return null;
  return <div className="jelly-loading-mascot" data-size={size} aria-hidden="true">
    <div className="jelly-loader-inner"><JugglingMascot size={small ? 64 : 132} />{!small && <Words label={label} />}</div>
  </div>;
}
