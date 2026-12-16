# Simple launch: from sign-up to a live shop, without rebuilding anything

Date: 2026-12-16. Status: phase 1 built and checked on staging 2026-12-16 (sample content); phase 2 built and checked on staging 2026-12-16 (brand kit and slots); phase 3 built and browser-checked 2026-12-16 (Make it yours wizard); phase 4 built and checked on staging 2026-12-17 (launch checks and Go live); phase 5 built 2026-12-17 (three recommended designs per business type, kit shops land in Make it yours). Owner decisions at the end of this file still open.

## 1. The goal in one sentence

A person who has never run an online shop picks a design made for their kind of business, swaps in their own words, photos and products by answering plain questions, and presses **Go live**. They never have to rebuild a page. Everything advanced is still there, but only when they ask for it.

## 2. What Jellyshop already has (so we build on it, not beside it)

| Piece | Where | State |
| --- | --- | --- |
| Five-step onboarding (store, business, profile, branding, first product) | `src/app/onboarding/steps.tsx` | Works; does not shape the template choice much |
| Store designs gallery with categories and covers | `features/store-editor/template-gallery.ts`, `/admin/online-store` | Works |
| Complete themes with starter layouts | Minimal, Avenue, Harbour, Resthaven, Forma, Halo, Diode | Built, quality checked (design lint, fuzz, scorecard) |
| Full demo content pack (products, collections, pages, reviews, menus, photos) | `themes/jelly-resthaven/demo-content.json` + `backend/scripts/install-resthaven-demo.ts` | **Resthaven only, and only as a script** |
| Custom-field bindings (a section setting reads live data) | `backend/src/dynamic-sources/`, `features/storefront/dynamic-settings.ts` | Built; starters do not use it for the merchant's own content |
| Guided Add product (7 steps, autosave, summary page) | `features/product-builder/guided/` | Built |
| Bulk import, bulk photos, bulk edit | `features/product-bulk/` | Built |
| Setup guide on Home, "Before you go live" check on Publish | `features/admin/home/`, `features/store-editor/launch-checklist.ts` | Built, but split across two places |
| Policy page templates | `features/store-preferences/policy-templates.ts` | Built |

So the hard parts (themes, renderer, editor, products, checkout) exist. What is missing is the **glue that turns a template into the merchant's shop**: today a template installs placeholder copy and the merchant must find and edit every section in the theme editor. That editor is powerful, and it is the wrong first tool for a beginner.

## 3. The core idea: a template is a "store kit", not just a design

Every template ships five layers. Layers 1, 2 and 5 exist; 3 and 4 are new.

```
Store kit
├─ 1. Design          theme + theme styles (colours, fonts)          exists
├─ 2. Page structure  starter.json (home, product, collection, ...)   exists
├─ 3. Content slots   the few things the merchant must make their own  NEW
├─ 4. Sample content  products, collections, pages, photos, reviews   exists for Resthaven only
└─ 5. Launch rules    what must be true before Go live                exists in parts
```

### 3.1 Content slots (the key new idea)

A slot is one piece of content the shop needs from the merchant, described in plain words. A template declares a short list, usually 8 to 15:

```jsonc
// themes/<id>/kit.json
{
  "category": "home-and-furniture",
  "slots": [
    { "id": "tagline",     "kind": "text",   "label": "Your shop in one line",
      "help": "Shown big on your home page.", "example": "Beds made for deep sleep", "max": 60, "required": true },
    { "id": "heroPhoto",   "kind": "photo",  "label": "Main photo", "shape": "landscape", "required": true },
    { "id": "story",       "kind": "text",   "label": "Why you started", "multiline": true, "max": 400 },
    { "id": "featured",    "kind": "collection", "label": "Products to show first" },
    { "id": "categories",  "kind": "collections", "count": 4, "label": "Your main categories" },
    { "id": "promise",     "kind": "list",   "count": 3, "label": "Three reasons to buy from you",
      "example": ["Free UK delivery", "100-night trial", "Made in Yorkshire"] },
    { "id": "contact",     "kind": "store",  "label": "Contact details" }
  ]
}
```

Sections in the starter do not hold that text themselves; they **point at the slot** through the existing binding system (`brand.tagline`, `brand.heroPhoto`, ...). Consequences:

- The merchant fills a slot once, and every place that uses it updates (hero, footer, sharing image, search description).
- Switching to another template keeps the merchant's content: the new template reads the same slots.
- A section the merchant later edits by hand simply stops following the slot (the binding is replaced by their own value), exactly as custom-field bindings already behave.
- Slots are where "help me write this" (AI, later) plugs in, one field at a time.

Storage: a new store-level **Brand kit** (one JSONB document with a revision, like `StorePreferences`), with the store name, logo and contact still read from Settings so nothing is entered twice.

### 3.2 Sample content that knows it is a sample

Generalise the Resthaven installer into a backend service, `StoreKitInstaller`, and give every complete template its own `demo-content.json`. Every row it creates carries `sampleOf = '<templateId>'` (Product, Collection, StorePage, Article, ProductReview, Media).

- The admin shows a "Sample" tag on those rows and a banner: "6 sample products. Replace them with yours, or keep any you like."
- "Use this as a starting point" on a sample product opens the guided product flow pre-filled, then the sample is removed.
- Go live refuses (with a plain reason) while sample products are still for sale, unless the merchant ticks "Keep these, they are real".
- Installing is idempotent (by handle), so a failed install can be run again.

### 3.3 Launch rules in one place

Merge the Home setup guide and the editor's "Before you go live" check into one `LaunchService` with one list of checks:

| Check | Required to go live |
| --- | --- |
| Required slots filled | yes |
| At least one real product for sale | yes |
| No sample products for sale | yes (or confirmed) |
| Payments connected (Stripe ready) | yes |
| Delivery rate set | yes for physical products |
| Refund, privacy, terms pages published | yes (templates offered) |
| Business address and contact email | yes in the UK |
| Test order placed | recommended |
| Own domain | optional |

**Go live** is one action in one transaction: publish the design, publish the info pages, switch off the password page, archive unsold samples, set `Store.launchedAt`. A Store gains `launchState` (setting-up / ready / live).

## 4. The merchant journey

```
Sign up
  └─ "What do you sell?"  (one tap from 12 business types)  + shop name + logo (optional)
       └─ Three recommended templates for that business type, shown with THEIR name and logo already in
            └─ Pick one → kit installs (design + samples), shop opens in a private preview
                 └─ "Make it yours" (the slots, one screen each, live preview beside)
                      └─ Products: replace samples (guided form, spreadsheet import, or edit a sample)
                           └─ Get paid and deliver (Stripe, delivery rate, policies)
                                └─ Launch checklist → Go live
                                     └─ Home becomes the daily "Today" page (orders to send, low stock, messages)
```

Target: a real shop live in **under 30 minutes** for a merchant with 5 products and their photos ready.

### 4.1 "Make it yours" wizard (new screen)

- Left: one question at a time (the slot's label, help, example, a counter). Right: the real store preview scrolled to where that content appears, updating as they type.
- Photos: upload, pick from their files, or keep the sample (marked) for now. Shape advice from the slot (`landscape`, `square`).
- Progress like the guided product flow ("4 of 9"), Skip on optional slots, autosave.
- At the end: "Your shop is ready to fill with products." The theme editor is mentioned as "Want to change the layout? Open the designer" — never required.

### 4.2 Template choice that leads somewhere

- Business types map to template categories (the gallery already has `category`). Each type recommends 3 templates; "See all designs" for the rest.
- Previews use the merchant's own name and logo (already possible: `template-store-data.ts`).
- Changing template later keeps slots, products and pages; only design and page structure change, with the existing layout-upgrade three-way merge protecting their edits.

## 5. Simple first, advanced on request

One rule set for every admin screen, so "simple" is not a separate product to maintain:

1. **Defaults that save as they are.** A new product, discount or page can be saved without touching optional fields (discounts already work this way).
2. **At most about 7 things visible.** Everything else sits under "More options", collapsed. (Product form, discount form and site preferences already follow this; the theme editor's section settings were cut from ~25 to 6 in theme-foundation phase 4.)
3. **Plain words, an example, a preview.** No codes, no IDs (the raw-codes tests already enforce part of this).
4. **One guided path per job**, with the full form one click away: Add product (guided, built), Make it yours (new), Get paid (Stripe connect, exists), Go live (new).
5. **A preference, not a mode switch.** Settings > Profile gets "Show advanced options everywhere" (off by default). It only opens the "More options" groups and shows the advanced menu entries (custom data, developer tokens, custom CSS, theme code). Nothing is hidden from people who need it.

Screens to bring onto these rules (audit, not rewrite): theme editor entry (open on "Make it yours" content, Design tab second), collections, navigation, shipping, settings index.

## 6. Architecture summary

**Package level (`storefront-themes`)**
- `kit.json` per theme folder: `category`, `slots`, `launchRules` overrides; read by `generate-theme-index.mjs` like `starter.json`.
- `demo-content.json` per complete theme (schema already proven by Resthaven's test).
- Starters bind slot content with `{ "binding": "brand.<slotId>" }` instead of literal text.
- Scorecard gains a "kit complete" check: every visible home-page text/photo is bound to a slot or deliberately fixed, demo content present and valid.

**Schema level (`storefront-schema`)**
- `brand-kit.ts`: slot kinds, strict validator, lenient reader (same pattern as store preferences).

**Backend**
- Migration: table `StoreBrandKit` (storeId, document, revision); column `sampleOf` on Product, Collection, StorePage, Article, ProductReview, Media; `Store.launchState`, `Store.launchedAt`. RLS + `backend_access` like every other table.
- `store-kit/installer.ts` (`StoreKitInstaller`, replaces the one-off script), `brand-kit/service.ts`, `launch/service.ts` (checks + Go live).
- Binding source `brand.*` added to `dynamic-sources/binding-values.ts`.
- Routes: `GET/PUT /api/stores/:id/brand-kit`, `POST /api/stores/:id/store-kit/install`, `GET /api/stores/:id/launch/checks`, `POST /api/stores/:id/launch`.

**Frontend**
- `features/make-it-yours/` (wizard, slot fields, live preview using the existing `RuntimeStorefrontView` + scaled preview).
- `features/launch/` (checklist card used on Home and in the editor's Publish button; Go live dialog).
- Onboarding: business-type step feeds the template recommendation; finishing onboarding installs the kit and lands in Make it yours.
- "Sample" tags in Products, Collections, Pages lists.

## 7. Phases

| # | Phase | Result | Size |
| --- | --- | --- | --- |
| 0 | Agree this plan and the decisions below | — | — |
| 1 | Sample content model + `StoreKitInstaller` | Any template with a demo pack installs real sample products/pages/photos, tagged as samples | M |
| 2 | Brand kit + slots + `brand.*` bindings; Resthaven converted first | Filling a slot changes the shop everywhere | M |
| 3 | "Make it yours" wizard | Beginner never needs the theme editor to personalise | M |
| 4 | Launch service + Go live | One checklist, one button, samples handled | S–M |
| 5 | Onboarding → business type → recommended templates → kit install | Sign-up to personalised preview in one flow | S |
| 6 | Kits for the remaining complete themes (slots + demo packs + photos) | Every template launch-ready | L (mostly content and photography) |
| 7 | Simple/advanced rules across admin + the "Show advanced options" preference | Consistent calm admin | M |
| 8 | Measure: time-to-live and drop-off per step (PostHog funnel), fix the worst step | Evidence the 30-minute target holds | S, then ongoing |
| later | "Help me write this" on slots and products (needs an AI provider decision) | Faster copy and alt text | M |

Each phase ends with tests, a browser check signed in on staging, a commit, and a pause for the owner, as agreed.

## 8. Decisions for the owner

1. **Fewer, finished templates or more templates?** Recommendation: make 4–5 templates fully launch-ready (kit + demo pack + photos) before adding any of the 20 planned ones. A beginner is better served by 5 complete kits than 20 half-filled designs.
2. **What happens to unsold sample products at Go live?** Recommendation: archive them (recoverable), not delete.
3. **Brand kit storage:** a new table (recommended, keeps revisions and history like store preferences) or inside `StorePreferences`.
4. **Business types list** (12 suggested: fashion, beauty, home and furniture, food and drink, electronics, jewellery, art and prints, kids, pets, health, sport, digital products).
5. **AI help** later or never, and which provider.
