"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/admin";
import Link from "@/features/admin/admin-routing";
import { createAdminApi } from "@/features/admin/api/admin-api";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";
import { launchChecklist, launchItemsMissing, type LaunchItem } from "../launch-checklist";

/**
 * "Before you go live": the list of things a shop should have before shoppers see it, shown when the owner presses
 * Publish and something is missing. The owner can go and fix things, or publish anyway (a design change on a live
 * shop should never be held up by an unrelated setting).
 */
export function LaunchChecklistDialog({ items, open, onFix, onPublishAnyway }: {
  items: LaunchItem[]; open: boolean; onFix(): void; onPublishAnyway(): void;
}) {
  const missing = items.filter((item) => !item.done).length;
  return <DialogPrimitive.Root open={open} onOpenChange={(value) => { if (!value) onFix(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="jk-overlay" />
      <DialogPrimitive.Content className="jk-dialog jk-launch-dialog">
        <DialogPrimitive.Title className="jk-dialog-title">Before you go live</DialogPrimitive.Title>
        <div className="jk-dialog-body">
          <DialogPrimitive.Description className="jk-muted">
            {missing === 1 ? "One thing is" : `${missing} things are`} still to do. Shoppers will see your design as soon as you publish.
          </DialogPrimitive.Description>
          <ul className="jk-launch-list">
            {items.map((item) => <li key={item.id} data-done={item.done || undefined}>
              {item.done ? <CheckCircle2 aria-hidden="true" className="jk-launch-icon" /> : <Circle aria-hidden="true" className="jk-launch-icon" />}
              <span className="jk-launch-text">
                <strong>{item.label}</strong>
                {item.done ? <span className="sr-only">(done)</span> : <span className="jk-muted">{item.why}</span>}
              </span>
              {!item.done && <Link href={item.href} className="jk-link jk-launch-action" onClick={onFix}>{item.action}</Link>}
            </li>)}
          </ul>
        </div>
        <div className="jk-dialog-footer">
          <DialogPrimitive.Close asChild><button type="button" className="jk-button">Not yet</button></DialogPrimitive.Close>
          <Button variant="primary" onClick={onPublishAnyway}>Publish anyway</Button>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}

/**
 * The check the editor runs before publishing: resolves true to go ahead. Nothing missing (or the setup could not be
 * read) goes straight through; otherwise the dialog asks.
 */
export function useLaunchCheck(): { beforePublish(): Promise<boolean>; dialog: ReactNode } {
  const { session, activeStore } = useAuth();
  const [items, setItems] = useState<LaunchItem[] | null>(null);
  const answer = useRef<((go: boolean) => void) | null>(null);
  const api = useMemo(() => session ? createAdminApi({ baseUrl: authApiOrigin(), token: session.access_token }) : null, [session]);

  const beforePublish = useCallback(async () => {
    if (!api || !activeStore) return true;
    let list: LaunchItem[];
    try {
      list = launchChecklist((await api.getSummary(activeStore.id)).setup, activeStore.billing);
    } catch {
      return true;
    }
    if (!launchItemsMissing(list)) return true;
    return new Promise<boolean>((resolve) => { answer.current = resolve; setItems(list); });
  }, [api, activeStore]);

  const settle = (go: boolean) => { answer.current?.(go); answer.current = null; setItems(null); };
  const dialog = <LaunchChecklistDialog items={items ?? []} open={items !== null} onFix={() => settle(false)} onPublishAnyway={() => settle(true)} />;
  return { beforePublish, dialog };
}
