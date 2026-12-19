# Shopify vs Jellyshop: the first hour of a new merchant

Date: 2026-12-19. Source: a brand-new Shopify store ("My Store 2", India, Basic plan at the ₹20 intro price, Horizon theme), walked through in the owner's Chrome, compared with the live Jellyshop admin (`admin.jellyshop.io`, store `new`).

What was looked at in Shopify: Home, Add product, Products/Orders/Discounts/Customers empty states, Settings (list, General, Payments + provider list, Shipping, Policies, Plan, Checkout), Online Store (themes page, visibility switch), the theme editor (tree, Add section picker, section settings, theme settings, floating toolbar), Content, Analytics.
Not tried: connecting a real payment provider, buying a domain, the "Optimize your store in India" checklist (it opens the AI assistant), creating a product or an order.

**Side effect:** clicking "Launch store" in Shopify's theme editor made that store Public at once, with no confirmation. It is still public (no products in it). The owner can set it back under Online Store > Public > Private.

---

## 1. The big idea behind Shopify's first hour

Shopify does three things that Jellyshop does only partly:

1. **It decides for you, then lets you change it.** A new store already has: an address, a currency, a "Standard" delivery rate for the home country, a default parcel size, a published privacy policy ("Automated"), a checkout setup, a theme with placeholder products, and the store hidden behind a password. Nothing asks the merchant about these on day one.
2. **Every page says one thing and offers one button.** Empty pages are an illustration, one sentence, one dark button, one "Learn more" link. No zero charts, no "down 100%".
3. **Detail is hidden until you ask for it.** The product page shows Price, and under it small chips: `+ Compare-at`, `+ Cost per item`, `+ Unit price`. Stock shows one number, with `+ SKU`, `+ Barcodes` chips. The merchant never sees a field they did not ask for.

The home page promise sums it up: *"A title, a price, and a photo is enough to start selling. Add detail later."*

---

## 2. Page by page

### 2.1 Home (first visit)

| | Shopify | Jellyshop today |
|---|---|---|
| Top | Status pill "Not ready to sell" | Dark greeting card "Good afternoon" + View store + Add product |
| Main | "Welcome to Shopify. Let's set up My Store 2" + one AI prompt box ("Create a product listing") | "Set up your store, 4 of 7 done" list with one step open |
| Steps | 5 picture cards, each one sentence + one button: Add product, Choose theme, Activate payments, Set up domain, Optimize your store in India | 7 rows: store details, product, design, delivery, business address, policies, payments |
| Figures | None until there are sales | Performance block shows £0.00, "Down 100% on the 30 days before", "Average order: None yet" |
| Extras | "Ship within India" card (default already set) | Common tasks row, orders, running low |

**Do in Jellyshop:**
- Add a **store status pill** at the top of every admin page: `Setting up` → `Ready to launch` → `Live`. Click = the launch checklist. (`Store.launchState` already exists.)
- Before launch, Home shows **only** the setup cards. Hide Performance, Orders that need you, Running low and Common tasks until the shop is live or has an order. Never show "Down 100%" when both periods are zero; say "No sales yet".
- Turn the 7-row list into **4 picture cards**: *Add something to sell*, *Make the store yours* (design), *Get paid* (payments), *Go live* (plan + launch). Delivery, business address and policies become pre-filled defaults (see 2.7) and move into the Go live check, not the first screen.
- Each card: picture, one sentence promise, one button, a tick when done. Copy suggestion: "A name, a price and a photo is enough. Add the rest later."

### 2.2 Add product

| | Shopify | Jellyshop today |
|---|---|---|
| Shape | One page, everything visible in order: photos, title, description, options, price, stock, shipping, search listing; side column for status, category, collections, tags | 7-step wizard ("Step 1 of 7: What are you selling?") with live preview card |
| Extras | Chips `+ Compare-at`, `+ Cost per item`, `+ Unit price`, `+ SKU`, `+ Barcodes`, `+ Origin`, `+ HS Code`; toggles "Charge tax", "Sell when out of stock" | Separate steps for photos, description, price, sizes, stock/delivery, review |
| Options | One row "Add options like size and color" → search-or-add box | Step 5 with presets |
| Status | "Active" by default in the side column | Draft until published |

The wizard is good for the **very first** product (it teaches). For the 2nd to 200th product it is slow.

**Do in Jellyshop:**
- Keep the guided flow, but only for the **first product** of a shop (or when chosen: "Guide me").
- Every other "Add product" opens **one page** with the Shopify order: Photos → Name → Description → Options → Price → Stock → Delivery → Search listing; side column Status, Category, Collections, Tags. The saved-product summary page already has these parts; make it editable inline.
- Copy the **chip pattern** everywhere optional fields exist: under Price `+ Was price`, `+ Cost`, under Stock `+ Stock code`, `+ Barcode`, toggle "Keep selling when sold out". Hidden fields stay hidden until clicked, and stay shown once they hold a value.
- Photos area at the very top, as a big drop zone, before the name.

### 2.3 Lists with nothing in them (Products, Orders, Customers, Discounts)

Shopify: illustration, bold line ("Your orders will show here"), one sentence, one button (Create order / Add product + Import / Create discount), "Learn more" link under the card. Same pattern on every page.

**Do in Jellyshop:** one `EmptyState` look on every list (the kit already has `EmptyState`): check Orders, Customers, Discounts, Reviews, Collections, Pages, Blog posts, Navigation, Files use it with the same picture size, one primary button and one help link. Hide filters, tabs and search on an empty list (Shopify keeps only "All").

### 2.4 Payments

| | Shopify | Jellyshop today |
|---|---|---|
| Where | Settings > Payments only (Home card links there) | Sidebar "Payments" **and** Settings > Payments |
| First screen | "Payment providers: Choose a provider"; "More ways to pay" (PayPal, inactive); "Manual payment methods" (cash on delivery, bank transfer) | Stripe readiness (Ready / Active / Active) + Open Stripe Dashboard |
| Provider list | Filterable list, each with fee, card logos, "Supports 3DS" | Stripe only |

**Do in Jellyshop:**
- One home for Payments (Settings > Payments); remove the sidebar duplicate or make it a link to the same page.
- Not connected yet: a single big card "Get paid by card — connect Stripe (about 5 minutes)", with card logos and the fee, and what Stripe will ask for (ID, bank details). Connected: the readiness card as today.
- Add **Manual payment methods** (bank transfer, cash on delivery, pay in store). Cheap to build, and lets a merchant take orders before Stripe verification finishes.
- Later: the provider list pattern for PayPal/Klarna/Razorpay when they exist (CLAUDE.md lists a provider interface as not built).

### 2.5 Store design (Online Store)

| | Shopify | Jellyshop today |
|---|---|---|
| Top | Big live preview of the current theme, then "Launch store" and "Edit theme" | Current design card with photo, Continue editing, Preview |
| Visibility | "Private / Public" switch in the page header, password inline | Password page lives under Site preferences > Privacy |
| More designs | "Discover themes" gallery below, Add per card | Design cards with filters |

**Do in Jellyshop:**
- Put a **Private / Live switch** in the Store designs header (and in the editor top bar), with the shop password shown inline. Same control in both places.
- Show the current design as a **live preview** (the real store in a frame), not a photo.
- Keep "Launch" behind a confirmation (Shopify's launch is one click with no warning; Jellyshop's Go live dialog is better: keep it).

### 2.6 Theme editor

What Shopify's editor does that new users find easy:
- Tree grouped **Header / Template / Footer**, with "Add section" inside each group. (Jellyshop has this since T6.)
- **Add section** picker: search box, groups (Banners, Collections, …), a large preview picture on hover, and "Generate" (AI). (Jellyshop has a picker with sketches and live preview.)
- Selecting a section shows a **floating bar on the preview**: Ask for changes, Duplicate, Hide, Delete. (Jellyshop has the toolbar.)
- Image field: **"Explore free images"** next to Select — a stock photo library. Jellyshop has no stock library; fresh stores get drawn placeholders.
- Placeholder products drawn as simple pictures until the store has its own (Jellyshop now does this too: "Example product").
- Three tabs only: Sections, Theme settings, Apps. Theme settings is one accordion list (Logo and favicon, Colours, Typography, Page, Animations, Badges, Buttons, Cart, …).

**Do in Jellyshop:**
- Add a **free photo picker** (Unsplash/Pexels API, licence-safe) to every image field: "Choose from free photos". This removes the biggest blank-page problem after placeholders.
- Put **Logo and favicon** first in Theme settings (it is in Site preferences today); a new merchant looks for the logo in the design editor.
- First open of the editor: a 3-step tip ("Click anything on the page to change it", "Add sections here", "Publish when ready"), dismissible.

### 2.7 Defaults Jellyshop should fill in at sign-up

Shopify had all of these done before the merchant touched anything:

| Thing | Shopify default | Jellyshop now | Do |
|---|---|---|---|
| Delivery | "Standard" rate for the home country | "Set your delivery charge" setup step | Create a home-country flat rate at sign-up (e.g. £3.95, free over £50) shown as "Suggested — change any time" |
| Policies | Privacy policy automated and published; others "No policy set" with templates | Starter info pages as drafts | Publish an automatic privacy policy and a contact page at install; offer the rest from templates |
| Parcel | "Sample box 22 × 13.7 × 4.2 cm" | none | Optional: a default parcel for future carrier rates |
| Store hidden | Password page on until launch | Store public once published | Keep a shop private (password) until Go live |
| Business facts | Address, phone, delivery countries stored once and reused | Separate cards | Fine as is; reuse General in policies and footer (already done) |

### 2.8 Settings

Shopify: one left list of ~20 items with a **Search settings** box, store name and address at the top; General has a "seller health" checklist. Jellyshop: 8 grouped tiles + side list; clear wording, no search.

**Do in Jellyshop:** add a search box to the settings list (the page search exists; filter settings with it), and move the shop status / plan summary to the top of the settings list like Shopify's store card.

### 2.9 Analytics

Shopify shows an empty dashboard of zeros and grey blocks. Not a model to copy. Jellyshop's sales block should instead say "Your sales will show here after your first order" until there is one.

---

## 3. Layout and alignment (why Shopify "looks perfect")

Measured from the screenshots:
- **Two widths only.** Forms and settings use one narrow column (~750px content, side column ~300px on detail pages); lists use the full width. Every settings page starts at the same left edge with the same title size.
- **One page header.** Back arrow, breadcrumb (`Products / Add product`), actions on the right. Same height everywhere.
- **Cards with one corner radius, one border, one inner padding.** Sections inside a card are split by thin lines, not new cards.
- **Grey canvas, white cards**, black primary button, no colour except status badges.

**Do in Jellyshop:** audit every admin page against three rules and fix the outliers: (1) `AdminPage` header on every page (some pages still use their own), (2) only `narrow` (forms/settings/detail) or `full` (lists) width, (3) one card style, sections split by dividers. A Playwright check that measures the left edge and header height of every admin route at 1280px would keep it that way (same idea as the storefront design lint).

---

## 4. Suggested order of work

| Phase | What | Size |
|---|---|---|
| 1 | Home before launch: status pill, 4 picture cards, hide figures until first order, no "down 100%" | S |
| 2 | Sign-up defaults: home delivery rate, auto privacy + contact page, shop private until Go live | M (backend + migration-free) |
| 3 | Add product: guided only for the first product; one-page editor with chips for every later product | M |
| 4 | Payments: one home, "connect Stripe" card, manual payment methods (bank transfer, COD) | M (manual methods need order/checkout changes) |
| 5 | Store designs + editor: Private/Live switch, live preview, free photo picker, logo in theme settings, first-open tips | M |
| 6 | Layout audit: header/width/card rules on every admin page + an automated check | S–M |
| 7 | Empty states and settings search everywhere | S |

Phases 1, 6 and 7 are front-end only and can go first.
