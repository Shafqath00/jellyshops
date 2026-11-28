"use client";
import Link from "@/features/admin/admin-routing";
import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink, LogOut } from "lucide-react";
import { storeUrl } from "@jelly/storefront-schema";

export function storeInitial(name: string) {
  return name.trim().charAt(0) || "J";
}

/**
 * Account button at the right of the top bar: who is signed in, view the store, sign out. The store itself (switch,
 * create, settings) lives in the store switcher at the top of the sidebar.
 */
export function AccountMenu({ storeSlug, email, onSignOut }: { storeSlug: string; email?: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const initial = (email?.trim().charAt(0) || "A").toUpperCase();
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => { document.removeEventListener("keydown", close); document.removeEventListener("pointerdown", close); };
  }, [open]);
  return <div className="admin-account" ref={ref}>
    <button type="button" className="admin-topbar-button admin-account-trigger" aria-expanded={open} aria-controls={id} aria-label={email ? `Your account: ${email}` : "Your account"} onClick={() => setOpen((value) => !value)}>
      <span className="admin-avatar admin-account-avatar" aria-hidden="true">{initial}</span>
    </button>
    {open && <div className="admin-account-menu" id={id}>
      <div className="admin-account-head"><span className="admin-avatar admin-account-avatar" aria-hidden="true">{initial}</span>
        <div className="min-w-0"><strong>Signed in as</strong>{email && <span>{email}</span>}</div></div>
      <Link href={storeUrl(storeSlug)} className="admin-account-item" onClick={() => setOpen(false)}><ExternalLink size={16} aria-hidden="true" />View your store</Link>
      <button type="button" className="admin-account-item" onClick={() => { setOpen(false); onSignOut(); }}><LogOut size={16} aria-hidden="true" />Sign out</button>
    </div>}
  </div>;
}
