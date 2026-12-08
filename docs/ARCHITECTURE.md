# Architecture

How Tamanduá's code is put together, for someone who opens it for the first time, and short guides for later changes (PLAN 10, "Comments and maintainability"). Keep it in step with the code: a stale entry is a defect, and `tests/unit/architecture.test.ts` fails when a folder under `src/lib/` or a path in the module map does not match the code.

Read in this order: the overview below, then "Structure", then the module map for the part you are changing, then its guide under "How to…". `PLAN.md` says what the app must do and why; `docs/DECISIONS.md` records every choice the plan left open; each file's header comment says what that file owns and which modules it talks to.

## Overview

Tamanduá is a static web app: Svelte 5 for the interface, CodeMirror 6 for the editor, IndexedDB for the vault, plain REST calls to a Firebase Realtime Database for sync, and a service worker so it opens offline. There is no server code. Everything a user has lives in one IndexedDB database per channel; the database in the cloud holds only ciphertext.

Four rules hold the design together:

1. **One writer.** `Vault` (`vault/operations.ts`) is the only code that writes items, texts, files and snapshots, each change in one strict IndexedDB transaction. It updates memory only after the transaction commits, then tells its listeners.
2. **One state.** `Session` (`app/session.svelte.ts`) holds the running state as Svelte `$state` and has a method for every user action. Components read its fields and call its methods; they never write to the vault themselves.
3. **Sync follows the vault.** The sync engine reacts to the vault's changes and applies what arrives through the same `Vault`. Every local change records what sync needs (`vault/records.ts`), so no change can be forgotten.
4. **Pure rules.** Anything with rules is a pure function with its own tests: the save state machine, merges, folder rules, names, tables, the touching rule of live preview, search matching, the calendar's weeks.

```text
            ┌───────────── ui/ (Svelte components) ──────────────┐
            │ Shell · Sidebar · FileTree · TabBar · EditorPane … │
            └─────── read fields ↑            ↓ call methods ───┘
                     app/session.svelte.ts (Session: state + actions)
          ┌──────────────┬───────────┴───────┬──────────────────────┐
     workspace/      settings/          vault/ (Vault)         editor/ (CodeMirror)
   panes and tabs   settings item   items, texts, files     live preview, typing,
   (this device)    (synced)        snapshots, the Trash    tables, menus, find
          │              │                   │                      │
          └──────────────┴──── store/ (IndexedDB, strict) ──────────┘
                                             │ VaultChange
                                  sync/engine.ts (SyncEngine)
                                             │ sealed records (sync/crypto.ts, format.ts)
                                  sync/rest.ts, sync/stream.ts ──→ Firebase Realtime Database
```

### Typing, saving and sync

```text
key press in a note
  → CodeMirror transaction                       editor/setup.ts, editor/typing.ts
  → NoteSaver.edit()                             autosave/controller.ts (one per open note)
  → the state machine waits for a pause          autosave/machine.ts: SAVE_DEBOUNCE_MS, at most
                                                 SAVE_MAX_DELAY_MS (config.ts; PLAN 6.2)
  → Vault.saveText()                             one strict transaction: text, item marked dirty,
                                                 seq raised (vault/records.ts, changed())
  → VaultChange (origin "local") to listeners
      → Session.index replaced                   tree, tab titles, status bar "Saved" redraw
      → SyncEngine schedules an upload           after a quiet second, at most 10 s
  → SyncEngine.pump()                            seals the item: deflate, AES-GCM, format 1
                                                 (sync/format.ts, sync/crypto.ts)
  → one multi-path PATCH                         sync/rest.ts: the record and `head`
  → Vault.markUploaded()                         the item is clean; the chip says "Synced"
```

A save that fails keeps the text in memory, retries, and raises a banner with "Export now" (`autosave/controller.ts`, `ui/Banner.svelte`). Closing the page flushes every open saver first (`SaveRegistry.flushAll`).

### A change from another device

```text
other device's PATCH moves `head`
  → EventSource on `head` fires                  sync/stream.ts
  → SyncEngine catch-up: the records newer       sync/rest.ts (query by ts)
    than this device's cursor, in ts order
  → each record opened                           sync/format.ts, sync/crypto.ts
      clean local item  → Vault.applyRemote()     takes it as it is
      dirty local item  → mergeItem()             sync/merge.ts: three-way merge against the base;
                        → Vault.applyMerge()      a conflict copy when lines overlap
      tombstone         → tombstoneAction()       sync/merge.ts → Vault.applyTombstone()
  → note open in an editor: after its save finishes, one synchronous step reads the editor's
    text, merges, and writes the result back into the editor (Session.editorText/setEditorText),
    so the cursor and undo history stay
  → afterCatchUp(): folder rules F1–F4           sync/folders.ts
                    cycle repair, purge by the   sync/purge.ts
                    database's clock
  → SyncNotice → Session.onSyncNotice            conflict banner, snackbar
```

Whole-vault flows ("Connect to my vault", "Repair sync", "Move to a new key") use `SyncEngine.reconcile`: download everything, merge each record, mark what the database lacks for upload, run the rules, upload. They start in `app/boot.ts` (`connectVault`, `connectHere`, `moveVaultToNewKey`), which also holds start-up, "Use only on this device", passphrase checks and "Remove all data".

### Printing

```text
Ctrl+P, or "Export to PDF" in a tab's menu
  → Session.printNote()          saves pending edits, reads the note's text
  → import('print/print.ts')     loaded on first use, with print.css
  → print/renderHtml.ts          markdown-it with rules copied from the editor's parser,
                                 KaTeX from math/katex.ts, callouts through the editor's own
                                 header reader (editor/livePreview/callouts.ts)
  → a print-only container       in the default theme; the vault's images replace placeholders;
                                 fonts awaited; the note's name as the title
  → window.print()               the user picks "Save as PDF"
  → afterprint                   the container is removed
```

The editor and the PDF read Markdown alike because both are tested against one list of readings (`tests/fixtures/parity/`, `tests/unit/parity.test.ts`).

### Other flows

- **A user action:** component → `Session` method → `Vault` operation (one transaction) → listeners → `Session.index` replaced → components update.
- **A key press:** the focused component (CodeMirror's keymap, the tree, a dialog) handles it and cancels it; otherwise `Shell`'s window listener → `app/shortcuts.ts` → `Session.runShortcut`. Buttons, shortcuts and the right-click menu share one list of commands (`commands/registry.ts`).
- **Start-up:** `main.ts` → `App.svelte`: the one-window lock (`instance/lock.ts`) → `boot()` opens IndexedDB (refusing data from a newer version), reads the vault mode → the welcome screen, or `startSession`: vault metadata, settings, workspace, appearance, purge, then sync. Note texts are read only for open tabs.
- **Export and import:** `Session.exportZip` → `transfer/exportZip.ts` plans paths and reads bytes → `transfer/zip.ts` → the zip worker → `transfer/download.ts`. Import is the reverse, ending in `Vault.importItems`, one transaction.
- **Search across notes:** `ui/SearchView.svelte` → `search/client.ts` → the search worker (`search/search.worker.ts`) reads `items` and `texts` in one read-only transaction and streams matches back in slices.
- **Live preview:** two providers on one syntax tree (`editor/language.ts`): `livePreview/inline.ts` (a view plugin over visible lines, calling the pure `buildInline.ts`) and `livePreview/blocks.ts` (a state field for images, tables and formulas that change line heights). Both ask `reveal.ts` what the cursor touches.
- **Updates:** `updates.ts` registers the service worker and checks hourly; "Reload" saves, activates the new worker, and reloads.

## Structure

```text
index.html                   the only page; CSP and colours filled in at build time
vite.config.ts               build modes (channels), the PWA plugin, the licence file
src/main.ts, App.svelte      entry point; start-up phases, lock, update prompt
src/app.css                  global element styles
src/lib/
  app/                       the session, start-up and sync flows, shortcuts, About helpers
  autosave/                  the save state machine and its runner
  calendar/                  the Calendar tab, ISO weeks, today's date
  commands/                  the one list of commands; the editor menu's commands
  editor/                    CodeMirror set-up, typing, find, format, tables, colour, tasks
    livePreview/             drawing Markdown in place: providers, reveal rule, theme
      parser/                syntax extensions for @lezer/markdown
      widgets/               the drawn elements: checkbox, bullet, image, table, math…
  instance/                  one window at a time
  math/                      KaTeX and mhchem, loaded on demand
  print/                     the PDF page: renderer, flow, style sheet
  probe/                     spike probe page (next channel only)
  search/                    the all-notes search: matching, scanning, worker
  settings/                  settings schema and store, themes, fonts, applying them
  store/                     IndexedDB: schema, opening, migrations, log, state, persistence
  sync/                      encryption, records, REST, stream, engine, merges, folder rules
  transfer/                  export and import, zip worker, download
  ui/                        Svelte components
  vault/                     ids, names, the tree index, every operation, links, pasted images
    guides/                  the two guide notes and their ids
      attachments/           the manual's pictures of the window (scripts/guide-images.ts)
  workspace/                 panes, tabs and the quick switcher's matching
  channel.ts, config.ts, strings.ts, build.ts, csp.ts, device.ts, updates.ts
public/                      icons and fonts, copied as they are
scripts/                     build checks, generators, screenshots (run by Node, no build step)
tools/recover.mjs            the stand-alone recovery tool
tests/                       unit, rules, sync, sim, ui, perf; fixtures; support helpers
docs/                        PROGRESS, DECISIONS, this file, MANUAL_TESTS, references
.github/workflows/           CI, deploy next, release; deploy/ holds the stable workflow's master copy
```

## Module map

| Path | Job |
| --- | --- |
| `index.html` | The page; CSP, title and splash colours filled in at build time |
| `vite.config.ts` | Modes (channels), defines, HTML placeholders, PWA plugin (the manifest's Markdown `file_handlers`, A1 10), probe stubs, lang-html redirects, the third-party licence file from what ships |
| `src/main.ts` | Default appearance, the install prompt's listener, mounts `App.svelte`, removes the splash |
| `src/App.svelte` | Lock, start-up phases, update prompt, probe entries (`?probe`, the file-opening card) |
| `src/app.css` | Global element styles, buttons, the focus ring of PLAN 4.9 |
| `src/lib/channel.ts` | Channel table and the running `channel`; the only home of database URLs |
| `src/lib/config.ts` | Every tunable value, with unit and range |
| `src/lib/build.ts` | Version, commit and build date injected by Vite |
| `src/lib/csp.ts` | The content security policy text (PLAN 5.9) |
| `src/lib/strings.ts` | Every text shown to the user |
| `src/lib/device.ts` | Default device name ("Linux · Brave") |
| `src/lib/updates.ts` | Service worker registration, hourly update check; Reload saves, activates, and reloads with a fallback |
| `src/lib/app/boot.ts` | Start-up order; the welcome screen's choices; every Settings → Sync flow (connect, resume, passphrase, disconnect, move to a new key); remove all data; the guide notes in a new vault |
| `src/lib/app/session.svelte.ts` | Running state and actions; the open editors by note; runs shortcuts; the all-notes search's query; opening a note at a match; reports refusals and failures |
| `src/lib/app/openFiles.ts` | `.md` files opened with the app (A1 10): files outside the vault, their text and format, write access, naming a copy in the vault |
| `src/lib/app/notices.svelte.ts` | The snackbar's state |
| `src/lib/app/keys.ts` | Key combinations: parsing and matching (PLAN 4.12, spike B) |
| `src/lib/app/shortcuts.ts` | The app-wide shortcuts and their actions (PLAN 4.12); the list of shortcuts bound inside components |
| `src/lib/app/install.svelte.ts` | "Install as an app": the kept `beforeinstallprompt`, installed or not |
| `src/lib/app/diagnostics.ts` | "Copy diagnostics": the facts and their text, with keys masked |
| `src/lib/app/resetFiles.ts` | "Reset app files": unregister the worker, delete this channel's caches, reload |
| `src/lib/commands/registry.ts` | One table of the actions the tab bar, the sidebar bar, the shortcuts and the menu share (PLAN 4.18): label, tooltip, shortcut, `isEnabled`, `run` |
| `src/lib/commands/editor.ts` | The right-click menu's commands in notes (PLAN 4.18, 4.19): Format, Highlight, Paragraph, Insert and table items, each a pure transform and one undo step |
| `src/lib/store/schema.ts` | Record types of every IndexedDB store (PLAN 5.3) |
| `src/lib/store/db.ts` | Opening, migrations, newer-data guard, `writeTx` with strict durability |
| `src/lib/store/log.ts` | Diagnostic log, 500 entries, no note text |
| `src/lib/store/state.ts` | Typed reads and writes of the `state` store |
| `src/lib/store/persist.ts` | The persistent-storage request at every start (PLAN 4.16) |
| `src/lib/vault/ids.ts` | Item ids (PLAN 5.5) |
| `src/lib/vault/names.ts` | Name rules, clashes, free names (PLAN 4.3) |
| `src/lib/vault/records.ts` | New records and `changed()`: the sync bookkeeping of every local change |
| `src/lib/vault/tree.ts` | `VaultIndex`: parents, paths, Trash, tree rows, Trash entries |
| `src/lib/vault/operations.ts` | `Vault`: every operation on items and texts, the guide notes included |
| `src/lib/vault/links.ts` | Image links: find, look up (PLAN 4.3), rewrite on a move, follow import renames |
| `src/lib/vault/pasted.ts` | Names and folder of pasted images, the accepted types and the 7 MB limit (pure) |
| `src/lib/vault/guides/index.ts` | The two guide notes and the manual's pictures: fixed ids, names, texts (the `.md` files beside it), the PNG files of `attachments/` |
| `src/lib/transfer/exportZip.ts` | Export plan and bytes (PLAN 4.15) |
| `src/lib/transfer/importFiles.ts` | Import plan, name fixes, summary (PLAN 4.15) |
| `src/lib/transfer/reminder.ts` | When the export reminder shows |
| `src/lib/transfer/zip.ts` | Page side of the zip worker |
| `src/lib/transfer/zip.worker.ts` | The worker: fflate's synchronous zip and unzip |
| `src/lib/transfer/zipCore.ts` | Zip and unzip functions, shared by the worker and the tests |
| `src/lib/transfer/download.ts` | Saving a Blob through the browser's download; date stamps |
| `src/lib/settings/schema.ts` | Settings, defaults, ranges, safe parsing |
| `src/lib/settings/store.ts` | Settings item load and save; a change applies to the page first, then saves; remote changes apply at once |
| `src/lib/settings/themes.ts` | Theme variables of Solarized Light (cream, the default) and Tamanduá Light (bright); the text and highlight palettes; the only file with colour values |
| `src/lib/settings/fonts.ts` | Font registry (Inter, Atkinson Hyperlegible Next, Literata, Merriweather, the system font; JetBrains Mono for code); the only file with font names |
| `src/lib/settings/apply.ts` | Writes theme, fonts and sizes as CSS variables, and the window's title bar colour |
| `src/lib/workspace/model.ts` | One or two panes, their tabs, the divider, expanded folders; pure functions |
| `src/lib/workspace/fuzzy.ts` | The quick switcher's fuzzy matching and ranking (pure) |
| `src/lib/workspace/store.ts` | Workspace load and coalesced save |
| `src/lib/calendar/weeks.ts` | ISO weeks, the week rows of a month, a year's facts (PLAN 4.8); day numbers in UTC (pure) |
| `src/lib/calendar/clock.ts` | Today's local date and the time to the next local midnight; the calendar's only local time |
| `src/lib/calendar/today.svelte.ts` | Today's date as state: moves at local midnight, read again on focus and when visible |
| `src/lib/calendar/Calendar.svelte` | The Calendar tab: the year's twelve months with week numbers, loaded on demand |
| `src/lib/autosave/machine.ts` | The save state machine of PLAN 6.2 (pure) |
| `src/lib/autosave/controller.ts` | Runs it: timers, writes, retries; page hide and close |
| `src/lib/editor/setup.ts` | The note editor: base extensions, keymap, theme; the live preview / source compartment; plain text for a large note |
| `src/lib/editor/language.ts` | The Markdown language (CommonMark, GFM, our extensions) without lang-html; the inline-only cell language |
| `src/lib/editor/typing.ts` | Typing behaviour of PLAN 4.2: Enter, Tab, Ctrl+B/I/K, auto-pairing, wrapping on a marker |
| `src/lib/editor/livePreview/` | `reveal.ts` (the touching rule), `buildInline.ts` (pure), `inline.ts` (view plugin), `theme.ts` |
| `src/lib/editor/livePreview/parser/` | Syntax extensions: highlight, coloured highlight (`markSpan.ts`), colour span, math, footnotes, front matter; `flanking.ts` shared by the inline ones |
| `src/lib/editor/livePreview/widgets/` | Drawn elements, each with `eq()`: bullet, checkbox, image, table, math, code label, callout title, the side-scroll frame |
| `src/lib/editor/livePreview/blocks.ts` | The block layer: images, tables and block math as a state field, incremental after an edit; tables always drawn |
| `src/lib/editor/livePreview/tableEditing.ts` | Tables edited where drawn (M10e gate): the cell editor, Tab/Enter/arrows, the add strips, the cursor rule |
| `src/lib/editor/livePreview/freeze.ts` | The drag freeze in the editor state, shared by both providers |
| `src/lib/editor/livePreview/images.ts` | The `imageHost` facet (look up, read, wait for an image) and the remembered heights |
| `src/lib/editor/livePreview/callouts.ts` | Callouts (PLAN 4.17): the header read from a string (shared with print), the families, `detectCallout` over the tree (pure) |
| `src/lib/editor/livePreview/calloutBoxes.ts` | The callout boxes as block wrappers in a state field, updated around each edit only |
| `src/lib/editor/codeLanguages.ts` | Code-block languages from `@codemirror/language-data`, the code colours, the label text |
| `src/lib/editor/nestedMarkdown.ts` | Markdown inside a code block; with `vite.config.ts` keeps lang-html off the first screen |
| `src/lib/editor/vaultImages.ts` | The vault as an `imageHost`; redraws a note's images when the vault's files change |
| `src/lib/editor/pasteImages.ts` | Paste and drop of image files: the waiting place, the link, one undoable edit |
| `src/lib/editor/words.ts` | Word count |
| `src/lib/editor/outline.ts` | The headings of a note for the table of contents, from the syntax tree, without Markdown |
| `src/lib/editor/find.ts` | Find and replace in the note: CodeMirror's search with Tamanduá's bar, Ctrl+F, Ctrl+H, the match count |
| `src/lib/editor/FindBar.svelte` | The find bar: field, count, options, previous and next, the replace row |
| `src/lib/editor/linkOpening.ts` | Ctrl+click on links: the link under a position, which addresses may open, reference definitions |
| `src/lib/editor/color.ts` | The text-colour tool of PLAN 4.14: wrap, recolour or unwrap a selection, line by line (pure) |
| `src/lib/editor/selection.ts` | The selection drawn over each line's text only (DECISIONS "Addendum 1, M10c") |
| `src/lib/editor/tasks.ts` | Checked tasks from the syntax tree: the count, and "Delete checked items" as one change (PLAN 4.20, pure) |
| `src/lib/editor/noteTitle.ts` | The note's title above its text: a block widget with a field that renames the note (PLAN 4.21) |
| `src/lib/editor/insertCallout.ts` | The change that inserts a callout (pure) |
| `src/lib/editor/format.ts` | The menu's Format, Paragraph and Insert transforms (PLAN 4.18, pure) |
| `src/lib/editor/tables.ts` | Pipe tables: parse, rewrite, the table and cell at a position, and the operations of PLAN 4.19, one change each (pure) |
| `src/lib/editor/contextMenu.ts` | Where the right-click menu opens and what it acts on; Shift+right-click left to the browser (PLAN 4.18) |
| `src/lib/search/match.ts` | The match options of PLAN 4.7: literal, match case, whole word, regular expression (pure) |
| `src/lib/search/scan.ts` | What the all-notes search finds: live notes in path order, line snippets, the 1,000-match cap (pure) |
| `src/lib/search/search.worker.ts` | The search worker: one read-only read per search, streaming in slices, cancel |
| `src/lib/search/client.ts` | Page side of the search worker: start, stream, replace, cancel |
| `src/lib/math/katex.ts` | KaTeX loaded on demand, its options and limits, one formula to HTML or an error (PLAN 4.10); shared by live preview and print |
| `src/lib/math/katexChemistry.ts` | KaTeX with mhchem's `\ce` and `\pu`: what `katex.ts` loads, one lazy chunk |
| `src/lib/print/renderHtml.ts` | The print renderer: markdown-it with rules copied from the editor's parser extensions (PLAN 4.11) |
| `src/lib/print/print.ts` | The print flow: the print-only container, vault images, fonts, the title, `afterprint` |
| `src/lib/print/print.css` | The printed page: A4, margins, colours, code, tables, callouts |
| `src/lib/instance/lock.ts` | One window at a time (PLAN 5.10); hands opened files to the holder |
| `src/lib/sync/rest.ts` | Every database request (PLAN 5.8), response classes, timeouts, four at a time; the `moved` marker |
| `src/lib/sync/stream.ts` | The `EventSource` on `head` |
| `src/lib/sync/crypto.ts` | Key derivation, seal and open, deflate (PLAN 5.6) |
| `src/lib/sync/format.ts` | Local items ↔ database records, validation, limits |
| `src/lib/sync/keys.ts` | New sync keys, "Start a new synced vault", "Connect to my vault" (the check value) |
| `src/lib/sync/moveKey.ts` | "Move to a new key" (PLAN 6.3): the new vault, upload everything, then the old key's `moved` marker |
| `src/lib/sync/engine.ts` | `SyncEngine`: upload schedule, push, pull, merges, tombstones, the rules after a catch-up, the `moved` check, reconcile, the chip |
| `src/lib/sync/merge.ts` | The merge table of PLAN 6.3 as pure functions; conflict copy names |
| `src/lib/sync/folders.ts` | F1 to F4 (F3 with `deletionSeen`), the cycle repair, the upload order around deleted folders |
| `src/lib/sync/purge.ts` | Which Trash entries are past their time by the database's clock (I9) |
| `src/lib/probe/` | Spike B and D probe page (next channel only); the PLAN 4.12 table with its fallbacks |
| `src/lib/ui/` | Components: Shell, Sidebar, SidebarBar, FileTree, OutsideFiles, OutlineView, SearchView, TrashView, SplitView, EditorPane, TabBar, NoteEditor, ImageViewer, HistoryPanel, ColorPalette, QuickSwitcher, StatusBar, SyncChip, Banner, Welcome, SyncForm, KeyReveal, Screen, Snackbar, ConfirmDialog, ImportSummary, ContextMenu, EditorMenu, Icon, SettingsDialog (Appearance, Editor, Files, Data, Sync) with AboutSection; `format.ts` (sizes in Settings) |
| `src/lib/ui/editorMenu.ts` | The right-click menu's entries in the approved order, from the command registry |
| `src/lib/ui/icons.ts`, `menu.ts`, `drag.ts` | Icon shapes, the menu entry type, drag helpers: plain TypeScript that `.ts` files can import |
| `scripts/` | Checks (`check-origins`, `check-size`, `check-headers`, `licenses --check`), generators (icons, fixtures, crypto vectors, release notes, licences), milestone screenshots |
| `database.rules.json` | Appendix B, byte for byte |
| `tools/recover.mjs` | Rebuilds `.md` folders from the database or a JSON export, with Node only |
| `tests/unit/` | Vitest: pure logic, and the vault on fake-indexeddb |
| `tests/rules/` | Vitest against the emulator: the database rules |
| `tests/sync/` | Vitest: two or three devices' engines against the emulator |
| `tests/sim/` | The three-device simulation on a simulated database (PLAN 8), its regressions, a seed replayer |
| `tests/perf/` | Budget measurements in Playwright (`npm run test:perf`, not in CI) |
| `tests/ui/` | Playwright against `vite preview` of the next and emulator builds |
| `tests/support/` | Emulator helpers, UI helpers, the large note for performance tests |

## How builds differ by channel

`vite build --mode <mode>`: `next` and `stable` are published; `emulator` and `development` point the next channel at `http://127.0.0.1:9000` and add it to the CSP. `vite.config.ts` defines `__TAMANDUA_CHANNEL__`, `__TAMANDUA_EMULATOR__` and `__TAMANDUA_BUILD__`; `channel.ts` and `build.ts` read them. Anything that differs between channels must come from `channel`. Every storage, cache, lock and channel name starts with the channel prefix (`storageName()`), so the two channels can never share data even on one origin.

## How to…

### …add a font for notes (PLAN 4.9)

1. `npm install --save-exact @fontsource-variable/<name>@<version>`; check its licence is OFL.
2. In `src/lib/settings/fonts.ts`, import its four Latin files (`latin` and `latin-ext`, `normal` and `italic`, `wght`) with `?url`, as Inter's are.
3. Add its id to `FontId`, an entry to `FONTS` (label, family name, stack with fallbacks, weight range, files, source, licence, one-line note), and its id to `NOTE_FONT_IDS` in display order.
4. `npm run build:next && npm run licenses`: the licence file lists the new package because the build ships it. `npm run check:size` prints the fonts' total; state it in the change (budget 3 MB, checked). Add the id to the list in `tests/unit/fonts.test.ts`; that test also fails if the font's name appears anywhere outside `fonts.ts`.

### …add a theme (PLAN 4.9)

1. Add its id to `ThemeId` and a `Theme` object in `src/lib/settings/themes.ts` with a value and a comment for every `ThemeVariable`, and add it to `THEMES`. The `-note` backgrounds are translucent (`#RRGGBBAA`) with an opaque twin they must match.
2. Give it a name in `settingsText.themes` (`strings.ts`); Settings → Appearance lists every entry of `THEMES` with a sample.
3. Add it to the pairs of `tests/unit/themes.test.ts` (contrast of every text colour, the translucent twins) and to the theme loop of the kitchen-sink and guide screenshot tests (`tests/ui/live-preview.spec.ts`, `tests/ui/guides.spec.ts`); make the new baselines and log them in `tests/BASELINES.md`.
4. The print page always uses `DEFAULT_THEME`; changing the default also changes the splash and manifest colours, which `vite.config.ts` copies from it.

### …add a setting

1. Add the field with a comment to `Settings` in `src/lib/settings/schema.ts`, its default to `DEFAULT_SETTINGS`, a range to `RANGES` if numeric, and a line to `parseSettings`.
2. Read it as `session.settings.<name>`; components update by themselves.
3. Add a case to `tests/unit/settings-workspace.test.ts` for an invalid stored value.
4. Give it a control in its section of `src/lib/ui/SettingsDialog.svelte`, with its words in `settingsText`, that calls `session.changeSettings({ <name>: value })`: the change applies at once, saves, syncs, and a failed save is reported.

### …add a setting in Settings → Editor

Follow the previous guide, then make the editor follow it. Two ways exist; choose the lighter one:

- **Look only** (as "Strike through checked items"): write a CSS variable in `settings/apply.ts` and use it in `editor/livePreview/theme.ts`. Every open editor changes at once with no reconfiguration.
- **Behaviour** (as "Show note title"): read `session.settings.<name>` in `ui/NoteEditor.svelte` and pass it to the editor through a facet or compartment it reconfigures in an `$effect`; for new notes or tabs, read it in the `Session` method that creates them (`newNote`, `open`).

Add a UI test that flips the setting with an open note and checks the note changes without a reload.

### …add a field to the item metadata

Add it to `ItemMeta` in `src/lib/store/schema.ts`, set it in `vault/records.ts` (`newRecord`, `metaOf`) and, if a local change may set it, in `ItemPatch`. If existing records need a value, add a migration to `store/db.ts` that fills it in without deleting anything, with a test on a fixture of the previous version. `sync/format.ts` seals every field of `ItemMeta` into `meta`; read it back in `decodeItem` (and add it to `KNOWN_META`), and teach `tools/recover.mjs` if export uses it.

### …add a database rule

1. Edit `database.rules.json`. Tightening is free; ask Felipe before loosening anything (PLAN 5.7).
2. Add tests to `tests/rules/` for the allowed and the refused case. Run `npm run test:rules`.
3. Say in the milestone report that the rules changed: Felipe publishes them by hand, test database first (PLAN 1.5). Never publish them yourself.

### …add a tunable value

Add it to `src/lib/config.ts` with a comment that gives its unit, sensible range and what changes when it moves. Import it from there; no other file may hold the number.

### …add a text shown to the user

Add it to the right group in `src/lib/strings.ts` and import it.

### …add a theme variable

Add the name to `ThemeVariable` in `src/lib/settings/themes.ts`, a value with a comment in every theme, and, if it is a text colour, add it to the pairs of `tests/unit/themes.test.ts` (PLAN 4.9). A background drawn inside a note's text is translucent, `#RRGGBBAA`, with a name ending in `-note` and an opaque twin it must match over the page, so the selection shows through it (PLAN 4.9); the same test checks the match. Components use only the variables: that test fails on a colour value anywhere else in `src/`. A shadow or an overlay mixes one, as in `color-mix(in srgb, var(--dark) 25%, transparent)`.

### …add a user action

Add a method to `Session` that calls the `Vault` (or the workspace functions) and reports a refusal or failure through `notify`. Components call the method; they never write to the vault themselves.

### …add a command with its menu item (PLAN 4.18)

1. Write the change as a pure function where it belongs (`editor/format.ts`, `editor/tables.ts`, `editor/color.ts`…), returning a CodeMirror change or `null`, with a unit test.
2. Add a `Command` to `EDITOR_COMMANDS` in `commands/editor.ts` (or, for an action that is not an edit, to `ALL` in `commands/registry.ts`): an id added to its id type, a label from `menuText`, `isEnabled` and `run`. `run` dispatches one transaction, so it is one undo step.
3. Put it in the menu: an entry in `editorMenuEntries` (`ui/editorMenu.ts`) at its place in the approved order, with an icon in `ICONS` if its group shows icons. An entry that does not apply is disabled, not hidden.
4. A button or shortcut that does the same calls `runCommand(id, …)`, never a copy. Test it in `tests/unit/commands.test.ts` and, through the menu, in `tests/ui/editor-menu.spec.ts`.

### …add a table operation (PLAN 4.19)

1. Add its name to `TableOperation` in `editor/tables.ts`, its rule to `canApply` and its case to `applyTableOperation`, which returns the new table and the cell the cursor goes to. Tests in `tests/unit/tables.test.ts`, including a table in a quote and one without a header.
2. Give it a label in `TABLE_OPERATIONS` (`commands/editor.ts`); `tableCommand` makes its command, `table-<name>`, so nothing else is needed there.
3. Place it under Row ▸, Column ▸ or the table items in `ui/editorMenu.ts`.
4. A UI test opens the menu on a drawn cell and checks the Markdown (`tests/ui/tables.spec.ts`).

### …add a callout type (PLAN 4.17)

Any `[!type]` is a callout already: an unknown type is drawn in the note family. To give a type the warning or quote colours, add it to `WARNING_TYPES` or `QUOTE_TYPES` in `editor/livePreview/callouts.ts`; the editor and the print page both read the family from there. A new family needs a value in `CalloutFamily`, `callout-<family>-bar`, `-title` and `-bg` variables in every theme (see "add a theme variable"), its classes in `livePreview/theme.ts` and `print/print.css`, and cases in `tests/fixtures/live-preview/callout-*` and `tests/fixtures/parity/callouts-*`. Update the list of types in "Writing in Markdown" (see the next guide).

### …change a guide note

1. Edit `src/lib/vault/guides/tamandua-manual.md` or `writing-in-markdown.md`. Write as the app shows it: no level-1 heading at the top (the note title shows the name), one line per paragraph.
2. The manual's "Every shortcut" table must list exactly the app's shortcuts (`tests/unit/guides.test.ts`), so a new shortcut means a new row there and in the README.
3. After a change to "Writing in Markdown", run `UPDATE_PARITY=1 npx vitest run --project unit parity`, read the changed lines of `tests/fixtures/parity/guide-writing-in-markdown.reading`, and update its screenshots (`npx playwright test --project=chromium guides --update-snapshots` after looking at them). Log both in `tests/BASELINES.md`.
4. Only vaults made from now on, and "Add the guide notes" after a guide was deleted forever, get the new text: an existing guide is the user's note and is never rewritten. Never change the fixed ids in `guides/index.ts`.
5. When the window changes, make the manual's pictures again: `npm run build:emulator`, then `scripts/guide-images.ts` inside the emulator as its header says, look at the four PNG files in `guides/attachments/`, and build. A new picture needs its own fixed id in `loadGuides`, a link in the manual, and the counts in `tests/unit/guides.test.ts`. As with the texts, only new vaults and "Add the guide notes" get new pictures.

### …add a file type that import accepts

Add its extension and MIME type to `IMAGE_TYPES` in `src/lib/transfer/importFiles.ts` (the limit of `MAX_FILE_BYTES` applies), a sample to `scripts/fixtures.ts`, regenerate the fixtures, and update the expectations in `tests/unit/transfer.test.ts`. If it is an image, add it to `EXTENSIONS` and `TYPES` in `src/lib/vault/pasted.ts` too, so it can be pasted. The editor draws whatever file a link points to, through the browser's `<img>`. A type the operating system should open with the app also needs an entry in the manifest's `file_handlers` (`vite.config.ts`) and a decision from Felipe: today only `.md` files open outside the vault.

### …add a remote origin the app may use

Do not, without asking: PLAN 5.9 allows only the app's own origin and its channel's database. The CSP lives in `src/lib/csp.ts`; `scripts/check-origins.ts` fails the build on anything else. A link that only the user's Ctrl+click opens, never fetched, is listed there with its reason.

### …add a UI test

Put it in `tests/ui/`, using the helpers in `tests/support/app.ts`. It runs against `vite preview` of the next build (port 4173) or of the emulator build (port 4174). Tag it `@brave` in its title if the Brave smoke run should include it. Assert on the tree with `expect.poll(() => treeText(page))`, because actions are asynchronous. A new vault starts with the two guide notes at the root; count on them, or delete them first.

### …add a new encryption format

Never change format 1 in place (PLAN 5.6). Add `enc: 2` handling beside format 1 in `sync/format.ts` (write the new one, read both), new AAD strings in `sync/crypto.ts`, new vectors in a new file (keep `crypto-vectors.json`), a new fixture next to `tests/fixtures/format1/`, and the same reading in `tools/recover.mjs`. Ask Felipe first: it is a data-format decision (PLAN 10).

### …change a merge or folder rule

The rules are pure functions in `sync/merge.ts` and `sync/folders.ts`; the engine only applies their result. Change PLAN 6.3 first (it is a data-safety decision: ask Felipe), then the function and its unit test in `tests/unit/merge.test.ts` or `folders.test.ts`, then add the case to `tests/sync/merges.test.ts`. Run `SIM_SEEDS=50000 npm run test:sim` (about 20 minutes) before merging: PLAN 8 asks for it after every change under `src/lib/sync/`. A failing seed is printed with its steps; `tests/sim/replay.test.ts` replays it and can follow a token or an item step by step. Turn each failure found into a named test in `tests/sim/regressions.test.ts`.

### …add a Markdown element to live preview (PLAN 4.2, 6.1)

1. **Syntax.** If `@lezer/markdown` does not parse it, add an extension in `src/lib/editor/livePreview/parser/` (an inline parser, a block parser, or a leaf parser that takes over a paragraph; `highlight.ts`, `math.ts` and `footnote.ts` show one of each), list it in `parser/index.ts`, and test the node names and ranges in `tests/unit/parser.test.ts`.
2. **Decide its scope** (PLAN 4.2 rule 2): inline (reveals only itself), line (`#`, `>`) or block. Ask `c.touched(from, to, scope)`, which calls `reveal.ts`; never write another touching rule.
3. **Decorate it** in `buildInline.ts`: a case in `visit()` that calls `c.mark` (a class on a range), `c.hide` (a replace decoration without a widget, never atomic), `c.line` (a class on a line) or `c.widget`. Decorations that change vertical layout or span lines belong in `blocks.ts` instead (see the next guide). A widget is a class in `widgets/` with `eq()`, so it is not redrawn on every keystroke; only widgets that act on clicks ignore events (the checkbox).
4. **Style it** in `livePreview/theme.ts`, with CSS variables only. Rule 3: anything shown when touched must keep the line's height (sizes come from line classes, not from the revealed text).
5. **Golden fixtures:** add `tests/fixtures/live-preview/<row>-outside.md` and `-inside.md` (`‸` is a cursor, `«…»` a selection), run `UPDATE_GOLDEN=1 npx vitest run --project unit live-preview`, read every line of the new `.golden` files, and commit them.
6. **The browser:** add a line to `ROWS` in `tests/ui/live-preview.spec.ts` (the height test), and the element to the kitchen-sink note; update the screenshot baselines with `npx playwright test live-preview --update-snapshots` after looking at the new images.
7. **The PDF** (PLAN 4.11): if markdown-it does not read it as the editor does, add a rule to `src/lib/print/renderHtml.ts` that copies the parser extension's algorithm, and its renderer output; style it in `print/print.css`. Add a case to `tests/fixtures/parity/` (its `README.md` says how) and teach both readers in `tests/unit/parity.test.ts` the new style, so the editor and the PDF are held to one reading.
8. **The guide:** show it in "Writing in Markdown" (see "change a guide note").

### …add a block element to live preview (PLAN 6.1)

1. Do the syntax, scope and golden steps of the previous guide; the goldens print block widgets after a `-- blocks --` line.
2. In `buildBlocks` (`livePreview/blocks.ts`), recognise the node in the tree walk. Push its range to `touchables`, and only while `isTouched(…, 'block')` is false push a `block: true` replace over whole lines (or a block widget at a line's end, `side: 1`). Leave the touched source to `buildInline.ts` (a line class, as `tableSource` does).
3. Write the widget in `widgets/` with `eq()` comparing everything it draws, a `detail` for the goldens, and an `estimatedHeight`. Build its DOM from text nodes, never `innerHTML`. Remember rendered heights if they vary, as `ImageWidget` does, so scrolling does not jump.
4. Add the element to `tests/support/largeNote.ts` and run `npm run test:perf`: the typing budget must still hold. The randomised test in `tests/unit/blocks.test.ts` checks that the incremental rebuild still equals a whole one; add the element to its starting text.

### …add a keyboard shortcut (PLAN 4.12)

Check the combination against PLAN 4.12: in its table, or at least not in its list of keys never to bind, and never Ctrl+Alt. A shortcut that acts only inside one component (the editor, the tree, a dialog) is bound there and cancels the key press (`preventDefault`), and the app's listener then leaves it alone; add it to `COMPONENT_SHORTCUTS` in `app/shortcuts.ts` with where it is bound. An app-wide one gets a `ShortcutAction` and a row in `APP_SHORTCUTS` (`app/shortcuts.ts`, the label parsed by `app/keys.ts`), and a `case` in `Session.runShortcut`; set `inDialogs` only if it is safe behind a dialog. If CodeMirror binds the same key, filter it out of the editor's keymap (`editor/setup.ts`, as with Ctrl+Shift+\). Add a test to `tests/ui/shortcuts.spec.ts` (or the feature's own spec, as Alt+C in `calendar.spec.ts`) and, for an app-wide one, a line to the unit test of `shortcutFor`. Then add it to the manual's shortcut table and the README's: `tests/unit/guides.test.ts` fails until both list it.

### …open something other than a note in a tab

Give it a fixed item id that is not 20 characters (`vault/ids.ts`), as `CALENDAR_ID`. In `workspace/model.ts`, exempt it from `closeMissing` and keep it out of the tree's selection (`rowOf`, `activeItem`); in `EditorPane`, `TabBar`, `StatusBar` and the window title (`Shell`), give it its view, name and status. Session actions that act on the focused note (`toggleTabMode`, find, history) must do nothing for it.

### …add or recolour a code language

Languages come from `@codemirror/language-data`; a new one arrives with an update of that package. Colours come from the tags in `codeHighlight` (`editor/codeLanguages.ts`) and the `code-*` theme variables; follow "add a theme variable" for a new colour. The PDF colours code with highlight.js (its common languages, `print/renderHtml.ts`); its classes map to the same variables in `print/print.css`, so a new colour goes in both places.

### …add a new kind of file to the repository

Every file has a header comment saying what it is for. ESLint checks `.ts`, `.js` and `.svelte` (`tamandua/file-header`); `scripts/check-headers.ts` checks style sheets, workflows, the page, icons and dotfiles, and fails on a kind it has no rule for: add the rule there, with a case in `tests/unit/headers.test.ts`.
