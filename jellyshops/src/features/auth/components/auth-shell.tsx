"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import "@/features/brand/brand.css";
import { geist, geistMono } from "@/features/brand/fonts";
import { JellyShopLogo } from "@/features/brand/logo";
import { useReducedMotion } from "@/features/brand/motion";
import { Mascot3D, type MascotHandle } from "@/features/mascot/mascot-3d";
import { WIDE_SHOW } from "@/features/mascot/mascot-moves";
import { react, useMascotShow } from "@/features/mascot/use-mascot-show";
import styles from "./merchant-auth.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * The mascot beside the form: it climbs out of the app icon, runs its shop, watches the email being typed, looks away
 * from passwords and nods when the form is sent. Decorative, and only drawn where there is room for it.
 */
function AuthVisual() {
  const reduced = useReducedMotion();
  const mascot = useRef<MascotHandle>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [out, setOut] = useState(false);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (!live) return;
    let ready = 0;
    const climb = window.setTimeout(() => { ready = window.setTimeout(() => setOut(true), mascot.current?.emerge() ?? 0); }, 900);
    return () => { window.clearTimeout(climb); window.clearTimeout(ready); };
  }, [live]);
  useMascotShow(mascot, out && !typing, WIDE_SHOW, { first: 1500 });

  useEffect(() => {
    const watch = (event: Event) => {
      const field = event.target;
      if (!(field instanceof HTMLInputElement) || field.type === "checkbox") return;
      setTyping(true);
      // Never watches a password, shown or hidden.
      if (/password/i.test(field.name) || field.type === "password") { mascot.current?.look(0.95, 0.55, 60_000); return; }
      const box = field.getBoundingClientRect();
      mascot.current?.lookAt(box.left + Math.min(box.width, 16 + field.value.length * 8), box.top + box.height / 2, 60_000);
    };
    const stop = () => { setTyping(false); mascot.current?.look(0, 0, 300); };
    const sent = () => { mascot.current?.look(0, 0, 300); mascot.current?.gesture("nod"); };
    document.addEventListener("focusin", watch);
    document.addEventListener("input", watch);
    document.addEventListener("focusout", stop);
    document.addEventListener("submit", sent);
    return () => {
      document.removeEventListener("focusin", watch);
      document.removeEventListener("input", watch);
      document.removeEventListener("focusout", stop);
      document.removeEventListener("submit", sent);
    };
  }, []);

  return (
    <aside className={styles.art} aria-hidden="true" inert>
      <div className={styles.artCopy}>
        <p className={styles.eyebrow}>Jellyshop</p>
        <p className={styles.artTitle}>Launch your store.<br /><span>Sell from day one.</span></p>
      </div>
      <div className={styles.artStage} onPointerEnter={() => react(mascot.current)}>
        <Mascot3D ref={mascot} logo={!reduced && live !== false} onReady={setLive} className={styles.artMascot} />
      </div>
      <p className={styles.artNote}>Free trial · No card needed · Live in minutes</p>
    </aside>
  );
}

export function MerchantAuthShell({ title, eyebrow, subtitle, children }: {
  title: string; eyebrow?: string; subtitle: string; children: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <div data-brand className={`${styles.shell} ${geist.variable} ${geistMono.variable}`}>
      <div className={styles.column}>
        <header className={styles.header}>
          <Link href="/" className={styles.logo}><JellyShopLogo height={24} /></Link>
        </header>
        <main className={styles.main}>
          <motion.section
            className={styles.panel}
            aria-labelledby="auth-title"
            initial={reduced ? false : { y: 12 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <div className={styles.intro}>
              {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
              <h1 id="auth-title">{title}</h1>
              <p className={styles.subtitle}>{subtitle}</p>
            </div>
            {children}
          </motion.section>
        </main>
        <footer className={styles.footer}>
          <span>© {new Date().getFullYear()} Jelly Labs</span>
          <Link href="/">Back to home</Link>
        </footer>
      </div>
      <AuthVisual />
    </div>
  );
}
