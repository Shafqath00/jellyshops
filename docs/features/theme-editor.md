# Theme editor

Entry: `jellyshops/src/app/admin/online-store/editor/page.tsx` (a ~50-line entry). Its logic lives in six hooks under `jellyshops/src/features/store-editor/hooks/` (composed by `use-editor-controller.ts`) and its layout in `components/workspace/`. Supporting code: `jellyshops/src/features/store-editor/`. Backend: `backend/src/storefront/workspace/`. Publish flow: [publishing](publishing.md).

## Frontend structure

| Path (under `jellyshops/src/features/store-editor`) | Role |
| --- | --- |
| `api/client.ts`, `api/types.ts` | Typed calls to `/api/stores/:storeId/storefront/*` (workspace, templates, global sections, menus, theme settings, assignments, validate, preview compile, publish). |
| `model/` | Editor document model: `commands.ts` (add/move/remove/update sections and blocks), `history.ts` (undo/redo), `selection.ts`, `types.ts` (`page-commands.test.ts` tests page-level cases of `commands.ts`; there is no `page-commands.ts`). |
| `state/reducer.ts` | Editor state transitions. |
| `state/autosave-controller.ts` | `createAutosaveController({ save, onStatus, delayMs = 700 })`: debounced saves per dirty resource; statuses `dirty`/`saving`/`saved`/`error`; `flush`, `retry`, `dispose`. |
| `components/` | `editor-toolbar`, `preview-canvas`, `storefront-preview-frame`, `section-library`, `page-hierarchy`, `template-hierarchy`, `template-resource-selector`, `global-section-panel`, `publish-controls`, `publish-diagnostics`, `editor-panel-navigation`, `dynamic-source-picker`. |
| `components/inspector/` | `control-renderer.tsx` (renders a setting control from the registry's control definition), `theme-inspector.tsx` (theme settings panel). |
| `components/controls/` | Currently only `image-control.tsx`. |
| `editor-store.ts`, `editor-navigation.ts`, `preview-context.ts`, `template-layout.ts`, `theme-pack-workspace.ts` | Store/model glue and preview context helpers. |

`components/editor-shell.tsx` has a test but no importer outside tests; the live editor is the page file. See the [dead-code report](../reports/dead-code-and-structure.md).

## How an edit travels

1. The inspector control (from `storefront-registry` controls) emits a setting change.
2. A command in `model/commands.ts` updates the in-memory document and history.
3. `autosave-controller` debounces and calls the API client; the request carries the resource's expected revision. A conflict surfaces as a stale-generation error (`workspace/concurrency.ts`, mapped in `http/errors.ts`).
4. The preview canvas renders the same document with `storefront-renderer` (`withStoreIdentity()` supplies store name and logo).
5. Publish controls validate, compile a preview and publish ([publishing](publishing.md)).

## Labels

Plain-language names for pages, sections and settings come from `jellyshops/packages/storefront-registry/src/labels.ts`; use them in UI instead of internal identifiers.

## Constraints

- The full-screen editor is portalled to `<body>`; the admin shell's fade-in creates a stacking context that would otherwise trap it under the admin header.
- Editor permissions: `storefront:view` to open, `storefront:edit` to change, `storefront:publish` to publish (`developer:*` for developer-only tools).

## Shop words (F2, 2026-12-22)

Every text the storefront draws by itself ("Add to cart", "Sort by", error messages, labels for screen readers) is a word in `packages/storefront-schema/src/storefront-words.ts`. A merchant can change any of them, per language:

- **Click it** in the preview: the settings panel shows "Text you clicked" with a box for that word, above the section's own settings.
- **Theme settings > Shop words**: all words by part of the shop, with a search.

Saved in the theme settings under `words` (`{ main: { key: text }, fr: { … } }`), so they follow draft, publish and undo. An empty box means the usual text. The order is: the shop's word for the language, the built-in translation, the shop's main-language word, English. Words stay when the design is switched or a saved look is applied.

**Writing storefront code:** never write a text a shopper reads into a component. Add a key to `STOREFRONT_WORDS` (full sentence, `{name}` for values; a singular and a plural key where needed) and use `useWords()`, or `<Word k="…"/>` outside a component, or `<WordAround>` when a value inside the sentence is bold. Helpers that build texts outside React take a `word` argument.

**The editability check** fails when a text can't be changed:

- `src/features/theme-preview/editability.test.tsx` draws every platform section and every design's pages with marked words, and reports any text that is not a word, the merchant's content or sample data. It also checks that a click on a word finds it.
- `src/features/theme-preview/fixed-text.test.ts` reads the source and stylesheets for text that only shows after a click (dialogs, errors).

Not covered yet: checkout, account and order pages, and the older built-in pages used by stores without a published design. Words added in F2 are in English until translated (fr/es/de/hi have the first 62).
