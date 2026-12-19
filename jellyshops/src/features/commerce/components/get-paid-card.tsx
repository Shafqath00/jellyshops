"use client";

import { Banknote, CreditCard, ExternalLink, IdCard, Loader2, ShieldCheck } from "lucide-react";
import { Card } from "@/components/admin";

/**
 * Payments before Stripe is connected: one clear card that says what the merchant gets, what Stripe will ask for
 * and how long it takes (Shopify's "Choose a provider" screen, with one provider). Plain wording; no Stripe jargon.
 */
export function GetPaidCard({ opening, onStart }: { opening: boolean; onStart(): void }) {
  return <Card>
    <div className="jk-getpaid">
      <span className="jk-getpaid-icon" aria-hidden="true"><CreditCard size={26} /></span>
      <h2 className="jk-getpaid-title">Get paid by card</h2>
      <p className="jk-muted jk-getpaid-lead">Connect Stripe so shoppers can pay by card, Apple Pay and Google Pay. Your money is paid to your bank account. It takes about 5 minutes.</p>
      <button type="button" onClick={onStart} disabled={opening} className="jk-button jk-button-primary">
        {opening ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <ExternalLink size={14} aria-hidden="true" />}
        {opening ? "Opening Stripe…" : "Connect Stripe"}
      </button>
      <div className="jk-getpaid-asks">
        <h3 className="jk-subheading">What Stripe will ask for</h3>
        <ul className="jk-getpaid-list">
          <li><IdCard size={16} aria-hidden="true" /><span><strong>Who you are.</strong> Your name, date of birth and address, or your company details.</span></li>
          <li><Banknote size={16} aria-hidden="true" /><span><strong>Where to pay you.</strong> The bank account that receives your money.</span></li>
          <li><ShieldCheck size={16} aria-hidden="true" /><span><strong>What you sell.</strong> A line about your shop and your website address.</span></li>
        </ul>
        <p className="jk-hint">Stripe checks these details for everyone, to keep shoppers and sellers safe. You come back here when you are done. Card fees are set by Stripe and shown when you connect.</p>
      </div>
    </div>
  </Card>;
}
