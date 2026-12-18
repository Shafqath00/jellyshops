import { RotateCw } from "lucide-react";
import type { ReactNode } from "react";

function ShopSign({ busy }: { busy: boolean }) {
  return <svg className="jk-shop-sign" viewBox="0 0 144 108" aria-hidden="true">
    <ellipse cx="72" cy="96" rx="56" ry="5" fill="var(--jk-border)" />
    <g stroke="var(--jk-ink)" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
      <rect x="30" y="34" width="84" height="60" rx="6" fill="white" />
      <rect x="42" y="57" width="25" height="37" rx="3" fill="var(--jk-lime)" />
      <path d="M60 74v4M23 94h98" />
      <path fill="white" d="M22 36l10-21h80l10 21v4a10 10 0 0 1-20 0 10 10 0 0 1-20 0 10 10 0 0 1-20 0 10 10 0 0 1-20 0 10 10 0 0 1-20 0z" />
      <path fill="var(--jk-blue)" d="M22 36l10-21h16l-6 21v4a10 10 0 0 1-20 0zM62 36l2-21h16l2 21v4a10 10 0 0 1-20 0zM102 36l-6-21h16l10 21v4a10 10 0 0 1-20 0z" />
      <g className="jk-shop-placard">
        <path d="M82 66l10-10 10 10" fill="none" />
        <rect x="76" y="65" width="32" height="21" rx="5" fill="var(--jk-lime)" />
        {busy ? [85, 92, 99].map(x => <circle key={x} cx={x} cy="76" r="2" stroke="none" fill="var(--jk-ink)" />)
          : <path d="M92 70v6m0 5h.01" />}
      </g>
    </g>
  </svg>;
}

export function ShopStatus({ title, description, fullPage, busy = false, onRetry, children }: {
  title: string;
  description: ReactNode;
  fullPage?: boolean;
  busy?: boolean;
  onRetry?: () => void;
  children?: ReactNode;
}) {
  return <div className={fullPage ? "jk-opening jk-shop-status is-full" : "jk-shop-status"}>
    <section className="jk-shop-message">
      <ShopSign busy={busy} />
      <div role={busy ? "status" : "alert"}>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {onRetry && <button type="button" className="jk-button jk-button-primary" disabled={busy} onClick={onRetry}>
        {busy ? <span className="jk-spinner" aria-hidden="true" /> : <RotateCw size={16} aria-hidden="true" />}
        {busy ? "Retrying…" : "Retry"}
      </button>}
      {children}
    </section>
  </div>;
}
