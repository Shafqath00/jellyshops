"use client";
import { AdminPage } from "@/components/admin";
import { MerchantPaymentsPanel } from "@/features/commerce/components/merchant-payments-panel";

/** Settings > Payments: the same payments panel as the main Payments page, beside the settings list. */
export default function PaymentSettingsPage() {
  return <AdminPage title="Payments" width="narrow" description="Check that you can take card payments and that payouts reach your bank. Payments run through Stripe.">
    <MerchantPaymentsPanel />
  </AdminPage>;
}
