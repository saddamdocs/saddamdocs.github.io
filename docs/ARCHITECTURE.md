# Architecture

A map of the modules and short guides for later changes (PLAN 10, "Comments and maintainability").
Keep it in step with the code: a stale entry is a defect. PLAN 5 describes the target design; this
file describes what exists now (M3a).

## How the pieces fit

```text
main.ts ─ applies the default appearance, mounts App.svelte
App.svelte ─ one-window lock → boot() → Welcome | Shell | lock / newer-data / storage screens
  app/boot.ts ─ opens IndexedDB, loads Vault + SettingsStore + workspace → Session
  app/session.svelte.ts ─ the running state ($state) and every user action
    vault/operations.ts (Vault) ─ the only writer of items, texts, files, snapshots
    settings/store.ts ─ the settings item, through the Vault
    workspace/ ─ panes and tabs of this device, saved on their own
    autosave/ ─ one NoteSaver per open note (the 6.2 state machine)
  ui/ ─ components read Session fields and call Session methods; nothing else writes
```

Export goes: `Session.exportZip` → `transfer/exportZip.ts` plans the paths and reads the bytes →
`transfer/zip.ts` → the zip worker → `transfer/download.ts`. Import goes the other way:
picker → `transfer/zip.ts` (for a `.zip`) → `transfer/importFiles.ts` plans every item and the
summary → `Vault.importItems` writes them in one transaction.

Printing goes: Ctrl+P or the tab menu → `Session.printNote` saves pending edits and reads the
note's text → imports `print/print.ts` on first use → `print/renderHtml.ts` (markdown-it, with
KaTeX from `math/katex.ts`) builds the page in a print-only container in Tamanduá Light → the vault's
images replace the placeholders → `window.print()` → `afterprint` removes it all.

Sync goes: a local change marks items dirty (`vault/records.ts`) → the vault tells the engine
(`VaultChange`, origin `local`) → after a quiet second (at most 10 s) `SyncEngine.pump` seals the
item (`sync/format.ts`, `sync/crypto.ts`) and sends one multi-path `PATCH` (`sync/rest.ts`) → the
other device's stream (`sync/stream.ts`) sees `head` change → its engine catches up, opens the
record and applies it: a clean item takes it (`Vault.applyRemote`); a dirty one is merged
(`sync/merge.ts`, then `Vault.applyMerge`, with a conflict copy when lines overlap); a tombstone is
applied by `tombstoneAction` (`Vault.applyTombstone`). An open note is merged in one synchronous step
with its editor (`Session.editorText` / `setEditorText`), after its save finishes. When a catch-up
ends, `afterCatchUp` runs the folder rules F1 to F4 (`sync/folders.ts`), the cycle repair and the
purge by the database's time (`sync/purge.ts`). What the user must know arrives as a `SyncNotice`
(`Session.onSyncNotice`: the conflict banner, the snackbar).

Whole-vault flows go through `SyncEngine.reconcile`: download everything, merge each record, mark
what the database lacks to upload, run the rules, upload. "Connect to my vault" on the welcome
screen (`boot.connectVault`) and in Settings → Sync (`boot.connectHere`, which first resets
revisions for a key other than the last one), and "Repair sync", all use it. The other Settings →
Sync flows (`checkPassphrase`, `forgetPassphrase`, `resumeSync`, `disconnectDevice`) and Settings →
Data's `removeAllData` are in `app/boot.ts`, beside starting and connecting.

A user action goes: component → `Session` method → `Vault` operation (one strict IndexedDB
transaction) → the vault's listeners → `Session.index` replaced → components update. Typing goes:
CodeMirror → `NoteSaver.edit()` → timer → `Vault.saveText()`.

The editor area (`ui/SplitView.svelte`) holds one or two `EditorPane`s, each with its tab bar and
the active tab's `NoteEditor`, `ImageViewer`, `HistoryPanel` or the Calendar. The Calendar tab's
item id is `CALENDAR_ID` (`workspace/model.ts`), never a note's; `EditorPane` loads
`calendar/Calendar.svelte` the first time it shows, and the session's `Today`
(`calendar/today.svelte.ts`) keeps the date the calendar and the status bar's week chip use.
Tabs, panes and the divider are pure workspace functions (`workspace/model.ts`) that `Session`
applies and saves. Each mounted `NoteEditor` registers its view and saver with `Session` by note
(`editorOpened`); unmounting keeps the tab's editor state, undo history included, until the tab
closes (`editorClosed`, `takeTabState`), and a new editor for the same note waits for the old one's
last save (`settled`). A key press goes: the focused component (CodeMirror's keymap, the tree, a
dialog) → if not cancelled there, `Shell`'s window listener → `app/shortcuts.ts` →
`Session.runShortcut`.

Search goes two ways (PLAN 4.7). Find and replace in the note is CodeMirror's search state
(`@codemirror/search`) with Tamanduá's bar: `editor/find.ts` binds Ctrl+F and Ctrl+H and mounts
`editor/FindBar.svelte` in the editor's top panel, which edits the query and shows the count. The
search across all notes is `ui/SearchView.svelte` in the sidebar: after a pause in typing it saves
pending edits (`SaveRegistry.flushAll`), then `search/client.ts` sends the query to the search
worker (`search/search.worker.ts`), which opens the database, reads `items` and `texts` in one
read-only transaction, closes it and scans with `search/scan.ts` (which notes, line snippets, the
cap) and `search/match.ts` (the three options). Results stream back in slices; a newer search
replaces the running one. While the view shows, a change to the vault (`Session.index` replaced)
runs the query again a second later. A click on a result calls `Session.openAt`, which selects the
match once the note's editor has registered.

Live preview draws with two providers on the same syntax tree (`editor/language.ts`; code blocks
parsed in their language, loaded on demand by `codeLanguages.ts`): `livePreview/inline.ts`, a view
plugin over the visible ranges that calls the pure `buildInline.ts`, and `livePreview/blocks.ts`, a
state field for what spans lines or changes their height (images, tables), which rebuilds only the
blocks an edit reached. Both ask `reveal.ts` what the cursor touches and read the drag freeze from
`freeze.ts`. Images reach the editor through the `imageHost` facet (`livePreview/images.ts`), which
`NoteEditor.svelte` fills from the vault (`editor/vaultImages.ts`). A pasted or dropped image goes:
`editor/pasteImages.ts` → `Session.storePastedImages` → `vault/pasted.ts` plans names and folder →
`Vault.importItems` (marked for sync) → the link is inserted where the paste happened. A note over
`LARGE_NOTE_CHARS` opens as plain text, without the parser (`editor/setup.ts`, `isLargeNote`).

## Module map

| Path                                               | Job                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`                                       | The page; CSP, title and splash colours filled in at build time                                                                                                                                                                                                                                         |
| `vite.config.ts`                                   | Modes (channels), defines, HTML placeholders, PWA plugin (the manifest's Markdown `file_handlers`, A1 10), probe stubs, lang-html redirects                                                                                                                                                             |
| `src/main.ts`                                      | Default appearance, mounts `App.svelte`, removes the splash                                                                                                                                                                                                                                             |
| `src/App.svelte`                                   | Lock, start-up phases, update prompt, probe entries (`?probe`, the file-opening card)                                                                                                                                                                                                                   |
| `src/app.css`                                      | Global element styles, buttons, the focus ring of PLAN 4.9                                                                                                                                                                                                                                              |
| `src/lib/channel.ts`                               | Channel table and the running `channel`; the only home of database URLs                                                                                                                                                                                                                                 |
| `src/lib/config.ts`                                | Every tunable value, with unit and range                                                                                                                                                                                                                                                                |
| `src/lib/build.ts`                                 | Version, commit and build date injected by Vite                                                                                                                                                                                                                                                         |
| `src/lib/csp.ts`                                   | The content security policy text (PLAN 5.9)                                                                                                                                                                                                                                                             |
| `src/lib/strings.ts`                               | Every text shown to the user                                                                                                                                                                                                                                                                            |
| `src/lib/device.ts`                                | Default device name ("Linux · Brave")                                                                                                                                                                                                                                                                   |
| `src/lib/updates.ts`                               | Service worker registration, hourly update check; Reload saves, activates, and reloads with a fallback                                                                                                                                                                                                  |
| `src/lib/app/boot.ts`                              | Start-up order; "Use only on this device for now"                                                                                                                                                                                                                                                       |
| `src/lib/app/session.svelte.ts`                    | Running state and actions; the open editors by note; runs shortcuts; the all-notes search's query; opening a note at a match; reports refusals and failures                                                                                                                                             |
| `src/lib/app/openFiles.ts`                         | `.md` files opened with the app (A1 10): reading a `launchQueue` launch, the note each file becomes, earlier copies                                                                                                                                                                                     |
| `src/lib/app/notices.svelte.ts`                    | The snackbar's state                                                                                                                                                                                                                                                                                    |
| `src/lib/app/keys.ts`                              | Key combinations: parsing and matching (PLAN 4.12, spike B)                                                                                                                                                                                                                                             |
| `src/lib/app/shortcuts.ts`                         | The app-wide shortcuts and their actions (PLAN 4.12), find and search included                                                                                                                                                                                                                          |
| `src/lib/commands/registry.ts`                     | One table of the actions the tab bar, the sidebar bar and the shortcuts share (PLAN-ADDENDUM-1 8.1): label, tooltip, shortcut, `isEnabled`, `run`                                                                                                                                                       |
| `src/lib/commands/editor.ts`                       | The right-click menu's commands in notes (PLAN-ADDENDUM-1 9.1, 9.2): Format, Highlight, Paragraph, Insert and table items, each a pure transform and one undo step                                                                                                                                      |
| `src/lib/store/schema.ts`                          | Record types of every IndexedDB store (PLAN 5.3)                                                                                                                                                                                                                                                        |
| `src/lib/store/db.ts`                              | Opening, migrations, newer-data guard, `writeTx` with strict durability                                                                                                                                                                                                                                 |
| `src/lib/store/log.ts`                             | Diagnostic log, 500 entries, no note text                                                                                                                                                                                                                                                               |
| `src/lib/vault/ids.ts`                             | Item ids (PLAN 5.5)                                                                                                                                                                                                                                                                                     |
| `src/lib/vault/names.ts`                           | Name rules, clashes, free names (PLAN 4.3)                                                                                                                                                                                                                                                              |
| `src/lib/vault/records.ts`                         | New records and `changed()`: the sync bookkeeping of every local change                                                                                                                                                                                                                                 |
| `src/lib/vault/tree.ts`                            | `VaultIndex`: parents, paths, Trash, tree rows, Trash entries                                                                                                                                                                                                                                           |
| `src/lib/vault/operations.ts`                      | `Vault`: every operation on items and texts                                                                                                                                                                                                                                                             |
| `src/lib/vault/links.ts`                           | Image links: find, look up (PLAN 4.3), rewrite on a move, follow import renames                                                                                                                                                                                                                         |
| `src/lib/store/state.ts`                           | Typed reads and writes of the `state` store                                                                                                                                                                                                                                                             |
| `src/lib/store/persist.ts`                         | The persistent-storage request at every start (PLAN 4.16)                                                                                                                                                                                                                                               |
| `src/lib/transfer/exportZip.ts`                    | Export plan and bytes (PLAN 4.15)                                                                                                                                                                                                                                                                       |
| `src/lib/transfer/importFiles.ts`                  | Import plan, name fixes, summary (PLAN 4.15)                                                                                                                                                                                                                                                            |
| `src/lib/transfer/reminder.ts`                     | When the export reminder shows                                                                                                                                                                                                                                                                          |
| `src/lib/transfer/zip.ts`                          | Page side of the zip worker                                                                                                                                                                                                                                                                             |
| `src/lib/transfer/zip.worker.ts`                   | The worker: fflate's synchronous zip and unzip                                                                                                                                                                                                                                                          |
| `src/lib/transfer/zipCore.ts`                      | Zip and unzip functions, shared by the worker and the tests                                                                                                                                                                                                                                             |
| `src/lib/transfer/download.ts`                     | Saving a Blob through the browser's download; date stamps                                                                                                                                                                                                                                               |
| `src/lib/settings/schema.ts`                       | Settings, defaults, ranges, safe parsing                                                                                                                                                                                                                                                                |
| `src/lib/settings/store.ts`                        | Settings item load and save; a change applies to the page first, then saves; remote changes apply at once                                                                                                                                                                                               |
| `src/lib/settings/themes.ts`                       | Theme variables of Tamanduá Light and Solarized Light; the only file with colour values                                                                                                                                                                                                                 |
| `src/lib/settings/fonts.ts`                        | Font registry (Inter, Atkinson Hyperlegible Next, Literata, Merriweather, the system font; JetBrains Mono for code); the only file with font names                                                                                                                                                      |
| `src/lib/settings/apply.ts`                        | Writes theme, fonts and sizes as CSS variables, and the window's title bar colour                                                                                                                                                                                                                       |
| `src/lib/workspace/model.ts`                       | One or two panes, their tabs, the divider, expanded folders; pure functions                                                                                                                                                                                                                             |
| `src/lib/workspace/fuzzy.ts`                       | The quick switcher's fuzzy matching and ranking (pure)                                                                                                                                                                                                                                                  |
| `src/lib/workspace/store.ts`                       | Workspace load and coalesced save                                                                                                                                                                                                                                                                       |
| `src/lib/calendar/weeks.ts`                        | ISO weeks, the week rows of a month, a year's facts (PLAN 4.8); day numbers in UTC (pure)                                                                                                                                                                                                               |
| `src/lib/calendar/clock.ts`                        | Today's local date and the time to the next local midnight; the calendar's only local time                                                                                                                                                                                                              |
| `src/lib/calendar/today.svelte.ts`                 | Today's date as state: moves at local midnight, read again on focus and when visible                                                                                                                                                                                                                    |
| `src/lib/calendar/Calendar.svelte`                 | The Calendar tab: the year's twelve months with week numbers, loaded on demand                                                                                                                                                                                                                          |
| `src/lib/autosave/machine.ts`                      | The save state machine of PLAN 6.2 (pure)                                                                                                                                                                                                                                                               |
| `src/lib/autosave/controller.ts`                   | Runs it: timers, writes, retries; page hide and close                                                                                                                                                                                                                                                   |
| `src/lib/editor/setup.ts`                          | The note editor: base extensions, keymap, theme; the live preview / source compartment; plain text for a large note                                                                                                                                                                                     |
| `src/lib/editor/language.ts`                       | The Markdown language (CommonMark, GFM, our extensions) without lang-html; the inline-only cell language                                                                                                                                                                                                |
| `src/lib/editor/typing.ts`                         | Typing behaviour of PLAN 4.2: Enter, Tab, Ctrl+B/I/K, auto-pairing, wrapping on a marker                                                                                                                                                                                                                |
| `src/lib/editor/livePreview/`                      | `parser/` (syntax extensions), `reveal.ts` (the touching rule), `buildInline.ts` (pure), `inline.ts` (view plugin), `theme.ts`, `widgets/`                                                                                                                                                              |
| `src/lib/editor/livePreview/blocks.ts`             | The block layer: images and tables as a state field, incremental after an edit; tables always drawn                                                                                                                                                                                                     |
| `src/lib/editor/livePreview/tableEditing.ts`       | Tables edited where drawn (M10e gate): the cell editor, Tab/Enter/arrows, the add strips, the cursor rule                                                                                                                                                                                               |
| `src/lib/editor/livePreview/freeze.ts`             | The drag freeze in the editor state, shared by both providers                                                                                                                                                                                                                                           |
| `src/lib/editor/livePreview/images.ts`             | The `imageHost` facet (look up, read, wait for an image) and the remembered heights                                                                                                                                                                                                                     |
| `src/lib/editor/livePreview/callouts.ts`           | Callouts (PLAN-ADDENDUM-1 7.1): the header read from a string (shared with print), `detectCallout` over the tree (pure)                                                                                                                                                                                 |
| `src/lib/editor/livePreview/calloutBoxes.ts`       | The callout boxes as block wrappers in a state field, updated around each edit only                                                                                                                                                                                                                     |
| `src/lib/editor/livePreview/widgets/sideScroll.ts` | The frame that lets a wide table or formula scroll sideways, with edge shadows and a kept position (7.3)                                                                                                                                                                                                |
| `src/lib/editor/codeLanguages.ts`                  | Code-block languages from `@codemirror/language-data`, the code colours, the label text                                                                                                                                                                                                                 |
| `src/lib/editor/nestedMarkdown.ts`                 | Markdown inside a code block; with `vite.config.ts` keeps lang-html off the first screen                                                                                                                                                                                                                |
| `src/lib/editor/vaultImages.ts`                    | The vault as an `imageHost`; redraws a note's images when the vault's files change                                                                                                                                                                                                                      |
| `src/lib/editor/pasteImages.ts`                    | Paste and drop of image files: the waiting place, the link, one undoable edit                                                                                                                                                                                                                           |
| `src/lib/vault/pasted.ts`                          | Names and folder of pasted images, the accepted types and the 7 MB limit (pure)                                                                                                                                                                                                                         |
| `src/lib/editor/words.ts`                          | Word count                                                                                                                                                                                                                                                                                              |
| `src/lib/editor/find.ts`                           | Find and replace in the note: CodeMirror's search with Tamanduá's bar, Ctrl+F, Ctrl+H, the match count                                                                                                                                                                                                  |
| `src/lib/editor/FindBar.svelte`                    | The find bar: field, count, options, previous and next, the replace row                                                                                                                                                                                                                                 |
| `src/lib/search/match.ts`                          | The match options of PLAN 4.7: literal, match case, whole word, regular expression (pure)                                                                                                                                                                                                               |
| `src/lib/search/scan.ts`                           | What the all-notes search finds: live notes in path order, line snippets, the 1,000-match cap (pure)                                                                                                                                                                                                    |
| `src/lib/search/search.worker.ts`                  | The search worker: one read-only read per search, streaming in slices, cancel                                                                                                                                                                                                                           |
| `src/lib/search/client.ts`                         | Page side of the search worker: start, stream, replace, cancel                                                                                                                                                                                                                                          |
| `src/lib/editor/linkOpening.ts`                    | Ctrl+click on links: the link under a position, which addresses may open, reference definitions                                                                                                                                                                                                         |
| `src/lib/editor/color.ts`                          | The text-colour tool of PLAN 4.14: the changes that wrap, recolour or unwrap a selection, line by line (pure)                                                                                                                                                                                           |
| `src/lib/editor/selection.ts`                      | The selection drawn over each line's text only, not the column's width (DECISIONS "Addendum 1, M10c")                                                                                                                                                                                                   |
| `src/lib/editor/tasks.ts`                          | Checked tasks from the syntax tree: the count, and "Delete checked items" as one change with tidying and renumbering (PLAN-ADDENDUM-1 8.2, pure)                                                                                                                                                        |
| `src/lib/editor/noteTitle.ts`                      | The note's title above its text: a block widget with a field that renames the note, focus for new notes (PLAN-ADDENDUM-1 8.6)                                                                                                                                                                           |
| `src/lib/editor/insertCallout.ts`                  | The change that inserts a callout, for the menu of M10e (pure)                                                                                                                                                                                                                                          |
| `src/lib/editor/format.ts`                         | The menu's Format, Paragraph and Insert transforms: strikethrough, inline code and math, clear formatting, line types, blocks, footnote (PLAN-ADDENDUM-1 9.1, pure)                                                                                                                                     |
| `src/lib/editor/tables.ts`                         | Pipe tables: parse, rewrite, the table and cell at a position, and the operations of PLAN-ADDENDUM-1 9.2, one change each (pure)                                                                                                                                                                        |
| `src/lib/editor/contextMenu.ts`                    | Where the right-click menu opens and what it acts on: pointer or cursor, rendered or source table cell; Shift+right-click left to the browser (PLAN-ADDENDUM-1 9.1)                                                                                                                                     |
| `src/lib/ui/editorMenu.ts`                         | The right-click menu's entries in the approved order, from the command registry; `EditorMenu.svelte` draws them (PLAN-ADDENDUM-1 9.1, 9.2)                                                                                                                                                              |
| `src/lib/ui/icons.ts`                              | The icon shapes, Tamanduá's and Lucide's, in plain TypeScript so `.ts` files can import them                                                                                                                                                                                                            |
| `src/lib/ui/menu.ts`                               | The menu entry type, in plain TypeScript for the same reason                                                                                                                                                                                                                                            |
| `src/lib/math/katex.ts`                            | KaTeX loaded on demand, its options and limits, one formula to HTML or an error (PLAN 4.10); shared by live preview and the print page                                                                                                                                                                  |
| `src/lib/math/katexChemistry.ts`                   | KaTeX with mhchem's `\ce` and `\pu` (7.2): what `katex.ts` loads, one lazy chunk                                                                                                                                                                                                                        |
| `src/lib/print/renderHtml.ts`                      | The print renderer: markdown-it with rules copied from the editor's parser extensions; a note's text to HTML (PLAN 4.11)                                                                                                                                                                                |
| `src/lib/print/print.ts`                           | The print flow: the print-only container, vault images, waiting for fonts, the title, `afterprint`; with `print.css`, loaded on first use                                                                                                                                                               |
| `src/lib/instance/lock.ts`                         | One window at a time (PLAN 5.10); hands opened files to the holder                                                                                                                                                                                                                                      |
| `src/lib/sync/rest.ts`                             | Every database request (PLAN 5.8), response classes, timeouts, four at a time; the spike D probe                                                                                                                                                                                                        |
| `src/lib/sync/stream.ts`                           | The `EventSource` on `head`                                                                                                                                                                                                                                                                             |
| `src/lib/sync/crypto.ts`                           | Key derivation, seal and open, deflate (PLAN 5.6)                                                                                                                                                                                                                                                       |
| `src/lib/sync/format.ts`                           | Local items ↔ database records, validation, limits                                                                                                                                                                                                                                                      |
| `src/lib/sync/keys.ts`                             | "Start a new synced vault", "Connect to my vault"                                                                                                                                                                                                                                                       |
| `src/lib/sync/engine.ts`                           | `SyncEngine`: upload schedule, push, pull, merges, tombstones, the rules after a catch-up, the `moved` check, reconcile, the chip                                                                                                                                                                       |
| `src/lib/sync/merge.ts`                            | The merge table of PLAN 6.3 as pure functions; conflict copy names                                                                                                                                                                                                                                      |
| `src/lib/sync/folders.ts`                          | F1 to F4 (F3 with `deletionSeen`), the cycle repair, the upload order around deleted folders                                                                                                                                                                                                            |
| `src/lib/sync/purge.ts`                            | Which Trash entries are past their time by the database's clock (I9)                                                                                                                                                                                                                                    |
| `src/lib/probe/`                                   | Spike B and D probe page (next channel only); the PLAN 4.12 table with its fallbacks                                                                                                                                                                                                                    |
| `src/lib/ui/`                                      | Components: Shell, Sidebar, SidebarBar (the collapsed sidebar), FileTree, SearchView, TrashView, SplitView, EditorPane, TabBar, ColorPalette, NoteEditor, QuickSwitcher, StatusBar, Welcome, Screen, Snackbar, ConfirmDialog, ContextMenu, Icon, SettingsDialog (Appearance, Editor, Files, Data, Sync) |
| `scripts/`                                         | Icons, origin and size checks, release notes, screenshots                                                                                                                                                                                                                                               |
| `database.rules.json`                              | Appendix B, byte for byte                                                                                                                                                                                                                                                                               |
| `tests/unit/`                                      | Vitest, pure logic and the vault on fake-indexeddb                                                                                                                                                                                                                                                      |
| `tests/rules/`                                     | Vitest against the emulator                                                                                                                                                                                                                                                                             |
| `tests/sync/`                                      | Vitest: two or three devices' engines against the emulator                                                                                                                                                                                                                                              |
| `tests/sim/`                                       | The three-device simulation on a simulated database (PLAN 8), its regressions, and a seed replayer                                                                                                                                                                                                      |
| `tests/perf/`                                      | Budget measurements in Playwright (`npm run test:perf`, not in CI): the initial sync of 5,000 notes, the typing budget, search over 500 and 5,000 notes                                                                                                                                                 |
| `tests/ui/`                                        | Playwright against `vite preview` of the next and emulator builds                                                                                                                                                                                                                                       |
| `tests/support/`                                   | Emulator helpers and UI helpers                                                                                                                                                                                                                                                                         |

## How builds differ by channel

`vite build --mode <mode>`: `next` and `stable` are published; `emulator` and `development` point
the next channel at `http://127.0.0.1:9000` and add it to the CSP. `vite.config.ts` defines
`__TAMANDUA_CHANNEL__`, `__TAMANDUA_EMULATOR__` and `__TAMANDUA_BUILD__`; `channel.ts` and
`build.ts` read them. Anything that differs between channels must come from `channel`.

## How to…

### …add a font for notes (PLAN 4.9)

1. `npm install --save-exact @fontsource-variable/<name>@<version>`; check its licence is OFL.
2. In `src/lib/settings/fonts.ts`, import its four Latin files (`latin` and `latin-ext`, `normal`
   and `italic`, `wght`) with `?url`, as Inter's are.
3. Add its id to `FontId`, an entry to `FONTS` (label, family name, stack with fallbacks, weight
   range, files, source, licence, one-line note), and its id to `NOTE_FONT_IDS` in display order.
4. Add it to `THIRD_PARTY_LICENSES.md`.
5. `npm run build:next && npm run check:size`, which prints the fonts' total, and state the new
   total in the change (budget 3 MB, checked). Add the id to the list in `tests/unit/fonts.test.ts`;
   that test also fails if the font's name appears anywhere outside `fonts.ts`.

### …add a setting

1. Add the field with a comment to `Settings` in `src/lib/settings/schema.ts`, its default to
   `DEFAULT_SETTINGS`, a range to `RANGES` if numeric, and a line to `parseSettings`.
2. Read it as `session.settings.<name>`; components update by themselves.
3. Add a case to `tests/unit/settings-workspace.test.ts` for an invalid stored value.
4. Give it a control in its section of `src/lib/ui/SettingsDialog.svelte`, with its words in
   `settingsText`, that calls `session.changeSettings({ <name>: value })`: the change applies at
   once, saves, syncs, and a failed save is reported.

### …add a field to the item metadata

Add it to `ItemMeta` in `src/lib/store/schema.ts`, set it in `vault/records.ts` (`newRecord`,
`metaOf`) and, if a local change may set it, in `ItemPatch`. If existing records need a value, add a
migration to `store/db.ts` that fills it in without deleting anything, with a test on a fixture of
the previous version. `sync/format.ts` seals every field of `ItemMeta` into `meta`; read it back in
`decodeItem` (and add it to `KNOWN_META`), and teach `tools/recover.mjs` if export uses it.

### …add a database rule

1. Edit `database.rules.json`. Tightening is free; ask Felipe before loosening anything (PLAN 5.7).
2. Add tests to `tests/rules/` for the allowed and the refused case. Run `npm run test:rules`.
3. Say in the milestone report that the rules changed: Felipe publishes them by hand, test database
   first (PLAN 1.5). Never publish them yourself.

### …add a tunable value

Add it to `src/lib/config.ts` with a comment that gives its unit, sensible range and what changes
when it moves. Import it from there; no other file may hold the number.

### …add a text shown to the user

Add it to the right group in `src/lib/strings.ts` and import it.

### …add a theme variable

Add the name to `ThemeVariable` in `src/lib/settings/themes.ts`, a value with a comment in every
theme, and, if it is a text colour, add it to the pairs of `tests/unit/themes.test.ts` (PLAN 4.9).
A background drawn inside a note's text is translucent, `#RRGGBBAA`, with a name ending in `-note`
and an opaque twin it must match over the page, so the selection shows through it
(PLAN-ADDENDUM-1 6.1); the same test checks the match.
Components use only the variables: that test fails on a colour value anywhere else in `src/`. A
shadow or an overlay mixes one, as in `color-mix(in srgb, var(--dark) 25%, transparent)`.

### …add a user action

Add a method to `Session` that calls the `Vault` (or the workspace functions) and reports a refusal
or failure through `notify`. Components call the method; they never write to the vault themselves.

### …add a file type that import accepts

Add its extension and MIME type to `IMAGE_TYPES` in `src/lib/transfer/importFiles.ts` (the limit of
`MAX_FILE_BYTES` applies), a sample to `scripts/fixtures.ts`, regenerate the fixtures, and update
the expectations in `tests/unit/transfer.test.ts`. If it is an image, add it to `EXTENSIONS` and
`TYPES` in `src/lib/vault/pasted.ts` too, so it can be pasted. The editor draws whatever file a
link points to, through the browser's `<img>`.

### …add a remote origin the app may use

Do not, without asking: PLAN 5.9 allows only the app's own origin and its channel's database. The
CSP lives in `src/lib/csp.ts`; `scripts/check-origins.ts` fails the build on anything else.

### …add a UI test

Put it in `tests/ui/`, using the helpers in `tests/support/app.ts`. It runs against `vite preview`
of the next build (port 4173) or of the emulator build (port 4174). Tag it `@brave` in its title if
the Brave smoke run should include it. Assert on the tree with `expect.poll(() => treeText(page))`,
because actions are asynchronous.

### …add a new encryption format

Never change format 1 in place (PLAN 5.6). Add `enc: 2` handling beside format 1 in
`sync/format.ts` (write the new one, read both), new AAD strings in `sync/crypto.ts`, new vectors in
a new file (keep `crypto-vectors.json`), a new fixture next to `tests/fixtures/format1/`, and the
same reading in `tools/recover.mjs`. Ask Felipe first: it is a data-format decision (PLAN 10).

### …change a merge or folder rule

The rules are pure functions in `sync/merge.ts` and `sync/folders.ts`; the engine only applies their
result. Change PLAN 6.3 first (it is a data-safety decision: ask Felipe), then the function and its
unit test in `tests/unit/merge.test.ts` or `folders.test.ts`, then add the case to
`tests/sync/merges.test.ts`. Run `SIM_SEEDS=50000 npm run test:sim` (about 20 minutes) before merging:
PLAN 8 asks for it after every change under `src/lib/sync/`. A failing seed is printed with its
steps; `tests/sim/replay.test.ts` replays it and can follow a token or an item step by step. Turn
each failure found into a named test in `tests/sim/regressions.test.ts`.

### …add a Markdown element to live preview (PLAN 4.2, 6.1)

1. **Syntax.** If `@lezer/markdown` does not parse it, add an extension in
   `src/lib/editor/livePreview/parser/` (an inline parser, a block parser, or a leaf parser that
   takes over a paragraph; `highlight.ts`, `math.ts` and `footnote.ts` show one of each), list it in
   `parser/index.ts`, and test the node names and ranges in `tests/unit/parser.test.ts`.
2. **Decide its scope** (PLAN 4.2 rule 2): inline (reveals only itself), line (`#`, `>`) or block.
   Ask `c.touched(from, to, scope)`, which calls `reveal.ts`; never write another touching rule.
3. **Decorate it** in `buildInline.ts`: a case in `visit()` that calls `c.mark` (a class on a range),
   `c.hide` (a replace decoration without a widget, never atomic), `c.line` (a class on a line) or
   `c.widget`. Decorations that change vertical layout or span lines belong in `blocks.ts` instead
   (see the next guide). A widget is a class in `widgets/` with `eq()`, so it is not redrawn on
   every keystroke; only widgets that act on clicks ignore events (the checkbox).
4. **Style it** in `livePreview/theme.ts`, with CSS variables only. Rule 3: anything shown when
   touched must keep the line's height (sizes come from line classes, not from the revealed text).
5. **Golden fixtures:** add `tests/fixtures/live-preview/<row>-outside.md` and `-inside.md` (`‸` is a
   cursor, `«…»` a selection), run `UPDATE_GOLDEN=1 npx vitest run --project unit live-preview`,
   read every line of the new `.golden` files, and commit them.
6. **The browser:** add a line to `ROWS` in `tests/ui/live-preview.spec.ts` (the height test), and the
   element to the kitchen-sink note; update the screenshot baselines with
   `npx playwright test live-preview --update-snapshots` after looking at the new images.
7. **The PDF** (PLAN 4.11): if markdown-it does not read it as the editor does, add a rule to
   `src/lib/print/renderHtml.ts` that copies the parser extension's algorithm, and its renderer
   output; style it in `print/print.css`. Add a case to `tests/fixtures/parity/` (its `README.md`
   says how) and teach both readers in `tests/unit/parity.test.ts` the new style, so the editor and
   the PDF are held to one reading.

### …add a block element to live preview (PLAN 6.1)

1. Do the syntax, scope and golden steps of the previous guide; the goldens print block widgets after
   a `-- blocks --` line.
2. In `buildBlocks` (`livePreview/blocks.ts`), recognise the node in the tree walk. Push its range to
   `touchables`, and only while `isTouched(…, 'block')` is false push a `block: true` replace over
   whole lines (or a block widget at a line's end, `side: 1`). Leave the touched source to
   `buildInline.ts` (a line class, as `tableSource` does).
3. Write the widget in `widgets/` with `eq()` comparing everything it draws, a `detail` for the
   goldens, and an `estimatedHeight`. Build its DOM from text nodes, never `innerHTML`. Remember
   rendered heights if they vary, as `ImageWidget` does, so scrolling does not jump.
4. Add the element to `tests/support/largeNote.ts` and run `npm run test:perf`: the typing budget
   must still hold. The randomised test in `tests/unit/blocks.test.ts` checks that the incremental
   rebuild still equals a whole one; add the element to its starting text.

### …add a keyboard shortcut (PLAN 4.12)

Check the combination against PLAN 4.12: in its table, or at least not in its list of keys never to
bind, and never Ctrl+Alt. A shortcut that acts only inside one component (the editor, the tree, a
dialog) is bound there and cancels the key press (`preventDefault`), and the app's listener then
leaves it alone. An app-wide one gets a `ShortcutAction` and a row in `APP_SHORTCUTS`
(`app/shortcuts.ts`, the label parsed by `app/keys.ts`), and a `case` in `Session.runShortcut`; set
`inDialogs` only if it is safe behind a dialog. If CodeMirror binds the same key, filter it out of
the editor's keymap (`editor/setup.ts`, as with Ctrl+Shift+\). Add a test to
`tests/ui/shortcuts.spec.ts` (or the feature's own spec, as Alt+C in `calendar.spec.ts`) and, for
an app-wide one, a line to the unit test of `shortcutFor`.

### …open something other than a note in a tab

Give it a fixed item id that is not 20 characters (`vault/ids.ts`), as `CALENDAR_ID`. In
`workspace/model.ts`, exempt it from `closeMissing` and keep it out of the tree's selection
(`rowOf`, `activeItem`); in `EditorPane`, `TabBar`, `StatusBar` and the window title (`Shell`),
give it its view, name and status. Session actions that act on the focused note (`toggleTabMode`,
find, history) must do nothing for it.

### …add or recolour a code language

Languages come from `@codemirror/language-data`; a new one arrives with an update of that package.
Colours come from the tags in `codeHighlight` (`editor/codeLanguages.ts`) and the `code-*` theme
variables; follow "add a theme variable" for a new colour. The PDF colours code with highlight.js
(its common languages, `print/renderHtml.ts`); its classes map to the same variables in
`print/print.css`, so a new colour goes in both places.

### Guides still to write

Written when their modules land: a theme (M8).
