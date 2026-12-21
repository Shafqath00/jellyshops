# Shopify Horizon and Dwell compared with Jelly Shop Resthaven

**Product and engineering audit • 21 December 2026 • Research only**

## Recommendation

Prove one complete theme on real merchant data before expanding the catalog. Use Resthaven as the pilot. Keep public releases under Jelly admin review. Give merchants independent private designs and make template creation easy to find. Start with the way content, media and block order survive a merchant edit. A prettier theme picker alone cannot fix those problems.

### What was inspected

- **Shopify admin, directly observed.** The supplied store was running Horizon. I inspected the home hierarchy and hero settings, opened the product and page template menus, then opened and cancelled the new page template form. Save was disabled afterward. No theme was added, saved or published.
- **New theme selected for comparison.** [Dwell by Shopify](https://themes.shopify.com/themes/dwell/presets/dwell) appeared in Discover themes. It is a free Horizon-family design suited to Resthaven's home merchandise. Dwell findings below come from its public listing. Editor observations are from installed Horizon. I did not install Dwell or assume every setting is identical.
- **Jelly, directly observed.** Local test store running Resthaven in the merchant editor, including the preview, template toolbar, hierarchy and selected small heading. I checked the workspace source and ran six focused suites. This establishes local capabilities. Production configuration, publish behavior and user permissions were not tested end to end.
- **Source boundary.** Shopify publishes [Horizon source](https://github.com/Shopify/horizon). The public branch can differ from the installed release. This is a functional comparison of available UI, code and documentation. It does not cover Shopify's private backend or every third-party theme.

## 1. What merchants actually create

| Object | Meaning | Recommended Jelly ownership |
|---|---|---|
| Theme package | Versioned design rules, supported components, assets and starter layouts | Jelly admins approve public distribution. Authorized developers can supply private store packages. |
| Store design | A specific store's editable instance of a theme | Merchant can duplicate, experiment, preview and publish with permission. |
| Page template | A reusable layout for a resource type, such as a product or page | Merchant creates, names and assigns it. Show how many resources share it. |
| Section and block | A page region and its editable parts, such as a hero and its button | Merchant edits content and layout within the supported options. |
| Catalog record | The actual title, price, inventory, description and photos | Merchant maintains this once. A template reads the current record. |

**Example.** A shop sells beds and pillows. The owner duplicates Default product as Bed, adds a dimensions accordion, connects it to the current product's dimensions and assigns Bed to 12 products. Changing the accordion placement affects all 12. Changing one bed's dimensions affects only that bed. A pillow keeps the default layout. This is the most useful demonstration of successful template creation.

## 2. What Shopify exposes

### The actual Horizon session

| Surface | Observed behavior | Design implication |
|---|---|---|
| Theme library | Active Horizon, Edit, Import, Canvas creation and discovery cards for Horizon, Tinker, Dwell, Savor and Atelier | Separate choosing a theme from editing a page. |
| Editor | Sections, theme settings, app embeds, inspector, mobile preview, undo/redo, Save and Save as | The merchant can see both the scope and the state of the edit. |
| Home | Header with announcement and navigation, body with Hero and Featured collection, footer with Footer and Utilities | Shared regions are visible in context. This starter used only two body sections. |
| Hero content | Heading and button as separate blocks, with add, move, hide and remove actions | Content changes independently of the surrounding media. Some structural items, such as this header, had fewer actions. |
| Hero media | Two media slots, mobile stacking and alternate mobile media, section link, dynamic source and new-tab option | A landscape campaign can have an intentional phone composition. |
| Hero layout | Direction, baseline, alignment, position, 24 px gap, width, height, background, overlay color/style, reflection, 100/72 px padding values and custom CSS | These are observed values for this instance. They are not universal recommended spacing. |
| Page picker | Products, collections, collection list, cart, pages, blogs, search and 404 among the destinations | Put alternative layouts where the merchant already goes to change pages. |
| Pages → Create template | Default page had 0 assignments and contact had 1. The form offered Name and Based on, initially Default page. | Show impact and allow the source layout to be chosen in one step. |
| Products | Default product showed 0 assignments. Both default and creation were disabled in this session. | The exact cause was unverified. Explain unavailable actions and provide sample preview data in Jelly. |

### How a merchant uses it

1. Open a theme editor, select Pages and choose Create template. Give it a name and choose a base. For example, base a Showroom layout on Contact.
2. Change sections in the body, keep shared navigation intact, edit child blocks, review mobile and save. Select a resource for preview separately from assigning it.
3. Open the intended page record, select its theme template and save. Shopify's resource assignment options depend on the published theme. Verify the intended template is available before switching a store.
4. For repeated, product-specific content, connect a compatible field. A literal sentence entered into a shared template is shared by every assigned product.

Shopify describes [creation, preview and assignment](https://help.shopify.com/en/manual/online-store/themes/theme-structure/templates) and [dynamic sources](https://shopify.dev/docs/storefronts/themes/architecture/settings/dynamic-sources). I inspected the form without submitting it. The remaining steps describe the documented workflow.

### Why the alignment survives changes

- **One calculation sets the page edges.** In [Horizon base.css](https://github.com/Shopify/horizon/blob/main/assets/base.css#L269-L300), several width modes share a minimum 16 px side margin below 750 px and 40 px from 750 px, accounting for safe areas. The content width is a separate variable. A background can reach both viewport edges while its text starts at the same position as the grid below.
- **Scene layout and content are separate.** [Horizon hero](https://github.com/Shopify/horizon/blob/main/sections/hero.liquid) handles media and layout. [Theme blocks](https://shopify.dev/docs/storefronts/themes/architecture/blocks/theme-blocks) can be reused and nested. [JSON templates](https://shopify.dev/docs/storefronts/themes/architecture/templates/json-templates) store configured sections and their order. Theme authors decide which combinations are valid. Merchants cannot arbitrarily move every internal element.
- **Art direction carries across shopping tasks.** [Dwell](https://themes.shopify.com/themes/dwell/presets/dwell) pairs warm neutrals and serif type with collection callouts, a mega menu, galleries, vertical filtering, quick buy and a cart drawer. For Resthaven, carry the same palette, image crops and button hierarchy from the room photo to category cards, product gallery and bag. Test whether someone can find a bed by size and material without returning home.
- **Quality has release criteria.** Shopify's [Theme Store requirements](https://shopify.dev/docs/storefronts/themes/store/requirements) include performance and accessibility. Apply measurable checks to every Jelly release, including merchant edits that depart from the demo.

## 3. Jelly comparison and engineering evidence

Paths below are relative to the workspace. J refers to `jellyshops/`, B to `backend/src/`. A capability in code does not guarantee it is enabled on the hosted service.

| Area | Jelly evidence | Recommended change |
|---|---|---|
| Merchant templates | J `src/features/store-editor/components/template-actions.tsx` supports copy of active layout, basic layout, rename and deletion with restrictions. The template menu appears beside the page picker. | Combine the two entry points. Add a searchable base selector, thumbnail and assignment count before confirmation. Preserve the basic-layout choice. |
| Assignments | B `storefront/workspace/routes.ts` supports product, collection, page, blog and article with store permissions and revision checks. Product and collection use TemplatePicker. J `src/features/content-admin/content-item-editor.tsx` handles page/article. | Verify blog UI separately. Add a reverse list of assigned records, bulk reassignment and a warning before editing a shared layout. |
| Private packages | B `app/routes/storefront.ts` mounts package routes when configured. B `storefront/theme-packages/routes.ts` permits authorized merchant or developer upload, list, install and withdrawal. Replacing the draft requires its expected generation. | Check deployment wiring and expose private import with validation and a preview. Keep catalog approval separate. No need to open global publishing to every store. |
| Saved looks | B `storefront/theme-library/service.ts` stores a theme ID, version and settings under a name, up to 20 looks. That record alone excludes the page tree and assignments. | Distinguish Save style from Duplicate design. Duplicate the full draft graph and remap internal IDs, retaining store resource references. |
| Editor | Resthaven showed inspector, desktop/tablet/mobile, undo/redo, saved status, Publish, shared header/footer and overlays. Its small heading supported a data source, color, font, size, weight and alignment. | Keep these strengths. Show inherited values, scope, reset and a breadcrumb for every selected part. |
| Nested blocks | J `packages/storefront-registry/src/nested-blocks.test.ts` covers groups inside custom content, including two group levels, eight children per group and invalid combinations. | Reuse group controls where they serve the layout. Test moving a group between compatible parents without losing settings. Keep explicit limits. |
| Hero ordering | J `packages/storefront-renderer/src/sections/hero.tsx` filters headings/text together, then renders buttons in a later wrapper. The eyebrow and image are section fields. | A stored Heading → Button → Text order cannot render in that order through this path. Render ordered children with an explicit Actions group or constrain the tree to the actual slots. |
| Responsive media | The same hero renders one image with focal point, fit, responsive image sizing and an overlay. Resthaven has mobile-specific CSS. | Add independent mobile art direction, an optional second media slot, stacking, meaningful alt handling and a fallback. Different image resolutions alone cannot change the composition. |
| Alignment | J `packages/storefront-themes/src/themes/jelly-resthaven/theme.css` uses a 1280 px container fallback, 32 px desktop gutter fallback and shared page edge. Overlay copy also has a 620 px cap and 96/88 px inner padding. | Preserve the common edge. Separate outer section padding from inner copy padding. Expose the effective value and check that changing it moves the intended element. |
| Dynamic content | Jelly's Use store data control and `packages/storefront-schema/src/dynamic-sources.ts` already exist. Binding coverage for every field was not verified. | Filter sources by type and context. Show the resolved value, fallback, missing data and which record supplies it. |
| Extensions | Horizon exposed an app embeds panel. I did not verify an equivalent general-purpose Jelly marketplace integration. | Later, add approved extension slots for reviews, sizing and subscriptions. Define loading, error, uninstall and accessibility behavior first. |

## 4. The first defect to fix

The local Resthaven preview showed **line shirt, $10.00**, followed by copy describing a padded bed and a **View the bed** button. It also offered a bed shopping hotspot, £50 shipping messages, a sleep trial and named testimonials. These were preview observations. I did not establish that a public store displayed them.

The source explains the mismatch. In J `packages/storefront-themes/src/themes/jelly-resthaven/starter.json` around lines 909–915, the featured product has bed-specific text and a fixed button label without a selected product ID. J `packages/storefront-renderer/src/sections/showcase.tsx` around lines 139–152 chooses a product with index 0 as fallback, then reads the copy independently. The content and product can disagree even if the layout is pixel-perfect.

**Recommended behavior**

| State | Preview | Published result |
|---|---|---|
| Theme demo | Clearly labeled, coherent sample catalog, photos, reviews and policies | Demo records stay out of the merchant catalog and public output. |
| Real store, no selection | Choose a product prompt, with optional sample view | Omit the unconfigured feature or require a selection if essential. |
| Product selected | Resolve title, image, price and description together. Default to View product. | Display the selected available product. Preserve deliberate merchant copy. |
| Selection deleted or unavailable | Point directly to the affected section and offer replacement | Hide the feature or use an explicitly chosen fallback. Never silently substitute an unrelated item. |

Tag sample content at import. Ask for confirmation or removal of sample testimonials, discounts, shipping thresholds, guarantees and payment logos before first publication. Use configured currency and actual payment methods. Preserve manually edited text during upgrades. Existing stores need a review screen before any cleanup.

## 5. Build one polished Resthaven release

**Suggested starting composition.** Keep the current 13-section home as an optional extended design. Offer a compact starter with one hero, category navigation, a collection grid, a shoppable room and newsletter. Activate the remaining sections when the store has relevant content. This is a proposed design choice, not a universal section limit.

| Surface | Merchant controls | Guardrail |
|---|---|---|
| Header and footer | Logo width, menu, promotions, options for sticky behavior, footer groups | Mark shared scope. Wrap or collapse long menus before collision. |
| Hero | Media, mobile crop, heading, text, grouped actions, width, position, gap, overlay | One content edge, predictable stacking, contrast warning and text-only fallback. |
| Collections and cards | Source, columns per device, crop ratio, price, badges, swatches, quick buy | Shared media box, aligned price/action rows, no stretched one-item grid. |
| Product | Gallery, title, price, variant picker, buy group, accordions, related items | Preserve variant and purchase behavior. Disable invalid operations and explain why. |
| Cart and search | Drawer/page choice, recommendations, empty-state text, filters | Test empty results, sold-out variants, quantity updates and keyboard focus. |
| Content and campaigns | Reusable groups, template duplication, dynamic fields, alternate page layouts | Separate preview record, assignment and publication. |

### Suggested layout rules

Use the existing Jelly container and tokens. At a viewport of 1440 px with a 1280 px outer cap and 32 px gutters, the intended inner edge is (1440 − 1280) / 2 + 32 = **112 px**. At 390 px with 16 px gutters it is **16 px**. These are proposed test fixtures, not measured offsets. Compare logo, hero copy, section headings, first card and footer text against the same edge wherever meant to align. Allow explicitly centered and full-width exceptions.

Resolve theme default → section setting → block setting → device override. A reset should remove an override. Use named spacing steps with an advanced numeric control. Let a full-width background escape the content column without giving its copy a second gutter. Set a crop ratio by card family and preserve the focal point. Test multiline titles and translated labels before approving the default.

### Delivery order and acceptance tests

1. **P0 — Content integrity.** Fix featured-product and hotspot fallback, separate demo and store modes, review sample claims. Test zero products, one unrelated shirt, a selected bed and a deleted bed. No unrelated product should inherit a bed description.
2. **P0 — Preview fidelity.** Give the hero a single ordered content tree with optional action groups. Migrate legacy grouped buttons without changing existing appearance. Move a button above body text, reload, preview and publish to staging. Sidebar, visible order and keyboard order must agree.
3. **P1 — Responsive controls.** Implement separate phone media and second-slot stacking, then reuse spacing and alignment controls in image-with-text and collection cards. Test 320, 390, 768, 1024 and 1440 px, plus both sides of actual CSS breakpoints. Target ≤2 CSS px difference for intentionally aligned edges and zero unintended horizontal scrolling.
4. **P1 — Template management.** Combine picker and actions, add Based on and assignment counts. Create Bed from Default product, assign two beds, keep a pillow on Default, verify distinct dimensions and shared layout, then reassign safely before deletion.
5. **P1 — Private designs.** Duplicate a store design into a separate draft. Copy templates, shared regions, settings and assignment mappings, with stable asset references. Preview and publish the chosen revision atomically. Restore the previous version and prove the original remains unchanged. Reuse existing compiler and package services where possible.
6. **P2 — Theme authoring.** Give admins a visual preset builder using the same editor, starter layouts, allowed blocks, theme defaults, demo fixtures and release checks. Let merchants save private presets. Add reviewed submissions to the public library later. Defer AI creation until generated layouts pass the same checks.

**Release gate.** Compare editor and staging screenshots using identical data and viewport dimensions. Include long Tamil and English text, absent images, different ratios, a single product, a large collection, sale prices and unavailable variants. Run keyboard, focus, contrast, zoom and reduced-motion checks. Track layout shift and loading performance. Verify the purchase journey and rollback. Extend the existing J `e2e/jelly-resthaven-theme.spec.ts` coverage for overflow, accessible names, contrast, navigation and cart with these editing scenarios.

## 6. Verification record

From `jellyshops/`, ran `vitest run nested-blocks.test hero-layouts.test resthaven-conformance.test dynamic-sources.test template-actions.test template-picker.test`. **48 tests passed across 6 files.** This run did not include browser regression suites, deployment, payment, theme installation or publication. The mismatch was observed in the local preview and traced to source. No production changes were made.

**Decision for the team.** Keep Jelly's React renderer, registry and versioned designs. Use the pilot above to decide whether a merchant can change a real storefront without developer assistance. Once it passes, reuse its tested layout components and release checks across the catalog.
