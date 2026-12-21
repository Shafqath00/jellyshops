# Resthaven editor audit

The signed-in audit used an unpublished copy. Original design was restored and the published storefront was left unchanged. Shopify Dwell was added as a draft. No Shopify catalog changes were made.

## What was exercised

| Area | Evidence | Boundary |
| --- | --- | --- |
| Seven starter templates | 35 section placements opened in desktop and mobile preview in the first pass | Opening a panel does not establish that every field changes the rendered page. |
| Section and block settings | 25 section types, 69 reachable block types, 1,903 controls, 7,149 value cases | Registry tests exercise editor patches, JSON serialization and schema parsing. Choices cover listed options, range endpoints and representative inputs. |
| Responsive fields | 1,694 phone and tablet override and reset cases | The tests check device values and preservation of desktop settings. They do not measure every computed CSS property. |
| Theme settings | 285 settings, 742 values | Validation and theme resolution were checked. No visual comparison of every font and palette was performed. |
| Signed-in product editing | Changed the buying panel gap to 32 px on phones. Desktop remained 14 px. Reset returned mobile to 14 px. Changed installment copy, exercised off and two months, and restored defaults. | The preview used store data. No orders or actual payments were placed. |
| Nested editing | Duplicated, edited, hid, revealed, moved, undid and deleted a product trust point. Repeated the immediate edit while the save was pending. | The other block types have automated coverage. |
| Phone editor | Reloaded at 390 px, checked automatic device selection, switched Edit and Preview, opened Hero and product controls. | Browser emulation, no physical device testing. |

## Fixes and regression coverage

- Selecting a duplicate now follows the local edit. A delayed save can no longer select the copy over a more recent selection. The editor integration test holds the save open to exercise this race.
- New sections, presets and blocks also update selection after local validation. Failed validation leaves the previous selection in place.
- Moving a nested sibling into a group now updates its actual parent list and respects the three-level limit.
- Financing skips one month in both directions. Older one-month values display as off.
- Device defaults follow the screen until the merchant explicitly chooses a preview device.

## Dwell comparison

The Shopify draft exposed two hero media positions, mobile media, stacking, layout direction, alignment, position, gap, width, height, overlay styling and padding. Resthaven exposes a main and second image, an alternate mobile crop, stacking and phone spacing. The interfaces differ. Dwell showed separate app embeds and theme settings panels, and an explicit Save action. Jelly Shop autosaves edits.

Shopify disabled Default product and Create template under Products with zero assigned products. Direct product template comparison requires a product in the reference store. No claim of visual or behavioral equivalence follows from these checks.

## Remaining verification

- Compare product media, variant selection, unavailable combinations and purchase controls in Dwell once the reference store has a product.
- Exercise conditional field combinations, media uploads, dynamic sources, translations and app embeds against real store data. Verify the resulting preview and reopen the saved draft for each workflow.
- Investigate intermittent merchant-data errors during reloads separately from theme rendering.
- Repeat layout comparisons with matching content at phone, tablet and desktop widths.

The repeatable control inventory lives in [resthaven-controls.test.ts](../src/lib/settings-fuzz/resthaven-controls.test.ts). The [editor integration suite](../src/app/admin/s/%5Bshop%5D/online-store/editor/editor-page.test.tsx) covers selection during a delayed save.
