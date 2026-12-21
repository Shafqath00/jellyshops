# Handover: Resthaven theme editor (21 December 2026)

Branch `redesign/jelly-shop-ui`. Everything below is committed and pushed. Read the root `CLAUDE.md` first.

## What this work is

A Shopify-style theme editor for Resthaven ("like Shopify Dwell"): every section and block can be selected and edited in the preview on desktop, tablet and phone; nested content groups; header/footer block editing; product page gallery and phone options; and **design copies** (Online Store > Edit theme > Theme settings > Duplicate design), which store a complete draft (theme settings, menus, shared sections, saved sections, templates, template assignments) and switch between them.

Gap list used for the work: `docs/reports/2026-12-21-theme-editor-shopify-gap-list.md`.

## Where the code is

- Design copies backend: `backend/src/storefront/theme-library/designs.ts` (+ `designs.test.ts`), routes in `theme-library/routes.ts`: `GET/POST /api/stores/:id/storefront/designs`, `POST .../designs/:id/open`, `PATCH .../designs/:id` (rename; id `active` renames the open design), `DELETE .../designs/:id` (never the open one).
- Migration `20261221000000_storefront_designs.sql` (both migration folders): table `StorefrontDesign`, column `StorefrontWorkspace.designName`. **Applied to staging only, not production.** Checked: RLS on, `backend_access` policy for `jelly_backend` only, no browser grants.
- Editor UI: `jellyshops/src/features/store-editor/components/design-copies.tsx` (duplicate, open, rename, delete), client calls in `store-editor/api/client.ts`.
- Example product for empty shops on product templates: `store-editor/example-product.ts`, used by `hooks/use-editor-derived.ts` and `preview-context.ts`.
- Editor preview prices use the shop currency (`listCatalog(storeId, currency)`, `previewCurrency()` in `use-editor-lifecycle.ts`).
- Section text alignment for platform-default themes (Resthaven etc.): block at the end of `jellyshops/src/app/themes/storefront-base.css`.
- Renderer fixes: `sections/showcase.tsx` (Featured product and Shop the look drawn in the editor before a product is chosen; rotating announcement shows the selected message), `sections/footer.tsx` + `home-sections.tsx` + `render-registry.tsx` (`selectedBlockId`), `sections/theme-pack-sections.tsx` (404 button selectable and styled by its block settings).
- Registry: footer newsletter fields only show while the newsletter is on (`sections/layout.ts`).

## How it was checked

- Staging test store **"Resthaven QA"** (`resthaven-qa`, id `store-52f9ba17-3b2b-4355-9881-d31b74f18700`, GBP) under the owner's account, with the Resthaven starter and its sample pack. Design copy "Resthaven custom" is the open design; "Original design" is stored. Custom product template "Mattress" (template id `8b188c35-283d-4464-8a58-24a5828e2d90`). Nothing published. The owner's account is at its limit of 10 stores.
- Local: backend on 3001 (`node --import tsx src/server.ts` with `CORS_ORIGINS` including `http://localhost:3210`), admin on 3210 (`.claude/launch.json` "jellyshops-admin").
- Scripted sweep in the signed-in editor: select every section, part and block, change a text field, check the preview updates, check no sideways scroll, then revert. Done for home, product, Mattress, collection, bag, search, page, blog, article, 404 at desktop width; home and product at phone width. No console errors.
- Tests: frontend renderer/store-editor/themes/online-store (151 files, 874 tests), backend storefront (44 files, 207 tests), both typechecks clean, backend tarballs repacked and `prepare-shared-packages.mjs --check` passes.

## Still open (start here)

1. **Rating part on product pages:** "Text after the rating" does not change the editor preview; it shows 0 stars and "Shows once your store has a published review" although the store has 12 published sample reviews. Probably the editor preview has no review summaries (`commerce.ratings`). Decide whether to give the preview sample/real ratings.
2. **Monthly payment text** (Product title and price) did not show in the preview; probably needs monthly payments switched on. Confirm, and consider showing it in the editor while the field is being edited.
3. Phone pass on the collection template; tablet spot check of all templates.
4. Top bar shows the theme name, not the open design's name.
5. Product templates: no "which product to preview" picker on the template itself, and templates are created from the Templates menu rather than the page picker (Shopify does both from the picker).
6. Collection banner image part is not outlined when selected.
7. Click-test rename and delete of design copies in the browser (unit-tested only).
8. **Production:** apply `20261221000000_storefront_designs.sql` (and the untracked-until-now `20261218000000_customer_account_mode.sql`, `20261218010000_settings_review.sql`, which are not on staging either) before deploying the backend.
9. The tracked `jellyshops/.env.local` now points the local frontend at the Firebase emulator (`127.0.0.1:5001`); switch it back to `http://127.0.0.1:3001` if you run the local backend.

## Notes

- This commit also includes other in-progress work that was sitting uncommitted in the tree (admin home/guided setup, settings pages for payments and customer accounts, removal of the Make it yours feature, section groups, launch fixes). It was committed as-is at the owner's request; it is not covered by this note beyond the tests listed above.
- The editor preview frame copies stylesheets when it loads, so reload the editor after CSS changes.
- Run frontend tests with `NODE_OPTIONS=--no-experimental-webstorage`.
