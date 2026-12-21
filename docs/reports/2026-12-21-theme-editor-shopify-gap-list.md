# Theme editor: gap list against Shopify (2026-12-21)

Short comparison of Jellyshop's full-screen editor (`/admin/s/<shop>/online-store/editor`) with Shopify's theme editor, and what was changed today.

## How this was checked

- Jellyshop: the code in `features/store-editor/` and the signed-in editor on local store `test2` (localhost:3000, 1536px wide). Nothing was saved or published there: only selecting sections and opening panels.
- Shopify: today's attempt to open the editor in the user's Shopify store (Online Store > Edit theme) loaded the admin, but the editor frame never drew in Chrome (known extension problem on this machine). The comparison therefore uses the editor as recorded on 2026-11-06 and 2026-11-16 (`docs/template-analysis.md` sections 3.5 and 3.7: Tinker and Pebble, read only). Nothing was saved there.

## Shopify's layout, in one line each

- Top bar: exit, theme name, page picker (with "Create template" inside it), inspector, phone preview, undo/redo, Save.
- Left: one tree per page, in groups Header / Template / Footer (/ Overlay), each section opening to its blocks and "Add block"; hide with the eye, drag to reorder.
- Settings of the selection only; "Remove section" at the bottom. Blocks are never listed twice.
- Add section: one searchable library, presets with a thumbnail.
- Theme settings: a list of folded groups; "Theme style" near the end.

## Gaps found

| # | Jellyshop before | Shopify | Done today |
| --- | --- | --- | --- |
| 1 | Section settings panel listed the section's blocks ("Content blocks"), its parts ("Parts of this section") and a group's blocks again, under the settings. The tree already lists all three. | Blocks appear only in the tree. | Removed the three lists from the panel. |
| 2 | "Shared and saved sections" box under every panel, even with nothing selected. Inserting a shared section was only possible there. | No such box; everything you can add is in Add section. | Shared sections are now listed at the bottom of Add section. Share / Save to library / Make a separate copy moved to a folded "Reuse this section" (or "Shared section") row on the section panel, next to Reset design. |
| 3 | Every heading, text, button or image block saved with an empty child list got its own indented "Add block" row in the tree (bug: any block with `blocks: []` was treated as a group). | "Add block" only under sections and groups. | Fixed: only blocks that can hold blocks get one. Test added. |
| 4 | Generic help lines under obvious fields ("The title shown in this section.", "The text shown to your customers.", "Choose the product to display."…). | Short labels, help only where needed. | Removed the generic lines; real per-setting descriptions stay. |
| 5 | Theme settings opened with Theme styles, then the full Saved looks form, then the settings groups. | Settings groups first, style near the end. | Saved looks folded into one row below the settings groups. |
| 6 | "Add content block". | "Add block". | Renamed (panel button and picker title; e2e spec updated). |

## Gaps left (not changed today)

- **Save model.** Shopify edits until Save; Jellyshop saves every change straight into the draft and has a separate Publish. Kept on purpose (save queue, undo and publish were to stay intact).
- **Template actions** (create/rename/delete alternate templates) sit next to the page picker; Shopify puts "Create template" inside the picker. Small move, but those files hold other sessions' staged edits (`template-picker.tsx`, editor `page.tsx`), so left alone.
- **The right panel's name** stays "Section settings" even when it shows theme settings (tests use the name).
- **Editing language** select in the top bar shows only when a store has extra languages; Shopify keeps languages outside the editor. Left as is.
- **Advanced section styling** (gradient, fonts, sizes, shadow, opacity, custom CSS) is already folded under Advanced. Shopify shows far fewer free-style options. Removing them would drop settings that saved stores use, so it needs the owner's decision first.
- **Reset design to defaults** has no Shopify counterpart; kept (it changes no stored data until used) but moved to the quiet row at the bottom.
- The admin sidebar showed store "test" while the address was `test2` after a reload (store card follows the last-used store until the gate catches up). Seen, not investigated.

## Files changed

- `features/store-editor/components/workspace/editor-inspector-panel.tsx` (panel lists, Add section shared sections, Reuse row, Saved looks fold, wording)
- `features/store-editor/components/inspector/setting-groups.tsx` (generic help lines)
- `features/store-editor/components/template-hierarchy.tsx` + test (Add block only for groups)
- `app/admin/s/[shop]/online-store/editor/editor-page.test.tsx` (panel holds settings only)
- `e2e/editor-tools.spec.ts` ("Add block")

Tests: all 74 store-editor and editor page test files pass (300 tests), plus the new tree test; type check and lint clean for the changed files. The e2e spec was not run (needs the test merchant).

## Redesign pass (2026-12-21, after studying the live Shopify editor)

Shopify's editor (Horizon theme, read-only, nothing saved) was opened side by side with ours on test store `test2` at desktop width.

**Why ours looked messy.** The main cause was one CSS rule, not the layout. `globals.css` had an unlayered `button, input, select, textarea { font: inherit; }`, and unlayered CSS beats every Tailwind utility (Tailwind 4 cascade). So every "small" tree row, button and field in the editor drew at 16px. The rule now sits in `@layer base`. This is an app-wide fix: text sizes on buttons and inputs now work everywhere in the admin.

**What changed, to match Shopify's structure in Jellyshop's colours:**
- **Top bar:** back, two icon tabs (Sections, Theme settings), and the theme name with the page picker in the centre. On the right: the preview inspector, the Desktop/Tablet/Phone toggle as one segmented control, undo/redo, the shop state, the save state, a "…" menu and a blue Publish button. The template menu is now an icon (it repeated "Home page").
- **Three columns** with rounded cards on the stone page. The settings column is only open while something is selected; it slides open and closed.
- **Page tree:** the Header, Template, Footer and Overlays areas, each with a blue "⊕ Add section". The selected section is a solid blue row with its eye and "…" actions. Blocks are 13px rows with "⊕ Add block".
- **Settings panel:** an icon tile, the name and a close X (breadcrumbs only inside a block). Groups have plain headings. Advanced is a folded row with a chevron. Long help text shows its first sentence with "More". Fold-outs share one chevron and open with a short animation.
- **Theme settings:** its own header ("Colours, fonts and buttons for the whole store") and a short list of folded rows, like Shopify's. The 4-16 colour schemes, text styles and text roles each fold into one row with sub-headings, and ready-made styles and saved looks are folded rows too.
- **Preview:** the outline and name tag are Jellyshop blue. The floating toolbar is a pill that stays full size even when the desktop preview is scaled down.
- **Add section:** opening the library now replaces Theme settings instead of appearing underneath it.
- **Animations:** the panel slides in, tree children and fold-outs open, the selected row changes colour, and the settings column resizes. All of them are off under reduced motion. Styles are in `features/store-editor/theme-editor.css`.

Nothing was removed that saved store data depends on: every setting is still there, some behind folds.
