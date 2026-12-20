"use client";

import { useState } from "react";
import { Banner, Button, Card, ConfirmDialog, useToast } from "@/components/admin";
import { isManualMethod, METHOD_COPY, useManualOrderApi } from "./api";

interface ManualOrderCardProps {
  orderId: string;
  paymentMethod: unknown;
  /** The order's status, for example AWAITING_PAYMENT, SHIPPED, CANCELLED. */
  status: string;
  paymentStatus: string | undefined;
  /** What the shopper still owes, already formatted for the shop's currency. */
  amountDue: string;
  canManage: boolean;
  onChanged: () => void;
}

/**
 * Orders paid outside the card form (bank transfer, cash on delivery, pay in store): says what is owed and lets the shop
 * mark the order paid when the money arrives, or cancel it while it is still waiting. Draws nothing for card orders.
 */
export function ManualOrderCard({ orderId, paymentMethod, status, paymentStatus, amountDue, canManage, onChanged }: ManualOrderCardProps) {
  const api = useManualOrderApi();
  const toast = useToast();
  const [confirming, setConfirming] = useState<"paid" | "cancel" | null>(null);
  if (!isManualMethod(paymentMethod)) return null;
  const closed = status === "CANCELLED" || status === "REFUNDED";
  const paid = paymentStatus === "PAID";
  const name = METHOD_COPY[paymentMethod].name;
  if (closed && !paid) return null;
  const awaiting = status === "AWAITING_PAYMENT";

  async function markPaid() {
    await api?.markPaid(orderId);
    toast("Marked as paid.");
    onChanged();
  }
  async function cancel() {
    await api?.cancel(orderId);
    toast("Order cancelled. Its items are back on sale.");
    onChanged();
  }

  return (
    <Card title={paid ? `Paid by ${name.toLowerCase()}` : `Waiting for ${name.toLowerCase()}`}>
      {paid ? <p>The payment has been recorded.</p> : (
        <>
          <p><strong>{amountDue}</strong> still to be paid.</p>
          <p className="jk-help">{paymentMethod === "bank_transfer"
            ? "Check your bank for a payment with the order number as its reference. Mark the order paid when it arrives; if it doesn't, the order is cancelled when its hold ends and the items go back on sale."
            : paymentMethod === "cash_on_delivery"
              ? "You can confirm and send this order now. Mark it paid once the courier has handed over the cash."
              : "You can get this order ready now. Mark it paid when the shopper pays in store."}</p>
          {!canManage && <Banner tone="info">You can look at this order but not change it.</Banner>}
          {canManage && (
            <div className="jk-row">
              <Button variant="primary" onClick={() => setConfirming("paid")}>Mark as paid</Button>
              {awaiting && <Button variant="destructive-quiet" onClick={() => setConfirming("cancel")}>Cancel order</Button>}
            </div>
          )}
        </>
      )}
      <ConfirmDialog
        open={confirming === "paid"} onOpenChange={(open) => !open && setConfirming(null)}
        title="Mark this order as paid?" description={<p>{amountDue} will be recorded as received by {name.toLowerCase()}. The shopper gets their order confirmation.</p>}
        confirmLabel="Mark as paid" onConfirm={markPaid}
      />
      <ConfirmDialog
        open={confirming === "cancel"} onOpenChange={(open) => !open && setConfirming(null)}
        title="Cancel this order?" description={<p>The shopper is told it has been cancelled and the items go back on sale. This can&apos;t be undone.</p>}
        confirmLabel="Cancel order" destructive onConfirm={cancel}
      />
    </Card>
  );
}
