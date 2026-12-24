"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CircleCheck } from "lucide-react";
import { checkoutSettings, readableTextColour } from "@jelly/storefront-themes/runtime";
import { formatMoney } from "@/lib/domain";
import { addressWording, expectedDelivery } from "../checkout-model";
import { bagKey, forgetPaidOrder, markOrderPaid, readPaidOrder, rememberPaidOrder, type PaidOrderNote } from "../checkout-memory";
import { useCheckout, type CheckoutSection } from "../use-checkout";
import { usePaymentsReady } from "../use-payments-ready";
import { CheckoutLayout } from "./checkout-layout";
import { CheckoutEmpty, CheckoutLoading, CheckoutProblemBanner } from "./checkout-states";
import { ContactForm, DeliveryForm, StepCard, type StepState } from "./contact-delivery-form";
import { OrderSummary } from "./order-summary";
import { PaymentStep } from "./payment-step";
import { PaymentChoice } from "./payment-choice";
import "../checkout.css";
import { storePath } from "@jelly/storefront-schema";

const ORDER: CheckoutSection[] = ["contact", "delivery", "payment"];

/**
 * The one Jellyshop checkout every store and theme uses: numbered cards (details, delivery, payment) that open in
 * turn on the left, and the order summary in a narrow sticky column on the right (a folding bar at the top on phones). Looks come from tokens in
 * checkout.css; theme settings > Checkout adds the merchant's accent colour, optional fields and trust lines.
 */
export function CheckoutView({ storeSlug, settings }: { storeSlug: string; settings?: Record<string, unknown> }) {
  const choices = checkoutSettings(settings);
  const checkout = useCheckout(storeSlug, { phone: choices.phone, addressLine2: choices.addressLine2, note: choices.note });
  const router = useRouter();
  const column = useRef<HTMLDivElement>(null);
  const { store, section, prepared, delivery } = checkout;
  // A shop that can't take payments yet says so before the shopper types anything (the payment step still checks).
  const paymentsReady = usePaymentsReady(store?.id);
  // An order this tab has already paid for (Back or a refresh after paying lands here): read once in the browser.
  const [paidNote, setPaidNote] = useState<PaidOrderNote | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this tab's own storage after hydration
  useEffect(() => { setPaidNote(readPaidOrder(storeSlug)); }, [storeSlug]);

  // Move focus to the card that just opened, so keyboard and screen-reader users land on it.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    column.current?.querySelector<HTMLElement>(`#checkout-${section}-title`)?.focus();
  }, [section]);

  const accent: CSSProperties | undefined = choices.accent
    ? ({ "--checkout-primary": choices.accent, "--checkout-on-primary": readableTextColour("#ffffff", choices.accent) } as CSSProperties)
    : undefined;

  if (!store) return null;
  if (!checkout.ready) return <CheckoutLayout storeSlug={storeSlug} style={accent}><CheckoutLoading /></CheckoutLayout>;
  // Never offer to take a second payment for a bag this tab has just paid for.
  const samePaidBag = paidNote?.paid && (checkout.lines.length === 0 || bagKey(checkout.cart?.items ?? []) === paidNote.bagKey);
  if (paidNote && samePaidBag) {
    return (
      <CheckoutLayout storeSlug={storeSlug} style={accent}>
        <section className="jelly-checkout__state jelly-checkout__already-paid" aria-labelledby="already-paid-title">
          <CircleCheck size={40} aria-hidden="true" />
          <h1 id="already-paid-title" className="jelly-checkout__title">You&apos;ve already paid for this order</h1>
          <p>There&apos;s nothing more to pay. Your order and its delivery details are on your order page.</p>
          <div className="jelly-checkout__actions">
            <Link className="jelly-checkout__primary jelly-checkout__primary--inline" href={storePath(store.slug, `/order/${paidNote.publicToken}`)}>View your order</Link>
            {checkout.lines.length > 0
              ? <button type="button" className="jelly-checkout__secondary" onClick={() => { forgetPaidOrder(storeSlug); setPaidNote(null); }}>Buy these items again</button>
              : <Link className="jelly-checkout__secondary" href={storePath(store.slug, "/shop")}>Continue shopping</Link>}
          </div>
        </section>
      </CheckoutLayout>
    );
  }
  if (checkout.lines.length === 0) return <CheckoutLayout storeSlug={storeSlug} style={accent}><CheckoutEmpty shopHref={storePath(store.slug, "/shop")} /></CheckoutLayout>;

  const login = storePath(store.slug, "/account/login") + "?next=checkout";
  if (store.accountMode === "required" && !checkout.signedIn && !prepared) {
    return <CheckoutLayout storeSlug={storeSlug} style={accent}>
      {checkout.authLoading ? <CheckoutLoading /> : <section className="jelly-checkout__state">
        <h1 className="jelly-checkout__title">Sign in to check out</h1>
        <p>Your bag is saved. Sign in or create an account to continue.</p>
        <div className="jelly-checkout__actions">
          <Link className="jelly-checkout__primary jelly-checkout__primary--inline" href={login}>Sign in</Link>
          <Link className="jelly-checkout__secondary" href={storePath(store.slug, "/account/register") + "?next=checkout"}>Create account</Link>
        </div>
      </section>}
    </CheckoutLayout>;
  }

  const position = ORDER.indexOf(section);
  const stateOf = (key: CheckoutSection): StepState => (key === section ? "open" : ORDER.indexOf(key) < position ? "done" : "waiting");
  const problem = checkout.problem ? <CheckoutProblemBanner problem={checkout.problem} /> : null;
  const fee = prepared?.totals?.shippingMinor ?? checkout.discount?.shippingMinor ?? checkout.estimatedShipping;
  const shipping = fee === 0 ? "Free" : formatMoney(fee, store.currency);
  const freeNote = fee > 0 && checkout.freeDeliveryLeft ? `Spend ${formatMoney(checkout.freeDeliveryLeft, store.currency)} more for free delivery` : undefined;
  const { details } = checkout;
  const arrives = delivery ? expectedDelivery(new Date(), choices.deliveryDays) : undefined;
  const address = [details.line1, details.line2, details.city, details.region, details.postalCode, addressWording(checkout.country).countryName].filter((part) => part.trim()).join(", ");
  const formProps = { details, errors: checkout.fieldErrors, onChange: checkout.setField, onBlur: checkout.checkField, pending: checkout.pending, options: checkout.options };

  const summary = (
    <OrderSummary
      lines={checkout.lines}
      currency={store.currency}
      estimatedSubtotal={checkout.estimatedSubtotal}
      estimatedShipping={checkout.estimatedShipping}
      delivery={delivery}
      totals={prepared?.totals}
      discount={{ applied: checkout.discount, pending: checkout.discountPending, error: checkout.discountError, editable: checkout.step === "details", onApply: checkout.applyDiscount, onRemove: checkout.removeDiscount }}
      arrives={arrives}
      vatRate={store.vatRegistered ? store.vatRatePercent ?? 20 : null}
      trust={{ delivery: delivery ? store.shippingCopy || choices.deliveryNote || undefined : undefined, returns: choices.returnsNote || undefined, returnsHref: storePath(store.slug, "/pages/returns") }}
    />
  );

  return (
    <CheckoutLayout storeSlug={storeSlug} section={section} delivery={delivery} summary={summary} style={accent}>
      <div ref={column} className="jelly-checkout__steps-list">
        {paymentsReady === false && !(checkout.methods && checkout.methods.length > 0) && <div className="jelly-checkout__alert" role="status">
          <p><strong>This shop isn&apos;t taking payments yet.</strong> You can&apos;t place an order right now.{store.contactEmail ? <> Questions? Email <a className="jelly-checkout__link" href={`mailto:${store.contactEmail}`}>{store.contactEmail}</a>.</> : null}</p>
        </div>}
        <StepCard
          id="checkout-contact" number={1} title="Your details" state={stateOf("contact")}
          onEdit={() => checkout.editSection("contact")} editLabel="Change your details"
          recap={<p>{details.name} · {details.email}{details.phone ? ` · ${details.phone}` : ""}</p>}
        >
          {store.accountMode !== "guest" && !checkout.signedIn && !checkout.authLoading &&
            <p className="jelly-checkout__note jelly-checkout__note--line">Already have an account? <Link className="jelly-checkout__link" href={login}>Sign in</Link> or continue as a guest.</p>}
          <ContactForm
            {...formProps}
            delivery={delivery}
            onContinue={checkout.continueFromContact}
            remember={checkout.remember}
            onRemember={checkout.setRemember}
            usingSaved={checkout.usingSaved}
            onForget={checkout.forgetSaved}
            footer={delivery ? null : problem}
          />
        </StepCard>

        {delivery && (
          <StepCard
            id="checkout-delivery" number={2} title="Delivery" state={stateOf("delivery")}
            onEdit={() => checkout.editSection("delivery")} editLabel="Change the delivery address"
            recap={<p>{address}<br /><span className="jelly-checkout__muted">Standard delivery · {shipping}{arrives ? ` · arrives ${arrives}` : ""}</span></p>}
          >
            <DeliveryForm {...formProps} country={checkout.country} countries={checkout.countries} onCountry={checkout.setCountry} onContinue={checkout.continueToPayment} shippingMethod={{ name: "Standard delivery", price: shipping, detail: [arrives ? `Arrives ${arrives}` : "", freeNote ?? ""].filter(Boolean).join(" · ") || undefined }} footer={problem} />
          </StepCard>
        )}
        {!delivery && section !== "payment" && <p className="jelly-checkout__note jelly-checkout__note--panel">Nothing to deliver: your downloads arrive by email once you’ve paid.</p>}

        <StepCard id="checkout-payment" number={delivery ? 3 : 2} title="Payment" state={stateOf("payment")}>
          {prepared ? (
            <PaymentStep
              clientSecret={prepared.clientSecret}
              connectedAccountId={prepared.connectedAccountId}
              amountMinor={prepared.totals?.amountMinor ?? checkout.estimatedSubtotal}
              currency={store.currency}
              returnPath={storePath(store.slug, `/order/${prepared.publicToken}`)}
              billing={{ name: details.name, email: details.email }}
              onBeforePay={() => rememberPaidOrder(storeSlug, { publicToken: prepared.publicToken, email: details.email.trim(), bagKey: bagKey(checkout.cart?.items ?? []), paid: false })}
              onPaid={() => {
                markOrderPaid(storeSlug, prepared.publicToken);
                checkout.clearBag();
                // Replace, not push: Back from the confirmation must not land on a payment form for this order.
                router.replace(storePath(store.slug, `/order/${prepared.publicToken}?paid=1`));
              }}
            />
          ) : section === "payment" && checkout.methods && checkout.methods.length > 0 ? (
            <PaymentChoice
              methods={checkout.methods}
              cardAvailable={paymentsReady !== false}
              currency={store.currency}
              pending={checkout.pending}
              problem={checkout.problem}
              onCard={() => { void checkout.prepareCard(); }}
              onPlace={async (method) => {
                const token = await checkout.placeManual(method);
                if (!token) return;
                checkout.clearBag();
                router.replace(storePath(store.slug, `/order/${token}`));
              }}
            />
          ) : null}
        </StepCard>
      </div>
    </CheckoutLayout>
  );
}
