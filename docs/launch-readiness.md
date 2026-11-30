# Jellyshop launch-readiness audit

Date: 28–29 November 2026. Branch `redesign/jelly-shop-ui`.
Method: a walk-through as a new store owner in the running app (local frontend on port 3210 + local backend on 3001, against the **staging** database, Stripe **test mode**), plus a read of the code. Screenshots are in [`docs/launch-readiness/`](launch-readiness/).

This is not legal advice. Items marked **legal review** need a solicitor or compliance adviser.

---

## 1. Summary

**Verdict: not ready to launch yet.** The core building blocks are strong: the editor, products, discounts, checkout and order handling all work, and the admin is clean and mostly plain-language. But a newcomer following the obvious path today would open a store that:

- **takes payment at the wrong price** (Stripe checkout charges £19, not £15);
- **sends no order confirmation email** unless they find and switch on a setting marked "in preview";
- **shows no policies, contact details or business details**: the footer has no links, and the policy pages are drafts;
- **charges no VAT and shows no VAT wording**;
- **can't use its own domain**, and ships only to its own country at one flat price.

All of these are fixable. Most are a few days' work each.

| | Estimate |
| --- | --- |
| Distance to a launch-ready MVP (UK small sellers) | About **75%** of the way there. The blockers are roughly 3–5 weeks of focused work for one developer, plus legal review in parallel. |
| Distance to Shopify overall (breadth of features) | About **25–30%**. Jellyshop covers Shopify's core "make a shop and sell" loop. It doesn't yet cover multi-channel selling, POS, apps, taxes, markets, shipping labels, analytics, staff or B2B. |

---

## 2. New-user journey (section 1 of the brief)

Legend: **Pass** works and is clear · **Pass with issues** works but has problems · **Fail** can't be completed or is unsafe · **Not tested**, with the reason.

| # | Step | Result | Notes |
| --- | --- | --- | --- |
| 1 | Sign up and onboard | **Not tested in the browser** (existing account used, because I can't submit passwords to Supabase). Wording **fail**. | The sign-up screens said "Start free" and "Free plan · No card needed" (**fixed**, now "free trial"). The marketing home page advertised three plans, £0, £19 and £49, and a free Starter plan; **fixed 2026-11-30** (owner-approved wording): one plan, 14-day free trial with no card, then £15 a month or £150 a year, buttons say "Start free trial". The trial is **14 days** in code and in the Terms; the brief says 15. Onboarding was covered by `e2e/onboarding.spec.ts` on 15 November. |
| 2 | Create a store and pick a template | **Pass with issues** | Works, and the second store correctly got no trial (trial-abuse protection works). The page said the address would be `jelly.shop/…` (**fixed**, now `jellyshop.io/…`). The "Create new store" page lists 7 designs with names only: **no preview**, and the default is "Choose later". Store designs lists 9; Fresh Market, Artisan Boutique and Harbour are missing from the create page. Minimal is tagged "Fashion" on one page and "Any shop" on the other. The design preview shows "Jelly Minimal", not the shop's name. |
| 3 | Customise in the editor | **Pass** (short check; the editor has had extensive earlier QA) | The edit autosaved and the preview updated with the shop name. The label "Use store data" on the hero means nothing to a beginner. |
| 4 | Products, collections, discounts | **Pass with issues** | Product with Size S/M/L, price and stock: clear, with a good "Ready to sell?" card. After saving, the variant table showed S, L, M (**fixed**). Discount: the type picker and form are very clear, but after **Save** the form stayed open showing "Another discount already uses this code" even though it had saved (**fixed**, a race with the code check). **Not tested:** photo upload (the browser pane can't attach files) and collections (time). |
| 5 | Site preferences | **Pass with issues** | The tabs are clear. **All four policy pages (refund, privacy, terms, shipping) are installed as drafts**, as are About and FAQ. |
| 6 | Payments, shipping, taxes, domain | **Fail** | Payments only offers "Connect Stripe", which is Stripe's hosted onboarding and wasn't done (it's the owner's step). Shipping is **one flat price, delivery only to the shop's own country**, with no free-shipping threshold. **No tax/VAT settings. No domain settings.** Settings has no Taxes, Domains or Staff pages. |
| 7 | Launch and visit as a customer | **Pass with issues (legal blockers)** | Publish works in one click, with a tiny "Published" note and no "view your store" link or pre-launch checklist. Password protection is off by default, so the shop is public immediately, even though it "Needs a plan" and can't take payments. **The live footer has no links: no policies, no contact, no business name or address.** The hero's "Our story" button goes to a 404 (`/about` is a draft). |
| 8 | First test order | **Partly tested** | Bag, guest checkout, address form and discount code work (£25.00 → £22.50 with AUDIT10). **Payment not tested:** the shop has no Stripe account, and the shopper only learns "This shop isn't taking payments yet. Please contact the shop" on step 2, after typing all their details, with no way to contact the shop. **Bug (fixed 2026-11-30):** a product with no photo showed a random Unsplash dessert photo in checkout (`features/commerce/api/client.ts`); it now shows no photo. A product with no photo also left half the product page blank (stacked/grid photo layouts drew nothing); it now shows a "No photo available" box (fixed 2026-11-30). No VAT line at checkout. |
| 9 | Manage the order | **Pass with issues** (on an existing test order in store "new") | Create shipment with carrier + tracking works, the order moves to Shipped and the shipping email is queued. Issues: (a) **order management must first be switched on** ("Order workspace is in preview" banner on Orders), otherwise **no customer emails are sent at all**; (b) shipment item quantities started at 0 instead of "all" (**fixed**: they start at what is left to send); (c) the carrier is free text; (d) email failures show raw provider text ("550 Invalid `to` field…"); (e) the timeline used US dates (**fixed**) and said "Jelly will try again" (**fixed**); (f) the refund dialog says "processed against captured payments". Refund not executed (to keep your test data). In this setup the page took 5–15 s to reload after an action; not confirmed as a bug. |
| 10 | Trial end, upgrade, payment failure, second store | **Fail (price)**, rest partly | Second store via the switcher: **pass**. Upgrade: "Choose a plan" opens Stripe test checkout at **£19.00 per month**, so `STRIPE_BILLING_PRICE_ID` still points at the old price (not subscribed). The billing page labels a brand-new shop "Expired" and says "Choose a plan to open it to shoppers" while it's already open (`BILLING_ENFORCED=false`). Trial end, payment failure and Stripe retries were proven with a Stripe test clock on 24 November (not re-run). Switching store lands on Home instead of the same page. |
| — | Phone, light/dark, collapsed sidebar | **Pass** | Admin and storefront at 375px: no sideways scroll, no broken images. The top-bar search box is cut off on phones ("Search pag…"). The sidebar rail and light/dark switch work. |

### Bugs found

| Sev. | Bug | Steps to reproduce | Status |
| --- | --- | --- | --- |
| **Blocker** | Subscription checkout charges £19/month | Settings → Plan and billing → Choose a plan → Stripe page shows £19.00 | Open: create £15/£150 prices in Stripe and update `STRIPE_BILLING_PRICE_ID` / `_ANNUAL_PRICE_ID` (and `PLAN_PRICES`) everywhere they're set ([screenshot](launch-readiness/10-stripe-checkout-19-pounds.jpg)) |
| **Blocker** | No order emails unless "order workspace" is switched on | New shop → place a paid order → no `OrderNotification` row; `jelly_queue_notification` returns early when `StoreOrderManagementSettings.enabled` is not true (off by default) | **Fixed in code** (migration `20261129000000_order_emails_default_on.sql`): on unless switched off. Needs applying to staging/production and a backend deploy |
| **Blocker** | Policy, About and FAQ pages installed as drafts; footer shows no legal links | Create a shop → publish → footer has no links; `/about` is a 404 | **Partly fixed:** business name, address, email and phone now show under the footer (Settings > General), and the home setup guide has "Add your business address" and "Publish your shop policies" steps. Policies still start as drafts on purpose: the owner should read them before they go live |
| High | Marketing site advertises a free plan and £19/£49 tiers | Visit `/` → pricing and FAQ | **Fixed** 2026-11-30: one plan card, trial, £15/£150, FAQ "How much does it cost?" (`home-content.ts` `plan`) |
| High | Shopper only learns the shop can't take payments after entering their details | Shop without Stripe → checkout step 2 | **Fixed**: checkout says so at the top, before any details are typed, with the shop's email ([screenshot](launch-readiness/15-checkout-payments-off-notice.jpg)). Add to cart still shows |
| Medium | Product without a photo shows an unrelated stock photo at checkout | Product with no photo → bag → checkout | **Fixed** 2026-11-30: no stock photo at checkout; the product page shows a "No photo available" box instead of a blank half ([screenshot](launch-readiness/08-checkout-no-payments-wrong-photo.jpg)) |
| Medium | Shipment quantities default to 0 | Order → Create shipment | **Fixed** 2026-11-30: start at what is left to send (`features/commerce/shipment-quantities.ts`) |
| Medium | Setup guide marked "Set your delivery charge" done when it was never set (£0 default) | New shop → Home | **Fixed**: done once a charge or delivery details are saved |
| Medium | Old "Payment pending" orders (18 Nov, 21 Oct) never expire in store "new" | Orders → Waiting for payment | Open: check that the sweeper runs on the deployed API |
| Medium | Email preview uses USD for every store | Settings → Notifications → Preview email | **Fixed** 2026-11-30: preview uses the shop's currency |
| Low | Discount form showed a false "code already used" after saving | Create discount, type a code and save straight away | **Fixed** |
| Low | Variant rows out of order after saving (S, L, M) | Product with sizes → save → reload | **Fixed** |
| Low | "jelly.shop/…" shown as the store address | Create new store / onboarding | **Fixed** |
| Low | Order timeline in US date format; "Jelly" name in messages | Order page timeline | **Fixed** |
| Low | Sign-up screens said "Free plan" | `/signup` | **Fixed** |
| Low | Raw email provider errors shown to owners | Order with a failed email | **Fixed** 2026-11-30: the order timeline and Customer emails show one plain sentence (`features/commerce/email-error.ts`, e.g. "The customer's email address doesn't accept messages. Check it for typos"); the raw text stays on the server |
| Low | A store made with "Add another store" has no contact email, and General shows "Country and currency: ." empty | Create new store → Settings > General | **Fixed** 2026-11-30: new stores start with the owner's sign-in email as contact email. The empty country was the page reader skipping bold text (it showed "GB · GBP"); now reads "Country: United Kingdom. Prices in GBP." |

---

## 3. Launch readiness: legal and operational (section 2 of the brief)

| Area | Status | Detail |
| --- | --- | --- |
| Store legal pages (privacy, terms, refund/returns, shipping) | **Partial: blocker** | Templates exist (`features/store-preferences/policy-templates.ts`), with a "not legal advice" note, but they're installed as drafts and nothing prompts the owner to publish them. Published policies are linked in the footer and checkout; unpublished ones show nothing. **Legal review:** template wording vs Consumer Contracts Regulations 2013 (14-day cancellation, model cancellation form, who pays return postage), Consumer Rights Act 2015, UK GDPR privacy notice contents. |
| Business details on the store | **Missing: blocker (legal review)** | Legal name and address are stored (Site preferences → Business details) but only appear in hidden search data, not on the page. The UK E-Commerce Regulations 2002 require name, geographic address, email and (where relevant) company and VAT numbers to be easily accessible. |
| Cookie consent | **Pass** | The banner appears only when tracking IDs are set; scripts load only after consent; UK/EEA regions are asked by default. |
| Shopper data rights (UK GDPR) | **Missing** | No way to export or delete a shopper's data, no customer deletion, no store closure or account deletion for merchants. Shoppers can delete addresses only. Needs at least a manual process documented for launch, and tooling soon after. **Legal review:** retention periods for orders. |
| Marketing consent and unsubscribe | **Pass** | Newsletter consent is recorded and the unsubscribe page exists. No marketing tick-box at checkout (fine: nothing is opted in). |
| Payments | **Pass (design)** | Stripe Connect direct charges with Stripe Elements: card data never reaches Jellyshop servers. Test and live keys are kept apart; local uses `sk_test_`. Refunds go through Stripe. HTTPS on Vercel/Firebase. |
| Tax/VAT | **Built (2026-11-30), legal review** | Settings > Taxes and VAT: VAT registered, VAT number (shape checked) and rate. Prices stay VAT-inclusive, so totals never change; checkout shows "Includes VAT (20%) £x" ([screenshot](launch-readiness/20-checkout-includes-vat.jpg)), emails and invoices show the VAT included and the number, the footer shows the number. Not built: zero-rated or exempt products, other countries. The shopper's order page shows the VAT line and number since 2026-11-30. **Legal review:** VAT invoice wording, and whether delivery follows the goods' rate. |
| Clear total price at checkout | **Pass** | Subtotal, discount, delivery and total are shown before payment. |
| Order confirmation emails | **Fail: blocker** | Built and editable (12 email types), but **only sent when "order workspace" is on** (off by default). Email sending also needs SMTP on the deployed API. |
| Order terms at checkout | **Partial** | Policy links appear at checkout only when published; no "by placing this order you agree to…" line. **Legal review.** |
| Authentication | **Pass** | Supabase Auth; platform admin needs TOTP MFA; sign-in hand-off between hosts. No MFA option for merchants. |
| Permissions and shop isolation | **Pass** | `requireStorePermission` on every shop route; an automated test proves that 100+ routes refuse another shop. Row-level security is on in staging. **Production database isolation (RLS) is not applied: blocker before real data.** |
| Rate limits | **Pass** | Write limits per person and per shop, sign-in hand-off, discount code guessing, reviews, back-in-stock, contact and checkout lookups. Limits are in memory per server instance (fine at current scale). |
| Input cleaning | **Pass** | Zod on every route, sanitize-html for imported HTML, custom CSS scoped and filtered, CSV formula guard, CSP per page type. |
| File uploads | **Pass** | Size limits per plan (5 MB trial / 10 MB paid), type checks, an upload rate limit, and storage on R2/Supabase. |
| Backups | **Unknown** | Nothing in the repo; depends on the Supabase plan (daily backups on Pro; point-in-time recovery is an add-on). **Check the production project's plan.** |
| Error handling | **Partial** | Plain-language API errors; logs are structured JSON. |
| Uptime and error monitoring | **Missing** | No Sentry or equivalent, no uptime checks, no alerting. |
| Email deliverability (SPF, DKIM, DMARC) | **Unknown** | `ORDER_EMAIL_DOMAIN_VERIFIED` exists; nothing documents DNS records. A provider is connected on staging (it rejects `example.com`). Check SPF/DKIM/DMARC for the sending domain before launch. |
| Domains and SSL | **Partial** | Jellyshop subdomains are planned and built behind a switch (go-live checklist in `docs/launch/subdomains-go-live-checklist.md`). **Custom domains are not built.** SSL comes from Vercel. |
| Jellyshop's own Terms and Privacy | **Pass (legal review)** | `/legal/terms`, `/legal/privacy` and `/legal/cookies` exist and are versioned; not reviewed by a solicitor. They say a 14-day trial. |
| Billing and subscriptions | **Partial** | Trial, grace period, reminders and Stripe portal are built and tested with a test clock. **The wrong price is connected (£19), and `BILLING_ENFORCED` is off**, so unpaid shops stay open forever. No VAT on the subscription (owner decision). |
| Trial abuse | **Pass** | One trial per account and per email (hashed), store limits per owner and per day; checked live (the second store got no trial). Card fingerprinting isn't built. |
| Hosting terms | **Risk** | Vercel **Hobby** plan is for non-commercial use only; a paid plan is needed before real trading (already noted in the subdomain plan). |
| Test data with real addresses on staging | **Risk** | Staging orders contain real Gmail addresses, and a real email provider is connected, so acting on those orders sends real emails. Keep staging test data on `example.test` addresses (a provider testing address if `example.com` is refused). |

---

## 4. Orders and notifications (section 3 of the brief)

| Item | Status |
| --- | --- |
| Orders list: tabs by status, search, payment filter, sort, columns, CSV export, bulk packing slips | Pass |
| Order page: items, payment, timeline, notes, tags, contact edit, revisions/edits, invoices | Pass (loads slowly in this local setup) |
| Shipments, tracking number and link, packed / out for delivery / delivered, delay and failed delivery | Pass, after switching on "order workspace" |
| Refunds (by amount or items) and cancellations | Built; refund dialog opened, not executed |
| Customer emails: confirmation, payment, preparing, packed, shipped, out for delivery, delivered, delay, failed delivery, cancelled, refunded, downloads | Built, with editable subject/heading/message and branding. **Blocked by the order-workspace switch.** The logo is a typed web address, not an upload. |
| **Owner alerts for new orders (email or in-app)** | **Built (2026-11-30); migration on staging.** One email to the owner per paid order (or another address, or off, in Settings > Order emails), and a bell in the admin top bar with unread orders and a message when an order is paid while the admin is open. Migration `20261130010000_owner_order_alerts.sql` is applied to staging; production and the deployed API still need it (the email also needs SMTP there). Not yet seen with a real paid order. |
| Inventory updates on orders, reservations during checkout, low-stock list | Pass (from code and earlier QA) |
| Back-in-stock alerts | Built |
| Abandoned cart emails | **Missing** |
| Customer records (profiles, tags, notes, consent, CSV) | Pass |

---

## 5. Shopify comparison

Based on Shopify's public feature set and help centre as of late 2026 (from my knowledge of their docs; I didn't sign in to any Shopify account for this audit).

| Feature area | Shopify | Jellyshop today | Gap | Priority |
| --- | --- | --- | --- | --- |
| Sign-up and guided setup | Trial, setup guide, sample-free start | Onboarding, setup guide (5 steps), templates with sample content | Setup guide misses policies, plan, VAT, domain; marks delivery done wrongly | **Blocker** (checklist) |
| Pricing clarity | One plan list everywhere | Marketing site and app say £15/£150 (fixed 2026-11-30); Stripe still charges £19 | Make them agree | **Blocker** |
| Themes and editor | Theme store, sections and blocks, app blocks | 9+ designs, full section/block editor, phone/tablet values, custom CSS, version history | Smaller theme choice; no theme app ecosystem | Later |
| Products and variants | Up to 2,048 variants, media, metafields, bulk editor | Options and variants, personalisation, quantity rules, custom data, bulk import/export/edit, reviews | Photo upload works; no video/3D media | Later |
| Collections | Manual and automated (rules) | Manual only | Automated (smart) collections | Soon |
| Discounts | Codes, automatic, BXGY, free shipping, combinations | All four types, stacking rules, bulk codes, results | Comparable | — |
| Checkout | Shop Pay, express wallets, one-page | Stripe card (+ wallets via Stripe Elements), cards-style checkout, discount codes | No accelerated checkout like Shop Pay; payment step gated by Stripe onboarding | Soon |
| Payments | Shopify Payments + 100 gateways | Stripe Connect only (Klarna planned) | Klarna/PayPal | Soon |
| Taxes/VAT | Automatic VAT, inclusive pricing, VAT on invoices | One rate for the shop, VAT-inclusive prices, VAT on emails, invoices and footer (built 2026-11-30) | Zero-rated products, automatic rates, other countries | Soon |
| Shipping | Zones, rates by weight/price, free-over, carrier rates, labels, local pickup/delivery | Flat home rate, free over an amount, other countries at one charge (built 2026-11-29) | Per-country charges, weight rates, collection in store; labels later | Soon (per-country), labels later |
| Domains | Buy or connect custom domain, free SSL | Path today; subdomains built behind a switch; no custom domains | Custom domain connect | **Blocker** for serious sellers; at least subdomains at launch |
| Orders and fulfilment | Fulfil, track, refunds, returns, edits, packing slips, labels | All except labels; the order workspace must be switched on | Switch on by default; shipping labels later | **Blocker** (default on) |
| Notifications | Owner and customer emails, SMS, staff alerts, push app | Customer emails (on by default), new-order email to the owner and an in-app bell (built 2026-11-30) | Several recipients, SMS, push | Later |
| Abandoned checkout | Automatic recovery emails | None | Build | Soon |
| Customers | Accounts, segments, tags, marketing consent | Accounts, tags, notes, consent, CSV | Segments | Later |
| Marketing | Email campaigns (Shopify Email), SEO, social | SEO tools, sitemap, tracking, newsletter capture | Email campaigns, Google/Meta channels | Later |
| Analytics | Dashboards, reports, live view | Home sales chart, discount results | Reports | Soon |
| Staff and permissions | Staff accounts with permissions | Roles exist in the backend; no staff invite UI | Invite staff | Soon |
| Store policies and legal | Policy generators, auto footer links, checkout links | Templates (drafts), footer links only when published | Publish by default, business details on the page | **Blocker** |
| Privacy (GDPR) | Customer data requests, redaction | None | Export/delete shopper data | Soon (manual process at launch) |
| Multi-store | Separate stores, organisation admin | Store switcher, per-store plans, trial abuse protection | Comparable for small sellers | — |
| Apps and integrations | App store | App blocks (embeds), developer tokens, theme SDK | No app store | Later |
| POS, B2B, markets, multi-currency, international | Yes | No | — | Later |
| Help and support | Help centre, chat | Help tips in the admin | Help centre / contact support | Soon |

### Roadmap

**Must have for launch (blockers)**
1. Fix the subscription price (£15/£150) in Stripe and every setting; make the marketing site match (one plan, trial length decided: 14 or 15).
2. **Built:** order emails on by default (2026-11-29) and a new-order email to the owner plus an in-app bell (2026-11-30; migration on staging, not production).
3. Policies and business details: publish starter policy pages at install (or block launch until reviewed), show the business name, address and email in the footer, and add a policy line at checkout. Legal review of templates and Jellyshop's own terms.
4. **Built (2026-11-30):** VAT basics: a VAT registered switch, rate and number shown on checkout, emails, invoices and the footer ([settings](launch-readiness/19-taxes-settings.jpg)). Still missing: zero-rated products (VAT on the order page added 2026-11-30).
5. **Built (2026-11-29):** Shipping basics: free delivery over an amount, a choice of countries at one international charge, and correct setup-guide status ([settings](launch-readiness/16-shipping-settings.jpg), [checkout](launch-readiness/18-checkout-country-ireland.jpg)). Still missing: a charge per country, weight-based rates, collection in store.
6. **Built (2026-11-29):** "Before you go live" check on Publish in the editor ([screenshot](launch-readiness/14-before-you-go-live.jpg)); was: A "Ready to launch" checklist before Publish: Stripe connected, plan chosen, policies published, delivery set, product live. Hide Add to cart (or show a notice) while payments aren't set up.
7. Production readiness: RLS on production, `BILLING_ENFORCED` decision, SMTP with SPF/DKIM/DMARC, error and uptime monitoring, confirmed database backups, a paid Vercel plan, subdomains switched on.

**Should have soon**
- Custom domains, abandoned checkout emails, smart collections, staff invites, shopper data export/delete tooling, Klarna/PayPal, basic reports, a shipping carrier list with tracking links, plain-language email errors, a logo upload for emails.

**Nice to have later**
- Shipping labels, email marketing, multi-currency and markets, POS, app store, segments, B2B.

### Where Jellyshop can beat Shopify for beginners
- **One price, one plan, no add-ons.** Keep it simple, once the copy is consistent.
- **A real "ready to launch" checklist** that refuses to go live with draft policies or no payments. Shopify lets you launch half-set-up.
- **Plain-language admin.** The product "Ready to sell?" card, discount type cards and sentence summaries ("10% off the whole order, from 28 Nov 2026") are already clearer than Shopify's.
- **Complete designs with sample content and real photography**, live preview before choosing.
- **Policies, VAT and shipping set up in onboarding** with UK defaults, rather than three separate settings areas.
- **Order emails and owner alerts on by default** with no switches to find.

---

## 6. Quick fixes recommended now
1. Update Stripe billing prices to £15/£150 (owner, in Stripe + environment settings).
2. Switch on order management for all stores by default (one-line default plus a backfill migration), so confirmations send.
3. Publish the starter policy pages at install, and show business details in the footer.
4. ~~Rewrite the marketing pricing section and FAQ to one plan and a trial.~~ Done 2026-11-30.
5. Replace the stock-photo fallback with a neutral placeholder.
6. ~~Default shipment quantities to the remaining quantity.~~ Done 2026-11-30.
7. Fix the setup guide's delivery step (done only when the owner saved a delivery setting).
8. Use the store currency in the email preview.

## 7. Small fixes made during the audit
| Fix | Files |
| --- | --- |
| Discount form no longer shows "code already used" after a successful save | `jellyshops/src/features/discounts/discount-form.tsx` |
| Variant rows listed in option order after saving | `jellyshops/src/features/product-builder/draft.ts` (+ `variant-order.test.ts`) |
| Store address shown as `jellyshop.io/…` (or the subdomain once switched on), not `jelly.shop/…` | `src/lib/store-address-label.ts`, `features/admin/new-store/new-store-form.tsx` (+ test), `app/onboarding/page.tsx`, `app/onboarding/steps.tsx` |
| Order timeline dates in UK format | `app/admin/s/[shop]/orders/[id]/view.tsx` |
| "Jelly" → "Jellyshop" in order email failure messages | `features/commerce/order-activity.ts` (+ test) |
| Sign-up screens say "free trial" instead of "free plan" | `features/auth/components/auth-form.tsx`, `auth-shell.tsx` |

Checks: targeted unit tests (onboarding, new store, auth, orders, discounts, product builder) pass, `tsc` is clean, and lint shows no new problems. Variant order and the address wording were checked in the running app.

## 8. Test data created on staging
- Store **"Audit Test Shop"** (`audit-test-shop`), published, under the owner's account: one product "Audit Linen Tee" (S/M/L, £25, 20 each) and discount `AUDIT10`. No orders were placed. Later given test business details (Audit Test Shop Ltd, 1 Example Road, London, EC1A 1BB) and contact email `audit.owner@example.test`.
- Order **JS-000004** in store "new" now has a Royal Mail test shipment (`AUDITTEST123GB`) and is marked Shipped; its shipping email was queued to an `example.com` address that the provider refuses.
- A Stripe test checkout session for a subscription was opened and abandoned (nothing was charged).
