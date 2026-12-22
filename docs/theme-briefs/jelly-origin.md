# Jelly Origin — design brief

The flagship: the general-purpose design a new shop starts from, and the reference every later theme is built like
(`docs/plans/2026-12-21-template-architecture.md`, phases F3 to F6). It has the job Dawn has for Shopify: plain enough for any
product, finished enough to open with.

**Name:** the internal id `jelly-origin` never changes. The name merchants see is still open: Shopify has a free theme called
Origin (checked on the Shopify Theme Store, 22 December 2026), so a different display name must be chosen before release.

## Who it is for

A shop with 5 to 500 products, an owner with a phone camera and no designer. The first look shows fashion and everyday
goods, because clothes test everything a shop needs: sizes, colours, several photos, careful product text. Home goods and beauty
come later as presets (F5): other settings and content on the same design, no other stylesheet.

## Mood

Clear, calm, practical. White paper, near-black ink, one deep green. The product photo is the loudest thing on every page.
Nothing decorative that would look wrong next to a different product.

## Colours

| Role | Value | Use |
| --- | --- | --- |
| Page | `#FFFFFF` | Scheme 1 White |
| Mist | `#EEF1EE` | Scheme 2, quiet bands and photo backgrounds |
| Fern | `#2F4F3E` | Scheme 3 and the highlight colour (9.0:1 on white) |
| Ink | `#15181A` | Text, buttons, scheme 4 (footer) |
| Soft text | `#565D5A` | 6.6:1 on white |
| Sale | `#B3261E` | Badges and reduced prices |

## Type

Jost for headings (medium weight, sentence case, slightly tight) and Inter for text. No other font: labels, prices and buttons are
Inter. The header photo's title is 64px on desktop and 38px on phones, page titles 46px and 30px, section titles 33px and 26px; body 16px.

## Shape

Buttons, fields and panels 8px corners, photos 4px. Hairlines instead of shadows. Product photos 4:5 in one fixed frame, so mixed photos line up.

## Home page story

1. Header photo with one line and one button: what the shop sells.
2. Shop by category: three photo tiles.
3. New in: eight products.
4. The making story: photo and words on Mist.
5. Shop the look: one photo with two pins on it.
6. How it works: three short columns. No promise the owner has not made (no "free delivery" or "30 days" written for them).

The email sign-up and the footer are the footer group, so they are on every page once.

## Signature pieces

- **Shop the look** on the home page, for outfits and for shelves.
- **Colour dots on product cards**, linked to the product's other colours.
- **The buying column**: size, colour, quantity, Add to bag, delivery estimate, then fold-out description and details, in one
  section next to the photos.

## Three looks

One theme, one stylesheet, one set of pages; each look is a preset file (`presets/*.json`, see the developer guide).

| Look | For | Colours | Type and shape | Home page order after the header photo |
| --- | --- | --- | --- | --- |
| Fashion (default) | Clothes, shoes, accessories | White, near-black, Fern green | Jost and Inter; 8px corners; 4:5 photos | Categories, new in, story, outfit, how it works |
| Home goods | Ceramics, linen, lighting, small furniture | White, flax, indigo; iron footer | Libre Baskerville and Work Sans; square buttons and square photos | Categories, a corner to read in, new in, story on indigo, how it works |
| Beauty | Skincare, bath, hair, make-up | Porcelain, pale blue, beetroot | Cormorant Garamond and DM Sans; thin icons; ratings on cards; 4:5 photos | Six products, story on beetroot, categories, two steps, how to choose |

Previews: `/theme-preview/jelly-origin`, `/theme-preview/jelly-origin-home`, `/theme-preview/jelly-origin-beauty`.

## How it is built

Only shared parts: header, footer and overlay groups; one main section per page type; settings; tokens. `theme.css` sets token
values, then about twenty short rules on named parts (header photo, category tiles, product cards, price, bag lines). No
renderer class, no text.

| Phase | What it adds |
| --- | --- |
| F3 | This brief, tokens, `theme.json`, starter for every page type, placeholder pictures and products, preview |
| F4 | The designed pages, approved from screenshots |
| F5 | Three presets, demo packs, real photos |
| F6 | Release: the base for generated themes |

Until F6 the theme is marked `"draft": true` in `theme.json`: it works in previews and tests, and merchants do not see it in Store designs.
