# Jellyshop launch audit (phase 1)

Date: 18 December 2026. Branch `redesign/jelly-shop-ui` at `1a4a8c4e`, plus 104 uncommitted files in the working tree (another session's customer-accounts / settings-review work).
Earlier audit: [`docs/launch-readiness.md`](../launch-readiness.md) (28–30 November). This one re-checks it and adds a code, dependency, endpoint and database review.

## How this was checked

| Check | What was done | Result |
| --- | --- | --- |
| Type checks | `tsc` on backend and frontend | Both clean |
| Unit tests | Full backend (991 tests) and frontend (2,981 tests) suites | **4 failures** (2 + 2), see §2 |
| Lint | `next lint` | 136 errors, **all inside a stray build folder** `jellyshops/.next-order-management/`; no errors in source |
| Dependencies | `npm audit --omit=dev` on both | **Frontend: 2 critical, 4 high. Backend: 3 critical, 9 high** (§1) |
| Endpoints | Read every mount in `backend/src/app/routes/*` and every router: ~280 route handlers; looked at each public (no sign-in) one | Protected correctly, with 2 exceptions (§1, §3) |
| Shop isolation | Existing automated test calls every `/api/stores/:storeId` route as another shop's owner | Passes (in the suite above) |
| SQL injection | Searched every query built with `${…}` | All safe (column names come from fixed lists or zod-stripped keys) |
| Live site | `curl` on jellyshop.io, admin.jellyshop.io, a shop subdomain and the API | Up, HTTPS + HSTS + CSP on every host; internal job endpoints refuse without the secret |
| Database | Supabase security advisor + read-only SQL on staging (`ayvpxqwleurhkfyujzlu`) | RLS on all 96 tables, no browser grants; 2 warnings (§3) |

Not done: a signed-in walk-through in the browser, a real Stripe payment, load testing, a penetration test by a third party, legal review.

---

## 1. Blockers: fix before the first real merchant

| # | Problem | Evidence | Fix |
| --- | --- | --- | --- |
| B1 | **The live site runs on the staging database.** The "jellyshop" production Supabase project (`pdmnzjjdedotpiskqpno`) is **paused (INACTIVE)**; the deployed API (`backend/.env.jelly-507118`) and the frontend both point at staging, which holds 18 test stores, test orders with real Gmail addresses and test merchants. | `list_projects`; env files | Decide: (a) restore the production project, apply every migration, run the protection checks, move the API and Vercel to it; or (b) declare staging the production database, delete all test stores/orders/merchants, and confirm its plan has daily backups. (a) is safer. |
| B2 | **Abandoned checkouts lock stock forever.** Checkout reserves stock (`Variant.reserved += n`); only the reservation sweeper gives it back, and it runs only when something calls `POST /internal/commerce/reservations/sweep`. Nothing does: it is not in the scheduled `orderWorkers` function and no Cloud Scheduler job is defined. | Staging: **6 reservations HELD and expired** (some since October), never released. `functions.ts:67`, `commerce/order-runtime.ts:56` | Add `reservationSweeper.sweep()` to the scheduled worker (one line in `createApp`/`runWorkers`), or create a Cloud Scheduler job with the secret. Then release the 6 stuck holds. |
| B3 | **Next.js 16.3.3 has published critical vulnerabilities** (remote code execution in image optimisation with SVG, cache poisoning / cross-user content in ISR pages, SSRF in image optimisation). Store pages use ISR, so the cache-poisoning ones apply. | `npm audit`: fix in **16.5.3** (same major) | `npm i next@16.5.3` in `jellyshops/`, rebuild, run tests + the theme Playwright specs, redeploy. |
| B4 | **Backend has critical/high dependency advisories**: `proxy-addr` (critical: wrong client IP behind `trust proxy`, which weakens every per-IP rate limit), `body-parser`, `multer` (upload handling), `sharp` (image library, librsvg CVE), `zod`, `exceljs`/`unzipper` (spreadsheet import), `@grpc/grpc-js`. | `npm audit` backend: 3 critical, 9 high | `npm audit fix` (check `exceljs`, which may need a newer major or a replacement), run the full backend suite, redeploy. Then re-pack the shared packages if zod changes. |
| B5 | **Payments are in Stripe test mode only.** Live-mode prices for £15/£150 don't exist, live Connect keys aren't set, `BILLING_ENFORCED=false` (unpaid shops stay open forever). | env files, CLAUDE.md | Create live prices and webhook endpoints (connect-payments, accounts-v2, billing) with separate secrets; set live keys; decide when to switch enforcement on. Run one real card payment end to end. |
| B6 | **No error or uptime monitoring.** No Sentry (or similar) in either app; nothing alerts when the API, emails or webhooks fail. There are 4 failed order emails on staging and none has been sent since 28 November. | grep; `OrderNotification` | Add Sentry (you have the connector) to the API, the Next app and the scheduled worker; add an uptime check on `/health` and the home page. |
| B7 | **Hosting terms.** Vercel **Hobby** is for non-commercial use only. | earlier audit | Move to Vercel Pro before real trading. |

## 2. Bugs to fix

| Sev. | Bug | Evidence | Fix |
| --- | --- | --- | --- |
| High | **Installing a design fails when the store already has a page with a handle the starter uses** ("Rename conflicting content paths before installing: contact"). The new starter-page seeding (commit `02d4923f`) likely collides with existing pages. | Failing backend test `customers/service.test.ts` → `installation-service.ts:115` | Skip or merge pages that already exist instead of refusing the whole install. |
| High | **Shoppers and merchants share one Supabase sign-in.** A shopper who makes an account in any shop can sign in to admin.jellyshop.io with the same password, gets a merchant `User` row on first API call, and may create shops; their one account also works in every other shop. | `supabase-clients.ts` (same URL/key, only a different storage key); `supabase-auth-provider.ts` creates a merchant for any Supabase user | Short term: refuse merchant access for users who never chose to be merchants (a flag set by merchant sign-up). Longer term: a separate Supabase project (or auth schema) for shoppers. Decide before shopper accounts are promoted. |
| Medium | Product without a photo shows an **unrelated Unsplash dessert photo** in checkout. | `features/commerce/api/client.ts:131` (still open from November) | Use the neutral placeholder. |
| Medium | Email preview always uses **USD**. | `backend/src/commerce/notification-routes.ts` (still open) | Use the store currency. |
| Medium | **3 orders stuck in "Waiting for payment"** since Oct/Nov: the sweeper only cancels orders that have a checkout attempt. | SQL | Fixed together with B2, plus a rule for orders with no attempt. |
| Medium | **No platform admin exists**, so the super-admin console (`platform.jellyshop.io`) can't be used. | `PlatformAdmin` = 0 rows | Add yourself by SQL (example in migration `20261122050000`) and set up the authenticator. |
| Medium | Rate limits live in memory **per server instance**; the API allows 5 instances, so real limits are up to 5x looser (worse with B4's IP issue). | `http/write-limits.ts`, `functions.ts` (`maxInstances: 5`) | Fine for launch volume once B4 is fixed; move to the database later. |
| Low | 2 frontend tests fail: store switcher name/status, and Diode's "no layout upgrade before Make it yours". | Test log | Probably from the latest commits / uncommitted work; fix or update the tests. |
| Low | Backend theme-package test times out at 15 s on this machine. | Test log | Likely slow machine; raise its timeout. |
| Low | Lint scans `jellyshops/.next-order-management/` (136 false errors). | lint log | Delete the folder or add it to the ESLint ignore list. |
| Low | `CORS_ORIGINS` on the API lists three old Vercel preview addresses. | `.env.jelly-507118` | Remove them. |
| Low | Signed-out merchant tokens keep working for up to 60 s (sign-in cache). | `supabase-auth-provider.ts` | Acceptable; note it. |

## 3. Security review: what is good, and the database warnings

**Good (no action):**
- Every merchant route uses `requireMerchant` + `requireStorePermission`; non-members get the same 404 as a missing shop, proven by an automated test across 100+ routes.
- Public routes checked: catalogue, store details, checkout, order lookup (32-byte random token + rate limit), digital downloads (hashed token, private bucket, download limits), media (images only, no SVG, resized by sharp), reviews/back-in-stock/contact/newsletter (honeypot + limits), discount check (10 wrong codes per 10 min), theme assets, slug history, preferences, content redirects. `/api/demo/catalog` only returns fixed sample data.
- Stripe webhooks (connect payments, accounts, billing) verify signatures on raw bytes; scheduler endpoints use timing-safe secret checks (confirmed live: 401 without it).
- Production config refuses the development sign-in, `CORS_ORIGINS=*`, and missing runtime database settings; the deployed function forces `NODE_ENV=production`.
- Security headers on every host (HSTS with preload, CSP per page type, nosniff, frame options); API sends `default-src 'none'`.
- No string-built SQL with user input; zod on inputs; CSV formula guard; custom CSS scoped and filtered; HTML import cleaned with sanitize-html.
- Card data never touches Jellyshop (Stripe Elements). Secrets are only in git-ignored `.env` files.

**Database warnings (Supabase advisor, staging):**
1. **Leaked password protection is off** (Supabase Auth → check against HaveIBeenPwned). Turn it on in the Supabase dashboard (Auth → Password security).
2. **11 database functions have a mutable `search_path`** (`jelly_queue_notification`, `jelly_order_status_guard`, `jelly_owner_order_alert`, …). Add `SET search_path = public` to each in one migration. Low risk today (no browser access to the database), but it is the standard hardening.

## 4. Features: state for a phase-1 launch (UK small sellers)

| Area | State | Launch? |
| --- | --- | --- |
| Sign-up, onboarding, new store (3 steps), guided setup on Home, Go live | Built and browser-checked on staging | Ready |
| Designs (10), editor, sections/blocks, phone/tablet values, publish history | Built, heavily tested | Ready |
| Products (guided add flow, variants, personalisation, quantity rules), bulk import/export/edit, photos | Built | Ready |
| Collections | Manual only | OK for launch; smart collections later |
| Discounts (4 types, automatic, stacking, bulk codes) | Built, checked live | Ready |
| Checkout (Stripe card, delivery by country, free-over, VAT-inclusive, discount codes) | Built; **real payment never run** | After B5 |
| Orders: fulfilment, shipments, refunds, edits, packing slips, invoices, tags | Built; emails on by default (migration applied) | Ready after B6 (monitoring) |
| Owner new-order alert | Built (`jelly_owner_order_alert`) | Ready; confirm an email arrives |
| Customer emails | Built; **SMTP + SPF/DKIM/DMARC for the sending domain not confirmed** | Check before launch |
| Shop subdomains, admin host, sign-in hand-off | Live (`new.jellyshop.io` returns 200) | Ready |
| Store preferences, SEO, sitemap, cookie banner, policies, business details in footer | Built | Ready; policy text needs legal review |
| Billing: trial, grace, reminders, Stripe portal | Built in test mode | After B5 |
| Customer accounts (new "account mode" work) | **Uncommitted**, migrations `20261218*` not applied to staging | Finish, commit and apply, or leave out of launch |
| **Custom domains** | Not built | Not needed for phase 1 if subdomains are the offer |
| **Abandoned checkout emails** | Not built | Soon after launch |
| **Staff invites** | Not built (roles exist in the backend) | Soon after launch |
| **Shopper data export/delete (UK GDPR)** | Not built | Document a manual process for launch; build soon |
| **Klarna / PayPal** | Not built | Later |
| Reports / analytics | Home chart only | Later |
| Backups | **Unknown** (depends on the Supabase plan of whichever project goes live) | Confirm with B1 |
| Legal | Jellyshop Terms/Privacy/Cookies and store policy templates **not reviewed by a solicitor** | Review before taking real merchants' money |

## 5. Recommended order

1. **B1** (which database is production) and **B7** (Vercel Pro): everything else deploys onto these.
2. **B3 + B4** dependency upgrades, then the full test suites and theme Playwright specs.
3. **B2** stock sweeper in the scheduled worker; release the 6 stuck holds.
4. The design-install conflict bug and the 4 failing tests; commit or set aside the uncommitted customer-accounts work.
5. **B6** monitoring; database hardening (leaked passwords on, `search_path` migration); add a platform admin.
6. **B5** Stripe live mode, one real order end to end with a real card, check order and owner emails arrive (SPF/DKIM/DMARC).
7. Decide the shopper/merchant sign-in split before advertising shopper accounts.
8. Legal review; a short manual process for shopper data requests.

**Verdict: not ready yet, but close.** The product is broad and the security design is sound (shop isolation, RLS, webhook signatures, headers, input checks). What stands in the way is operational: which database is production, out-of-date dependencies with known critical issues, the stock-release job that never runs, live payments, and monitoring. Steps 1–6 are roughly 1–2 weeks for one developer, plus your own steps in Supabase, Stripe and Vercel.
