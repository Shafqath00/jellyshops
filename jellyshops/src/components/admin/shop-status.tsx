import { JugglingMascot } from "@/features/mascot/juggling-mascot";
import { RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { FlatMascot } from "@/features/mascot/flat-mascot";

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
      {busy ? <JugglingMascot size={132} /> : <FlatMascot state="oops" size={132} />}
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
