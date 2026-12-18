# First-run setup: what other platforms do, and what Jellyshop now does

Date: 2026-12-18. Sources: Shopify Help Center (Getting started, Setting up your online store, General checklist), Big Cartel help ("Getting started: your first steps to online selling"), Wix blog on setting up a store. Squarespace's own setup checklist was not found in search; notes on it are from general knowledge and not re-checked.

## What competitors do well

- **One list, one next step.** Shopify's Home "Setup guide" and Big Cartel's dashboard "Getting started checklist" show the steps in order with progress, and open only the next one. Wix uses the same pattern.
- **A design exists from the start.** Shopify gives every new store a default theme, so "Customize your theme" is about changing it, not choosing from scratch. Nobody asks for a design while creating the store.
- **Order: products and look first, money and launch last.** Shopify: products, theme, domain, payments, shipping, then remove the password to launch. Big Cartel: products, design, payments, then open the shop.
- **Launch is a separate, final moment.** Shopify stores stay password-protected until the owner removes the password from the setup guide; it needs a paid plan.
- **Policies as templates.** Shopify generates refund, privacy and terms policies from templates the owner edits.

## What we built

- **Create new store** (`/admin/stores/new`): full screen without the admin frame, three questions (name, web address, country). No design question: every new store starts with Jelly Minimal. The address is checked while typing (350 ms pause, stale requests cancelled, answers remembered), reserved names are refused in the browser first, free alternatives are offered when an address is taken or reserved, and the server's "taken" answer at creation sends the owner back to the address step. Country is a searchable list with flags and the currency.
- **Guided Home** for shops that are not live yet: one "Your next step" card (title, one sentence on why, one button, Skip for now), a six-part progress bar, and all steps listed underneath with "Why this?" tips. The welcome banner, the "Ready to open your shop?" card and the old seven-item checklist are gone for these shops; sales figures and lists only appear once there are orders. Live shops keep the normal dashboard. A short celebration shows after Go live.
- **Order:** design, first product, who you are (business details and policies), payments, plan, Go live. Same as the brief; design first matches Shopify's default-theme approach.
- **Go live dialog:** "Needed before you open" (plan, payments) with a button each; everything else folded under "N things can wait until after you open". The sample-products question appears only once the shop can open. Go live stays off until the needed items are done.
