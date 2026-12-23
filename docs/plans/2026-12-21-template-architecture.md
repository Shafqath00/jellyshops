# Jellyshop template architecture, and one flagship template (2026-12-21)

Status: **for the owner's review.** Nothing in the code was changed for this document.

It answers three questions:

1. How does Shopify build a template, and where are we different?
2. How will a Jellyshop template be built and edited from now on?
3. How do we build one complete, well-structured flagship template on that model?

It builds on the earlier studies, which looked at Shopify's Dawn, Horizon, Tinker and Pebble themes, Shopify's developer docs and Shopify's theme editor in the owner's store:
`docs/template-analysis.md` (16 Nov), `docs/reports/2026-11-12-shopify-theme-architecture-gap-analysis.md`, `docs/plans/theme-foundation-plan.md`, `docs/reports/2026-12-21-theme-editor-shopify-gap-list.md`. Shopify was not opened again for this document.

---

## 1. Why our templates don't feel like Shopify's yet

Most of the Shopify-style system already exists. Phases T1-T7 of `docs/template-analysis.md` built JSON templates per page, sections with blocks (nested up to 3 levels), static blocks, block sets, section limits, header/footer/overlay section groups, a main section on every page type, colour schemes, text styles, presets, phone and tablet values, draft and publish, and one renderer for the editor and the live store.

The problem is that **no template is built only from that system**. Every template carries layers from earlier attempts:

| Problem | What we measured today | What you notice in the shop |
| --- | --- | --- |
| **Four ways to style a theme** | Scorecard: Resthaven uses the platform base; Minimal, Harbour and Avenue use old global rules + the theme kit; Forma, Halo and Diode bring their own full CSS. | Each template has a different level of polish. A fix in one does not reach the others. |
| **The shared CSS grew by patching** | `storefront-base.css` is 325 KB in 143 pieces, mostly added at the end after each phase. There are also `platform-base.css` (74 KB), `section-defaults.css` (36 KB), two theme-kit files (79 KB) and 6 theme files (27-74 KB each). | Rules fight each other. Small spacing and alignment differences appear between sections. |
| **Themes restyle the inside of our components** | 5 to 43 internal class names styled per theme (scorecard). | A change to a section's markup breaks a theme without warning. |
| **No starter uses header/footer groups** | Built in November (T6), but all 7 starters still put the header and footer inside each page. Scorecard column is "no" for every theme. | The header and footer areas can't take extra sections in any template. |
| **Built-in words can't be edited** | "Add to bag", "Search", "Your bag is empty" and ~60 other words come from a fixed dictionary (`storefront-words.ts`). | The owner can't change some text they can see. |
| **Too many free-form style settings** | 61 sections, 76 blocks; sections average 10 settings, the biggest 38, plus 21 shared style settings under Advanced. | It's easy to make a section look out of place, and hard to find the right setting. |
| **Effort spread over many templates** | 7 complete templates plus 7 token presets, each at a different stage (best: Resthaven 7/9 checks). | No one template is finished all the way through. |

So the fix is not more features. **We build one template that uses only the final model, from the first line**, and then make it the base for every future template.

---

## 2. How Shopify builds a template

### 2.1 What one Shopify theme contains

```
layout/theme.liquid            the page frame: <head>, header group, main, footer group, overlay group
templates/*.json               one file per page type (index, product, collection, cart, search, page, blog,
                               article, 404, list-collections, password, gift_card); lists sections in order
sections/*.liquid              each section: its own markup + CSS + a {% schema %} with settings, blocks, presets
sections/header-group.json     the header area: announcement bar, header, any allowed section
sections/footer-group.json     the footer area: newsletter, footer, any allowed section
blocks/*.liquid                theme blocks: small reusable pieces (text, image, button, group, accordion...)
                               that any section accepting "@theme" can use, nested inside each other
snippets/*.liquid              shared markup (product card, price, icons)
config/settings_schema.json    the theme settings the owner sees (colours, type, buttons, cards...)
config/settings_data.json      the saved values, plus "presets" (whole looks of the same theme)
locales/*.json                 every word the theme shows, editable by the owner ("Edit default theme content")
assets/                        CSS, JS, images
```

### 2.2 The rules that make Shopify themes consistent

1. **One page = a list of sections.** A template is data (JSON), not code. Up to 25 sections per template, 50 blocks per section.
2. **Each page type has a main section with fixed parts.** The product page's "Product information" holds the gallery and buying details; the owner can reorder and add details, not break the page.
3. **Header and footer are groups.** The owner can add sections above or below the header and footer, on every page at once.
4. **Blocks are the building material.** Modern themes (Horizon, Pebble) have about 50 shared blocks and a few generic sections. Variety comes from presets: ready-made sections built from blocks.
5. **Settings say what the thing is for, not how to draw it.** A section picks a colour scheme, a width, a spacing size. Colours are chosen from the theme's palette. Exact pixels are rare.
6. **One design system per theme.** Colour schemes, type scale, button style, card style and spacing are theme settings; every section reads them.
7. **Every word and every image is editable.** Text in settings, the rest in locales.
8. **Theme Store rules.** All page types present, accessibility and speed checked, demo store with real content, several presets.
9. **Dawn is the reference.** Shopify keeps one clean reference theme, and many themes start from it.

### 2.3 How the owner edits a Shopify template

- Left: a tree for the open page in groups **Header / Template / Footer (/ Overlay)**. Every section opens to its blocks with "Add block". Eye to hide, drag to reorder.
- Middle: the live page. Clicking anything selects the section or block that draws it.
- Right: the settings of what is selected, and nothing else.
- "Add section": one searchable library of presets, each with a picture.
- Theme settings: a short list of folded groups (colours, type, buttons, cards, cart...).
- Save, then publish the theme.

### 2.4 Shopify compared with Jellyshop today

| Shopify | Jellyshop today | Gap |
| --- | --- | --- |
| Templates as JSON per page type | Same (templates in the draft workspace, page types incl. alternate templates) | none |
| Main section with fixed parts on each page | Same on all 8 page types (T5) | none |
| Header/footer/overlay groups | Built (T6), **no starter uses them** | starters |
| ~50 shared theme blocks, nesting | 76 blocks, `@content`/`@product`/`@app` sets, 3 levels (T1-T4) | none |
| Section presets with pictures | 18 Custom section presets + section variants, live preview (T3) | more presets per template |
| Theme writes its own clean markup + CSS | Platform owns markup (on purpose: no uploaded code); themes restyle it, **4 styling models, patched base CSS** | **main gap** |
| One settings schema | Done (Phase 1, 13 Nov) | none |
| Colour schemes, text styles, buttons, cards | Done, up to 16 schemes, text roles (T7) | old "Background" choice still in Minimal/Avenue |
| Every word editable (locales) | Fixed dictionary | **gap** |
| Settings about purpose, palette colours | Universal settings up front, palette links (T7); many free px values remain | trim per section |
| Presets (whole looks) + demo store | Theme styles (4 per theme), demo packs for 5 themes | finish per template |
| Reference theme (Dawn) | None. Generator `extends` Minimal or Avenue, both on legacy CSS | **gap** |

Where we are ahead, and will keep it: phone and tablet values for every section, publish history with restore, design copies, layout upgrades with Undo, built-in reviews, filters and compare.

---

## 3. The Jellyshop template architecture

### 3.1 Decisions

1. **Declarative templates stay** (decided 3 Nov): a template is data and CSS tokens, never uploaded code. The platform's sections and blocks are our "Liquid".
2. **One reference template, like Dawn.** We build a new flagship on the final model only. Every future template starts from it (`extends`) and changes tokens, presets, starter content and a small identity CSS file.
3. **The platform CSS is rebuilt in layers**, so a template never fights it.
4. **Everything the shopper sees is editable** within two clicks of the preview, and a test proves it.
5. **Live stores never break.** Theme ids and versions never change; old templates keep their CSS; structure changes reach stores only through layout upgrades with Undo.

### 3.2 The layers (from bottom to top)

```
1. Platform tokens       --j-* contract: colours by scheme role, type scale, spacing, radius, motion
2. Section defaults      layout of every section and block, zero specificity, tokens only
3. Platform components   the designed look of every section and block (today's platform-base.css,
                         cleaned up and split by component)
4. Theme                 theme.json defaults + colour schemes + fonts, and identity.css on named parts only
5. Owner                 theme settings, section/block settings, custom CSS
```

Each layer may only use the ones under it. In CSS this becomes `@layer jelly.tokens, jelly.defaults, jelly.components, jelly.theme, jelly.owner;`, so the order is guaranteed instead of depending on file order and selector weight.

### 3.3 What one template folder contains

```
packages/storefront-themes/src/themes/<id>/
  theme.json          name, version, extends, defaults for platform settings, colour schemes, fonts
  starter.json        header group, footer group, overlay group, and one template per page type
  presets/*.json      2-4 whole looks: style + starter changes + demo content choice
  identity.css        only tokens and named parts (theme-parts.ts); at most ~150 lines
  demo-content.json   products, collections, reviews, pages, menus for the demo store
  kit.json            content slots (headline, intro, hero photo...) for new stores
  layout-history.json earlier starters, so existing stores can be offered upgrades
  assets/             photos (WebP, with -640/-1024 copies), recorded in SOURCES.md
  SOURCES.md
```

It's the same shape as today's folder themes. The difference is **what is allowed in them**: no copy of platform settings, no internal class names, no layout rules that the platform already provides, no header/footer inside page templates.

### 3.4 How a page is put together

```
Layout (one per store)
├── Header group     announcement bar, header, optional sections (e.g. trust strip)
├── Template         the page type's list of sections (max 25)
│   ├── Main section     fixed parts (static blocks) + free blocks from @product / @content
│   └── Other sections   content sections or Custom section, each with blocks (max 50, 3 levels)
├── Footer group     newsletter, footer, optional sections
└── Overlay group    slide-out bag, pop-up, (search panel, quick add: to be built)
```

Every setting is one of three kinds:

| Kind | Examples | Rule |
| --- | --- | --- |
| **Content** | heading, text, photo, product, collection, menu, link | shown first, always |
| **Purpose** | colour scheme, width (page/narrow/full), spacing (S/M/L), layout choice, show on | 3-6 per section, shown under the content |
| **Fine control** | exact px, fonts, shadows, gradients, custom CSS | folded under Advanced |

### 3.5 How a template is created (for us and for future templates)

1. **Brief** in `docs/theme-briefs/<id>.md`: who it's for, mood, colours, fonts, the home page story, which signature pieces.
2. **Tokens and style guide first.** Set colour schemes, type and buttons in `theme.json`, check them on `/theme-preview/<id>` (Style guide tab) before any page.
3. **Starter**: compose each page from platform sections and presets. No new markup unless a section is genuinely missing, and then it is built in the platform for every theme.
4. **Identity CSS**: only what makes the look unique (e.g. hero type treatment, card corners), only on named parts.
5. **Presets and demo content**: 2-4 looks, photos made for the template.
6. **Gates** (all automatic, all blocking): scorecard 10/10 (below), design lint tidy + messy, merchant-edit fuzz, editability check, axe incl. contrast, Lighthouse budget, conformance suite.
7. **Staging demo store** and a signed-in editor sweep.

For later templates, steps 2-5 mostly become `node scripts/new-theme.mjs <brief>` on top of the flagship.

### 3.6 How a template is edited by the shop owner

The editor already works the Shopify way (tree in groups, click to select, settings of the selection only, Add section library, theme settings in folded groups). What this architecture adds:

- **Every visible thing is reachable.** Clicking any text, photo, button or icon in the preview selects the setting, block or part that draws it. Built-in words (e.g. "Add to bag") open a "Shop words" panel where they can be changed.
- **Header and footer show their groups** in every template, with Add section.
- **Short panels.** Content first, then purpose, then Advanced folded.
- **Presets everywhere**: sections, blocks, and whole looks (theme styles).
- **Safe by design**: essential parts can't be deleted, limits stop duplicates, Reset design puts a section back to the template's look.

### 3.7 Checks that keep every template this way

| Check | What it proves | Exists? |
| --- | --- | --- |
| Theme scorecard | platform styling, no internals, platform settings, main sections, **groups used by the starter (real check, today hard-coded "no")**, demo content, kit, conformance, no lint findings, **editability** | partly |
| Design lint | edges, gaps, title sizes, rows, tap targets, contrast; tidy and messy data; 3 widths | yes |
| Merchant-edit fuzz | random reorders, schemes, fonts keep the page readable | yes |
| **Editability check (new)** | every visible text and image in every preview page is inside something the editor can select | no |
| Settings fuzz | random valid settings never break a section | yes |
| CSS budget (new) | identity.css ≤ ~150 lines, theme CSS ≤ 8 KB gzip | no |
| Lighthouse | speed, accessibility, SEO budgets on the demo store | yes (manual run) |

---

## 4. The flagship template

### 4.1 What it is

A new, general-purpose template built only on the architecture above, the way Dawn is for Shopify. It must look premium as it comes, work for most kinds of shop, and be the base that every later template extends.

Working name: **Jelly Origin** (id `jelly-origin`; to be checked against the Shopify Theme Store before release, as the earlier names were).

Why a new one instead of finishing Resthaven: Resthaven is a bed showroom theme with a lot of showroom-only pieces and stores already on it, and Minimal/Avenue carry the legacy CSS. A clean general template gives a base with nothing to unlearn. Resthaven and the others then move onto the cleaned platform layers afterwards (section 4.4).

### 4.2 What "complete" means for it

- All page types: home, collection, all collections, product, bag + slide-out bag, search, information page, blog, article, 404, password/opening soon, and the checkout, account and order pages styled from its tokens.
- Header, footer and overlay groups used.
- Every visible piece editable (editability check passes).
- 3 presets (whole looks) with their own demo content and photos.
- Scorecard 10/10, design lint, fuzzes, axe and Lighthouse budgets pass; desktop, tablet and phone checked by screenshots.
- Installed on a staging demo store and swept in the signed-in editor.

### 4.3 Phases

Each phase ends with tests, screenshots at 1280/820/390, a commit and a report, and waits for your go-ahead.

| Phase | Work | Done when |
| --- | --- | --- |
| **F1. Clean platform layers** | Put the platform CSS into the five cascade layers; split `storefront-base.css` by component; remove rules that later rules override. Old templates keep exactly how they look. | Every existing theme preview page pixel-identical before/after (apart from photo loading); file sizes reported |
| **F2. Editability** | "Shop words" (owner-editable built-in words per store, falls back to the dictionary); the editability check; fix every gap it finds (header icons, footer bottom line, empty states, bag and search words...) | Editability check passes on the platform baseline page |
| **F3. Flagship skeleton** (built 2026-12-22, brief `docs/theme-briefs/jelly-origin.md`) | Brief, tokens, style guide, `theme.json`, starter with groups and main sections on every page type, no identity CSS yet; real scorecard groups check | `/theme-preview/jelly-origin` draws every page; scorecard 10/10 |
| **F4. Page design** (done 2026-12-22, screenshots approved by the owner) | Home, collection, product, bag, search, content pages, 404, checkout/account look; identity CSS on named parts; trim each used section's settings to content / purpose / Advanced | Design lint, fuzzes and axe pass; you approve the screenshots |
| **F5. Presets and content** (looks, sample shops and installing built 2026-12-22, screenshots approved; real photos for all three made 2026-12-23; staging shops made and checked the same day; phone speed is under the Lighthouse target) | 3 looks, demo packs, photos made with ChatGPT (as for Resthaven), kit slots | Each preset installs on a staging demo store and passes Lighthouse |
| **F6. Make it the base** | Generator extends it; developer guide rewritten for this model; all gates blocking in CI; plan for moving the 7 existing templates onto the clean layers | A test template generated from a brief passes every gate with no hand-written CSS beyond named parts |

**Seen in F3, for F4** (all platform base design, so every platform-styled theme gains): the photo hero ignores "full bleed" and sits in a rounded box; the article page's title is small and does not line up with its text; the email sign-up ignores its Left alignment; on phones the shop name sits against the icons; menu arrows stand far from their words; three category tiles leave a gap on phones, and their names touch the photo; blog cards have no photo; blog dates are written the American way.

**Photos (2026-12-22 and 23):** 56 photos made with ChatGPT replaced the drawings of all three looks (shot lists in `docs/theme-photos/`, converted with `scripts/theme-photos-to-webp.mjs`). The photo header's shade now sits behind the words only when they are low on the left (heroes carry `data-position`), so the starter's even darkening went from 30 to 10; words placed elsewhere keep the even shade.

**F5, what was done:** presets as data (`storefront-themes/src/theme-presets.ts`, `themes/<id>/presets/*.json`): a look is theme settings, other words and links for the starter's own sections, a home page order, a menu and a sample shop, installed under `<theme id>:<preset>`. Origin has three: Fashion (default, 12 sample products), Home goods and Beauty (9 each). They show as Theme styles in the editor, install as whole looks from Store designs (once the theme is released in F6), and have previews that the design lint, the merchant-edit fuzz, the editability check and the one-render-path test cover. A test refuses links and searches that find nothing in the look's own sample shop. The pictures are drawings; the photo lists are in `docs/theme-photos/`. Lighthouse on a local production build with a stand-in backend (six pages a look): performance 85 / 83 / 86 on average (computer 98 to 99, phone 61 to 78), accessibility 100. Staging shops (2026-12-23, `/origin-fashion-demo`, `/origin-home-demo`, `/origin-beauty-demo`, owned by the test merchant; made with `backend/scripts/install-resthaven-demo.ts --design <look>`, which now takes any design with a sample shop, puts the design's own photos and product pins in, writes the pages the footer links to, and uses Go live): home, a collection, a product and an information page of each at 1280 and 390px had no errors, broken photos, sideways scroll or axe WCAG A/AA findings; every link on the home pages works and menu searches find products; the bag and the start of checkout work (no payment account, so no order was placed). Lighthouse through a local production build: 78 on average for each look (budget 80; computer 94 to 98, phone 55 to 63), accessibility 100. The phone score is the platform's scripts, about 340 KB on every store page (`/resthaven-demo` scores 56 in the same setup). Origin's photos have no smaller copies for phones (`THEME_PHOTOS_WITH_COPIES` needs one width for a whole theme, Origin has several). Found and fixed on the way: live search now also reads tags, product type and brand (menu links such as "Women" found nothing before); a highlight colour that cannot be read on a colour scheme gives way to that scheme's text colour; on platform-styled themes a long shop name no longer runs under the phone header's icons, sale badges follow the shape and position settings, size buttons follow square buttons, and gallery buttons stay visible on any photo.

**F4, what was done:** everything in the list above, plus: posts' featured images now reach the storefront (backend public blog and article context sends `imageUrl`), dates follow the shopper's language, heading weight follows the theme setting on every platform-styled page, the slide-out bag and the line under the footer use the theme's font, "Remove" no longer splits over two lines on phones, checkout and account cards take their corners and fill from tokens (`--j-checkout-radius`, `--j-panel-bg`). Settings: spacing values of the hero, image with text and Main product sections moved to Advanced; fifteen 404 settings that nothing read are gone. **Not in F4:** an all-collections page (there is no `/collections` page at all yet; it needs a page type of its own), the password page (it is one platform page for every theme).

**For F7:** the design lint now checks Blog and Article pages; the older themes' blog titles are too large there (13 known findings, in `e2e/design-lint.baseline.json`).

**For F6/F7:** moving an existing theme onto groups needs the layout upgrade to move a store's template header and footer into groups; today it only matches shared sections by id.

Sizes: F1 and F4 are about a week each; the others a few days.

### 4.4 What happens to the existing templates

They keep working unchanged. After F6, each one moves onto the clean layers in turn (Resthaven first, as it is closest), with before/after screenshots and a layout upgrade with Undo for stores. That is the old T8 phase, now with a clean target to move to.

---

## 5. Decisions needed from you

1. **New flagship or finish Resthaven?** Recommended: new flagship (`jelly-origin`).
2. **What kind of shop should the flagship show first?** Recommended: fashion and lifestyle, with presets for home goods and beauty. It shows off photos, collections and product options.
3. **Start with F1 (clean the platform CSS) or F3 (build the flagship on today's layers)?** Recommended: F1 first. Building on the patched CSS would repeat the problem.
4. **Photos**: made with ChatGPT in your Chrome, as before?

## 6. Not verified here

- Shopify was not opened again today; Shopify details come from the earlier studies and Shopify's docs.
- Sizes and counts are from the code on branch `redesign/jelly-shop-ui` today (`docs/schemas/sections.json`, CSS file sizes, the theme scorecard).
