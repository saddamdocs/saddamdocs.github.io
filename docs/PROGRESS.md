# Progress

Updated at the end of every session (PLAN 10, "Process").

## Status

| Milestone | State |
| --- | --- |
| M0 | Accepted by Felipe on 20 November 2026; tagged `m0` |
| M1 | Accepted by Felipe on 24 November 2026, with the tree indent and gear changes; tagged `m1` |
| M2 | Accepted by Felipe on 25 November 2026, with the tree layout of his Obsidian screenshot; tagged `m2` |
| M3a | Accepted by Felipe on 1 December 2026, all eight Fedora checks passed; tagged `m3a` |
| M3b | Accepted by Felipe on 1 December 2026, all eight Fedora checks passed; tagged `m3b` |
| M3c | Accepted by Felipe on 2 December 2026, Fedora and Windows; tagged `m3c`, released as `v0.1.0` |
| M4 | Accepted by Felipe on 2 December 2026; tagged `m4`. F-M4-5 (lists) passed on 3 December |
| M5 | Accepted by Felipe on 3 December 2026, all nine checks passed; tagged `m5`, released as `v0.2.0` |
| M6 | Accepted by Felipe on 3 December 2026, Fedora and Windows; tagged `m6`, released as `v0.3.0` |
| M7 | Accepted by Felipe on 4 December 2026, Fedora and Windows; tagged `m7`, released as `v0.3.0` |
| M8 | Accepted by Felipe on 4 December 2026, Fedora and Windows; tagged `m8`, released as `v0.4.0` |
| M9 | Accepted by Felipe on 4 December 2026, Fedora and Windows; tagged `m9`, released as `v0.5.0` |
| M10 | Accepted by Felipe on 5 December 2026, Fedora and Windows; tagged `m10`, released as `v0.6.0` |
| M10a | Accepted by Felipe on 5 December 2026, Fedora and Windows; tagged `m10a`, released as `v0.7.0` |
| M10b | Accepted by Felipe on 5 December 2026; tagged `m10b`, released as `v0.7.0` |
| M10c | Accepted by Felipe on 5 December 2026, Fedora and Windows, with one fix; tagged `m10c`, released as `v0.7.0` |
| M10d | Accepted by Felipe on 5 December 2026, Fedora and Windows; tagged `m10d`, released as `v0.7.0` |
| M10e | Accepted by Felipe on 6 December 2026, Fedora; F-M10e-2 (spelling) skipped; tagged `m10e`; released as `v0.8.0` |
| M10f | Accepted by Felipe on 6 December 2026, Fedora and Windows, with a third round of small changes; tagged `m10f`; M10e and M10f released as `v0.8.0` |
| M11 | Accepted by Felipe on 8 December 2026, with two rounds of gate changes; tagged `m11`; released as `v1.0.0` |

## M0: environment, skeleton and deploy

Branch `m0-skeleton`.

| # | Task | State |
| --- | --- | --- |
| 1 | Check the table of 1.4, the ticks of section 12, the toolchain and token | done |
| 2 | Scaffold Vite, Svelte 5, TypeScript; `channel.ts` with the two channels | done |
| 3 | Manifest, icons (Appendix A), service worker with update prompt | done |
| 4 | `npm run check`: tsc, svelte-check, ESLint with doc-comment rules, Prettier | done |
| 5 | `database.rules.json` (Appendix B) and the first rules tests | done |
| 6 | Workflows: `ci.yml`, `deploy.yml`, `release.yml`, `deploy/stable-deploy.yml` | done |
| 7 | `CLAUDE.md`, README, CHANGELOG, licences, `docs/` | done |
| 8 | Spike B: shortcut probe page | done (Fedora and Windows, tab and installed) |
| 9 | Spike C: Playwright Chromium, Brave, emulator | done |
| 10 | Spike D: browser to emulator; probe button for NEXT_DB | done (emulator; NEXT_DB PASS on Fedora and Windows) |
| 11 | Merge to `main`, next channel live, tag `v0.0.1` and `v0.0.2` | done (PR #1, #2; releases v0.0.1, v0.0.2) |
| 12 | Spike A: Felipe deploys `v0.0.1`, `v0.0.2`, puts `v0.0.1` back | done (Fedora and Windows) |
| 13 | Update PLAN 4.12 from spike B; write spike A up | done |

## M1: vault, tree and plain editor (on this device only)

Branch `m1-vault`.

| # | Task | State |
| --- | --- | --- |
| 1 | Dependencies (idb, CodeMirror, Fontsource, fake-indexeddb); `fonts.ts` with Inter and JetBrains Mono | done |
| 2 | `store/`: IndexedDB schema of 5.3, migrations, newer-version guard, strict write transactions | done |
| 3 | `vault/` pure logic: ids, name rules, paths, tree, natural order; unit tests | done |
| 4 | `vault/` operations: create, rename, move, duplicate, delete to Trash, restore, delete forever, undo, local purge; every change marks dirty; unit tests on fake IndexedDB | done |
| 5 | `settings/` store with the defaults of 4.9 and 4.13; `workspace/` model with a list of panes | done |
| 6 | `instance/`: the one-window lock (Web Locks and BroadcastChannel) | done |
| 7 | `editor/setup.ts`: CodeMirror in source mode; `autosave/` save of the open note | done |
| 8 | UI shell: welcome, sidebar and tree (keyboard, menus, drag and drop, inline rename), tab bar, status bar, Trash view, snackbar, lock and newer-data screens, window title | done |
| 9 | The 5.10 list, each rule with a test | done |
| 10 | Playwright UI tests; screenshots of the shell, the tree and the welcome screen for Felipe | done |
| 11 | Docs: ARCHITECTURE, DECISIONS, MANUAL_TESTS; gate | done; accepted |

## M2: saving, history, and plain Markdown in and out

Branch `m2-saving-transfer`.

| # | Task | State |
| --- | --- | --- |
| 1 | Saving: controller tests with fake timers, the failure banner with Retry and "Export now", the persistent-storage request at every start | done |
| 2 | Files in the vault (`Vault.addFile`, SHA-256), the image viewer tab, "Show all files" | done |
| 3 | Image links (4.3): parse, look up, rewrite on move as part of the move and its Undo | done |
| 4 | Local snapshots: 20 per note, idle 5 min, tab close, one per 10 min; the History view with Restore as an undoable edit | done |
| 5 | Export: vault and folder to `.zip` in a worker, `(2)` for case clashes, the Trash under `.trash/`, "Download as .md" | done |
| 6 | Import: folder, `.zip` or `.md` files; the rules of 4.15; summary; Undo import | done |
| 7 | Export reminder banner; Settings dialog with its Data section | done |
| 8 | Fixtures of section 8 for import; R12 round-trip test; abrupt-close test | done |
| 9 | Docs and gate | done; accepted |

## M3a: sync, part 1 (format, rules and transport)

Branch `m3a-sync-transport`.

| # | Task | State |
| --- | --- | --- |
| 1 | `sync/crypto.ts`: PBKDF2, AES-GCM seals with AAD, deflate-raw; test vectors in `tests/unit/crypto-vectors.json` | done |
| 2 | `sync/format.ts`: local items ↔ database records, validation, limits | done |
| 3 | `sync/rest.ts`: every request of 5.8, response classes, timeouts, retries, four at a time; `sync/stream.ts` | done |
| 4 | `sync/engine.ts`: upload schedule of 5.8, push, pull for every kind, blobs, catch-up, own uploads; records that meet local edits wait for M3b | done |
| 5 | `sync/keys.ts`: "Start a new synced vault" (welcome and Settings → Sync), "Connect to my vault" for a device with no notes | done |
| 6 | Sync chip and its details; remote changes applied in place to an open, clean note | done |
| 7 | Rules tests for every rule of Appendix B (completing M0's) | done |
| 8 | `tools/recover.mjs` and its format-1 fixture | done |
| 9 | Sync tests against the emulator (two devices; I1, I3, I6, I7; offline; closed mid-upload; budgets) | done |
| 10 | Docs and gate (rules to the test database by Felipe) | done; accepted |

## M3b: sync, part 2 (merges and deletions)

Branch `m3b-merges`.

| # | Task | State |
| --- | --- | --- |
| 1 | `sync/merge.ts` (text with node-diff3, name and parent, unknown fields, settings, deleted mark, tombstones), `sync/folders.ts` (F1 to F3, cycles, upload order), `sync/purge.ts` (database time); unit tests | done |
| 2 | Vault operations: apply a merge with its conflict copy, tombstones, folder restores and cancellations, cycle moves, file bytes sent again | done |
| 3 | Engine: merging pulls, the open-note merge outside undo, snapshots before remote changes, the folder rules, tree repair and purge after each catch-up and daily; no device-clock purge while synced | done |
| 4 | `tests/sim/`: three devices on a simulated database, seeded runs, I1 to I5, I8, I9; 2,000 seeds in CI; five named regressions from its findings; rule F4 (asked) | done |
| 5 | Conflict banner with "Open the other version"; snackbar for F1 to F4 and for an open note deleted elsewhere, with Undo | done |
| 6 | Merge and deletion tests of section 8 against the emulator (Vitest and Playwright) | done |
| 7 | Docs and gate | done; gate pending Felipe |

## M3c: sync, part 3 (whole-vault flows)

Branch `m3c-whole-vault`.

| # | Task | State |
| --- | --- | --- |
| 1 | `deletionSeen`: a folder's deletion records what its device had seen; F3 compares with it (approved format change) | done |
| 2 | The `moved` check, Retry, "Overwrite with this device's copy", the damage and refusal tests of PLAN 8 | done |
| 3 | Reconcile (`SyncEngine.reconcile`), "Connect to my vault" on a device with notes, Repair sync, the last-key fingerprint | done |
| 4 | Settings → Sync (key, device name, last sync, estimate, Check and Forget passphrase, Repair, Disconnect) and Settings → Data's Remove all data | done |
| 5 | Whole-vault tests, I6 over the browser suite, the initial-sync measurement (5,000 notes: 8.3 s, no long task) | done |
| 6 | Docs and gate (Fedora and Windows checks) | done; accepted |

## M4: live preview, inline

Branch `m4-live-preview`.

| # | Task | State |
| --- | --- | --- |
| 1 | `livePreview/parser/`: highlight, inline and block math, front matter, colour span, footnotes; the Markdown language without lang-html | done |
| 2 | `reveal.ts` (rules 1 and 2 of PLAN 4.2) and `buildInline` for every inline row; golden fixtures in `tests/fixtures/live-preview/` | done |
| 3 | `inline.ts` view plugin: visible ranges, drag freeze, composition guard; checkbox widget; the theme module; Solarized Light values | done |
| 4 | Typing behaviours: lists, quotes, Tab, Ctrl+B/I/K, auto-pair, wrap on marker, paste URL as link | done |
| 5 | Source-mode switch (Ctrl+E), per tab, kept in the workspace | done |
| 6 | UI tests: no line-height change on reveal, composition, checkbox, typing; screenshot tests in both themes | done |
| 7 | Docs (ARCHITECTURE how-to, DECISIONS, MANUAL_TESTS) and gate | done; accepted |

## M5: live preview, blocks and images

Branch `m5-blocks-images`.

| # | Task | State |
| --- | --- | --- |
| 1 | Code blocks: languages from `@codemirror/language-data` on demand, code colours of 4.9, the language label | done |
| 2 | Front matter as a dim monospace block; table source in monospace while edited | done |
| 3 | The drag freeze in the editor state, shared by both providers | done |
| 4 | `blocks.ts`: images (lookup of 4.3, object URLs, placeholder, remembered heights) and rendered tables; goldens | done |
| 5 | Pasting and dropping images: the file in the note's folder or `attachments`, the link, the 7 MB limit | done |
| 6 | The large-note fallback; the 10,000-line fixture; the typing budget measured | done |
| 7 | UI tests: images, tables, paste and drop, an image pasted on one device appears on the other; screenshots | done |
| 8 | Docs (ARCHITECTURE, DECISIONS, MANUAL_TESTS) and gate | done |

Results: the typing budget is met on the 10,000-line note (work p95 9.0 / 9.8 / 11.3 ms at the start, middle and end; DECISIONS, M5); first-screen JavaScript 196.1 KB, precache 2,276.5 KB. Unit 414, rules 27, sync 41, sim 7, UI 65, Brave smoke 13: all pass.

At the gate (Felipe, 3 December 2026): F-M5-1 to F-M5-3 and F-M5-5 to F-M5-9 passed. F-M5-4 failed: dropping an image or a PDF showed the forbidden cursor and did nothing. Cause and fix: DECISIONS, M5 decision 22 (branch `m5-drop-fix`). F-M5-4 passed on next after the fix; Felipe accepted M5 on 3 December 2026. Tagged `m5`; released as `v0.2.0` (PR `release-v0.2.0`), the first stable release with live preview. Felipe deployed `v0.2.0` to stable on 3 December 2026 (stable had been on `v0.1.0` since 2 December). F-M4-5 (lists), left unticked at the M4 gate, passed on `v0.2.0` the same day, so every M4 and M5 check has passed.

## M6: tabs, split view and navigation

Branch `m6-tabs-split`. A Windows gate: Felipe checks the shortcuts in a Brave tab and in the installed window, on Fedora and on Windows.

| # | Task | State |
| --- | --- | --- |
| 1 | Workspace model: the second pane (split, close the split, reorder and move tabs, focus, cycle, divider); unit tests | done |
| 2 | Open editors per note: every open note's editor, saver, save state and word count; sync reaches an editor in either pane; undo history kept while a tab is open | done |
| 3 | Split view: a pane component with its banners, the divider (drag, 320 px minimum, double-click), focus follows the pane used | done |
| 4 | Tab bar: drag to reorder, to the other pane and to the right edge; "Split right" and "Move to the other pane"; the split, new-note and text-colour buttons | done |
| 5 | Quick switcher (Ctrl+O): fuzzy matching with unit tests; Enter, Ctrl+Enter, create when nothing matches | done |
| 6 | Link opening: Ctrl+click on `http`, `https` and `mailto` links, in text and in drawn tables | done |
| 7 | The shortcuts of PLAN 4.12 for every feature built so far, app-wide, with the matcher of spike B | done |
| 8 | UI tests: tabs, splitting, moving tabs between panes, workspace restore, a test per shortcut; screenshots | done |
| 9 | Docs (ARCHITECTURE how-to for a shortcut, DECISIONS, MANUAL_TESTS with the Windows checks) and gate | done |

At the gate (Felipe, 3 December 2026): F-M6-1 to F-M6-9 on Fedora and W-M6-1 to W-M6-4 on Windows (Portuguese layout, AltGr included) passed, each in a Brave tab and in the installed window. Felipe accepted M6; tagged `m6` on the merge of PR #23. Released with M7 as `v0.3.0`.

## M7: search

Branch `m7-search`. PLAN 4.7: find and replace in the note; search across all notes in a worker that reads the notes afresh for every search.

| # | Task | State |
| --- | --- | --- |
| 1 | Match options (`search/match.ts`): match case, whole word, regex; unit tests, with CodeMirror's own search as the reference | done |
| 2 | Find and replace in the note (`editor/find.ts`): a bar with the match count, the options, Enter and Shift+Enter, replace and replace all | done |
| 3 | The search worker: which notes, their order, line snippets, the 1,000-match cap (`search/scan.ts`); one read per search, streaming, cancel | done |
| 4 | The search view: Ctrl+Shift+F, results in the sidebar after a 150 ms pause, grouped by note, a click opens the note at the match | done |
| 5 | UI tests: a search after an edit, a synced change, an import and a deletion reflects each; Ctrl+F, Ctrl+H and Ctrl+Shift+F | done |
| 6 | Performance: the 500-note budget; the 5,000-note time recorded in DECISIONS | done |
| 7 | Screenshots, docs (ARCHITECTURE, DECISIONS, MANUAL_TESTS) and gate | done |

At the gate (Felipe, 4 December 2026): F-M7-1 to F-M7-8 on Fedora and W-M7-1 on Windows passed. One change asked for: with the replace row open, Tab in the find field goes to the replace field (M7 decision 15, branch `m7-find-tab`). Felipe accepted M7; tagged `m7` on the merge of that fix (PR #26). Released with M6 as `v0.3.0` (PR #27); Felipe deployed it to stable on 4 December 2026.

## M8: appearance and settings

Branch `m8-appearance`. PLAN 4.9 and 4.13: the settings dialog with every setting of version 1 but the week chip (M9), the fonts for notes, Solarized Light, and settings that apply at once and sync.

| # | Task | State |
| --- | --- | --- |
| 1 | Fonts: Atkinson Hyperlegible Next, Literata, Merriweather; the fonts' total in `check:size`; a test that no font name leaves `fonts.ts` | done |
| 2 | Settings → Appearance: theme, font for notes in its own font, size, line height, readable line width | done |
| 3 | Settings → Editor, and the rest of 4.13 in Files and Data; a change applies before it is saved, a failed save is reported | done |
| 4 | Alt+=, Alt+- and Alt+0; colours outside `themes.ts` removed, with a test | done |
| 5 | UI tests: live, after a reload, on another device, in dark mode, an unknown font, the font-size keys | done |
| 6 | Screenshots of both themes and every font, docs (ARCHITECTURE, DECISIONS, MANUAL_TESTS) and gate | done |

At the gate (Felipe, 4 December 2026): F-M8-1 to F-M8-8 on Fedora and W-M8-1 on Windows passed, and Felipe approved both themes on screen. Accepted; tagged `m8` on the merge of PR #28. Released as `v0.4.0` (PR #29); Felipe deployed it to stable on 4 December 2026.

## M9: calendar

Branch `m9-calendar`. PLAN 4.8: a full-year view with ISO week numbers in a tab, the status bar's week chip, the move at midnight, and Alt+C.

| # | Task | State |
| --- | --- | --- |
| 1 | `calendar/weeks.ts`: `isoWeek`, `weeksInIsoYear`, `monthRows`, `yearFacts`; every vector of 4.8, 1900 to 2100 checked | done |
| 2 | The Calendar tab: a workspace tab with a fixed id, restored, in either pane, never replaced by a note | done |
| 3 | `Calendar.svelte`, loaded on demand: summary, year switcher, twelve months, facts; the theme's colours | done |
| 4 | Today's date: the midnight timer and the read on focus; the week chip and its setting; Alt+C; the sidebar button | done |
| 5 | UI tests (`calendar.spec.ts`), screenshots against the reference, docs (ARCHITECTURE, DECISIONS, MANUAL_TESTS), gate | done |

At the gate (Felipe, 4 December 2026): F-M9-2 to F-M9-5, F-M9-7, F-M9-8 and W-M9-1 (Windows) passed; F-M9-6 (the next day) skipped for now. F-M9-1 asked for changes: larger or bolder days, fainter neighbouring days (below PLAN 4.9's contrast, a deviation recorded in DECISIONS), striped rows, upright month names (PR #31); then the neighbouring days and the stripes lighter still. He accepted M9 with those changes; tagged `m9` on their merge (PR #32). Released as `v0.5.0`; Felipe deployed it to stable on 4 December 2026.

## M10: math, text colour and PDF

Branch `m10-math-color-pdf`. PLAN 4.10, 4.11, 4.14: KaTeX widgets, the colour span and its tool, and the print view built by markdown-it, held to the editor's reading by a parity list.

| # | Task | State |
| --- | --- | --- |
| 1 | Dependencies (KaTeX, markdown-it, highlight.js); `math/katex.ts`: KaTeX and its fonts on demand, precached, in the budget | done |
| 2 | Math in live preview: inline and block widgets, the error in red with a tooltip, math in drawn tables; goldens | done |
| 3 | The colour span in live preview: tags hidden, the colour as a decoration, the rejected shapes as dim source; goldens | done |
| 4 | The colour tool (`editor/color.ts`): apply, change, remove, line by line; the palette, its button and Alt+T; unit tests | done |
| 5 | `print/renderHtml.ts`: markdown-it and its rules; `tests/fixtures/parity/` read by the editor's parser and the renderer | done |
| 6 | The print flow (`print/print.ts`, `print.css`): Ctrl+P and the tab menu, vault images, KaTeX, highlight.js, `afterprint` | done |
| 7 | UI tests (math, colour, Alt+T, Ctrl+P), the kitchen-sink note with math and colour, screenshots | done |
| 8 | Docs (ARCHITECTURE, DECISIONS, MANUAL_TESTS) and gate | done; accepted |

At the gate: unit tests 642, UI tests 133 (`math.spec.ts`, `print.spec.ts` and `color.spec.ts` new), all passing; the parity list's 24 cases agree in both readers. The kitchen-sink screenshot baselines changed where the note now draws its formulas and red text. One deviation is recorded in DECISIONS for Felipe: a tall inline formula changes its line's height when revealed (PLAN 6.1 rule 3). Merged in PR #34. Felipe ran F-M10-1 to F-M10-7 on Fedora and W-M10-1 and W-M10-2 on Windows on 5 December 2026, all passed, and accepted the deviation and M10; tagged `m10` on the merge of the acceptance PR (#35). Released as `v0.6.0`.

## M10a: references and spikes (PLAN-ADDENDUM-1, section 5)

Branch `m10a-references`. Nothing visible changes on next but the probe page and the next app's file handler.

| # | Task | State |
| --- | --- | --- |
| 1 | The addendum and its four reference images in the repository; this task list | done |
| 2 | `docs/reference/addendum-1.md`: the four images, every menu item with a verdict (5.1) | done |
| 3 | Spike: backgrounds under a selection, on a scratch branch; screenshots; DECISIONS (5.2) | done |
| 4 | Spike: `file_handlers` in the next manifest, the `launchQueue` probe, a UI test; steps for Felipe (5.3) | done |
| 5 | Facts about the current code, below (5.4) | done |
| 6 | Colour swatches page and its screenshot (5.5) | done |
| 7 | Docs (DECISIONS, MANUAL_TESTS, ARCHITECTURE) and gate | done |

At the gate: the inventory of the four images (`docs/reference/addendum-1.md`), with seven questions; spike 5.2 done, translucent backgrounds work with no layer (DECISIONS A1 item 1, branch `spike-m10a-backgrounds`, not merged); spike 5.3 built on next, waiting for Felipe's runs on Fedora and Windows (MANUAL_TESTS M10a); the facts below; the swatches (`docs/screenshots/m10a/m10a-swatches.png`), with one contrast conflict for Felipe (DECISIONS A1 item 3).

Felipe's answers (5 December 2026, end of `docs/reference/addendum-1.md`): menus approved with changes (DECISIONS A1 item 4); three callout families without icons, Note in blue (item 5); the 2.7:1 on highlights accepted (item 3); the file probe works on both systems (item 2). Done at the gate on branch `m10a-gate-answers`: the answers recorded, the swatches redrawn, and the sidebar's line aligned with the tab bar's (item 7). Second round (branch `m10a-gate-round2`): the darker Note title (item 5), the highlight colours (item 6), the tab bar on the sidebar's colour (item 8), translucency kept (item 9), M10f to be built with "Opened files" inside the vault (item 10); the file-opening checks ticked. Open: F-M10a-G to I (MANUAL_TESTS M10a).

### Facts about the code at the start of the addendum (addendum 5.4)

Recorded on 5 December 2026, at `v0.6.0`, so later milestones have a starting point.

- **Settings dialog** (`ui/SettingsDialog.svelte`): five sections, listed on the left: Appearance (theme, font for notes, font size, line height, readable line width, week chip), Editor (new tabs start in, always open notes in a new tab), Files (show all files, confirm before deleting forever, pasted images go to, days in the Trash), Data (export, import, export reminder) and Sync. An Editor group exists, so addendum 6.3 adds its setting there and moves nothing.
- **Icons** (`ui/Icon.svelte`): no icon library. Sixteen stroke icons drawn for Tamanduá on a 24 × 24 grid as SVG paths: note-plus, folder-plus, search, calendar, trash, settings, chevron, arrow-up, arrow-down, image, close, restore, back, plus, split, text-color.
- **Menus** (`ui/ContextMenu.svelte`): one component for the tree (`FileTree.svelte`), the tabs (`TabBar.svelte`) and the Trash (`TrashView.svelte`). Each caller builds a flat list of entries (label, action, `danger`, `disabled`) with `null` as a separator. It opens at the pointer, is pushed back inside the window, and focuses its first enabled entry; Up and Down move (wrapping), Enter runs (the focused button), Escape and Tab close; a press outside or the window losing focus closes it. No submenus, no icons, no shortcut labels, no ticked entries, and it does not close on scrolling. The editor keeps the browser's menu.
- **Tasks, lists and quotes** (`livePreview/buildInline.ts`, styled in `livePreview/theme.ts`): line decorations from the view plugin. A list line gets `cm-lp-list-line` with a hanging indent `--lp-hang` as wide as its prefix; the indentation, marker and following space are each set in a box of the code font as wide as their columns (`MONO_ADVANCE_EM`), so wrapped lines start under the text. Bullets are a widget (a 0.36em dot), numbers are styled as typed, and a task's bullet is hidden and its `[ ]` replaced by a checkbox widget 3 columns wide; a checked task's text is marked `cm-lp-task-done` (`--text-muted`). Continuation lines hang by their own indentation. Quotes: every line of the outermost quote gets `cm-lp-quote` (18 px padding, 3 px gold bar, `--lp-base` for lists inside), and each `>` with its space is hidden unless the cursor is on that line.
- **Tables and block math** (`livePreview/blocks.ts`, a state field): an untouched table is replaced by a `TableWidget` (`widgets/table.ts`, header cells on `--panel`, in a box with `overflow-x: auto`); touched, its source shows in monospace with no background. An untouched `$$` block that starts its line is replaced by a `MathWidget` (centred, `overflow-x: auto`); touched, its source shows with the formula still drawn below.
- **Backgrounds inside notes** (`livePreview/theme.ts`, `editor/setup.ts`): code blocks (`cm-lp-codeblock`), inline code (`cm-lp-code`, and `tags.monospace` in source mode) and table headers on opaque `--panel`; highlights on opaque `--highlight`; front matter has no background. The selection is CodeMirror's `drawSelection` layer, below the text.
- **Sizes.** Tree rows: 14 px text, at least 28 px high, 8 px left padding plus 16 px per level (`TREE_PAD`, `TREE_INDENT` in `FileTree.svelte`), hover and selection backgrounds from the row's left edge, the gold bar at that edge. Vault name 12 px. Sidebar: 180 to 480 px (`SIDEBAR_LIMITS`), hidden entirely by Ctrl+\ (`sidebarVisible` in the workspace). Tab bar 40 px high on `--panel`, 13 px text; tabs 32 px high, 80 to 200 px wide (`flex: none`), names ending in "…"; the row of tabs scrolls sideways with its scrollbar hidden, and nothing scrolls the active tab into view.

## M10b: the editor's look (PLAN-ADDENDUM-1, section 6)

Branch `m10b-editor-look`.

| # | Task | State |
| --- | --- | --- |
| 1 | Translucent backgrounds inside notes, composite and contrast tests (6.1) | done |
| 2 | UI test reproducing `highlighted_block_code.png`, in both themes | done |
| 3 | Lists 1em further in, 0.35em from checkbox to text, measured at 16 and 24 px (6.2) | done |
| 4 | Checked tasks in `--text-done`; "Strike through checked items" in Settings → Editor, synced, in the editor and in print (6.3) | done |
| 5 | Golden files, parity case and screenshot baselines, logged in `tests/BASELINES.md` | done |
| 6 | Typing budget measured | done |
| 7 | Docs and gate | done |

At the gate: screenshots in `docs/screenshots/m10b/`; DECISIONS "Addendum 1, M10b"; Felipe's checks in MANUAL_TESTS M10b.

## M10c: new things inside notes (PLAN-ADDENDUM-1, section 7)

Branch `m10c-callouts`.

| # | Task | State |
| --- | --- | --- |
| 1 | The selection covers each line's text, not the column's width (Felipe, M10b gate) | done |
| 2 | Callouts: detection, boxes, titles, three families, print, parity, `insertCallout` (7.1) | done |
| 3 | Callout golden and parity cases; the not-supported golden; typing budget with 510 callouts | done |
| 4 | Chemistry: mhchem with KaTeX, one lazy chunk; golden, parity, unit and UI tests (7.2) | done |
| 5 | Wide tables and block formulas scroll sideways in their own box; print fits the table (7.3) | done |
| 6 | Docs, screenshots, sample note and gate | done |
| 7 | Gate fix: a formula in a callout drawn once, its source only under the cursor | done |

At the gate: screenshots in `docs/screenshots/m10c/`; the sample note `docs/samples/M10c sample.md`; DECISIONS "Addendum 1, M10c"; Felipe's checks in MANUAL_TESTS M10c.

## M10d: sidebar, tree, tabs and the note title (PLAN-ADDENDUM-1, section 8)

Branch `m10d-sidebar-tabs`.

| # | Task | State |
| --- | --- | --- |
| 1 | `src/lib/commands/`: one registry; Text colour and Split moved onto it (8.1) | done |
| 2 | `deleteCheckedTasks` (pure, unit tests), the button, snapshot, snackbar with Undo (8.2) | done |
| 3 | The sidebar collapses to a 36 px bar; Ctrl+\ toggles; width and state kept (8.3) | done |
| 4 | The tree: smaller text, highlight from the item's indentation (8.4) | done |
| 5 | Tabs shrink to a minimum; the active tab always visible; wheel; "All tabs" list (8.5) | done |
| 6 | The note's title above its text: rename, new notes, the setting, print (8.6) | done |
| 7 | Tests, screenshots, docs and gate | done |

At the gate: screenshots in `docs/screenshots/m10d/`; DECISIONS "Addendum 1, M10d"; Felipe's checks in MANUAL_TESTS M10d, with F-M10c-8.

## M10e: the right-click menu and tables (PLAN-ADDENDUM-1, section 9)

Branch `m10e-menus-tables`.

| # | Task | State |
| --- | --- | --- |
| 1 | `editor/tables.ts`: parse, rewrite and every operation of 9.2 (pure, unit tests) | done |
| 2 | `editor/format.ts`: Format, Paragraph and Insert transforms (pure, unit tests) | done |
| 3 | Coloured highlights: `<mark style="background:…">` in editor, table widget, print and parity | done |
| 4 | `ContextMenu`: submenus, icons, shortcuts, ticks, keys, flipping, closing on scroll | done |
| 5 | The menu in notes: commands in the registry, right-click, Shift+F10, Menu key, table cell | done |
| 6 | Sort with a History snapshot first; Lucide icons and THIRD_PARTY_LICENSES | done |
| 7 | UI tests (`editor-menu.spec.ts`, `table-menu.spec.ts`), screenshots, docs and gate | done |

At the gate: screenshots in `docs/screenshots/m10e/`; DECISIONS "Addendum 1, M10e"; Felipe's checks in MANUAL_TESTS M10e.

### Fixes from Felipe's gate (branch `m10e-gate-fixes`)

Felipe passed F-M10e-1 and 3 to 8 and asked for these on 6 December 2026.

| # | Task | State |
| --- | --- | --- |
| 1 | Reload: save, activate, a fallback reload after 3 s, each step logged (`updates.ts`) | done |
| 2 | Footnotes drawn `[1]`: the `^` and the definition's `:` hidden away from the cursor and print | done |
| 3 | Empty rows full height; Remove header and Use first row as header; headerless tables drawn | done |
| 4 | Tables always drawn in live preview, cells edited in place (`tableEditing.ts`) | done |
| 5 | Strips along the bottom and right edges add a row and a column | done |
| 6 | Spellcheck: still on in the editor and in cells; Felipe's Brave settings to check (F-M10e-2) | done |
| 7 | UI tests (`table-editing.spec.ts`, `update.spec.ts`), screenshots, docs and gate | done |

## M10f: opening `.md` files from the computer (PLAN-ADDENDUM-1, section 10)

Branch `m10f-open-files`.

| # | Task | State |
| --- | --- | --- |
| 1 | Remove the spike 5.3 probe card; `app/openFiles.ts` reads launches (unit tests) | done |
| 2 | Manifest on both channels: `file_handlers` with action `/` and the `.md` icon (PNG) | done |
| 3 | `session.openFiles`: copies in "Opened files", earlier copies, ` (2)`, new tabs, banner | done |
| 4 | App.svelte: the `launchQueue` consumer; files wait for the vault or go to the lock owner | done |
| 5 | README "Opening `.md` files with Tamanduá" | done |
| 6 | UI tests (`open-files.spec.ts`), screenshot, docs and gate | done |

At the gate: screenshot in `docs/screenshots/m10f/`; DECISIONS "Addendum 1, M10f"; Felipe's checks in MANUAL_TESTS M10f (Fedora and Windows).

### M10f gate fixes (Felipe, 6 December 2026)

Branch `m10f-gate-fixes`. Felipe passed every M10f check and asked for three changes (DECISIONS "Addendum 1, M10f", at the gate).

| # | Task | State |
| --- | --- | --- |
| 1 | Markdown files without hard line breaks (Prettier `proseWrap: never`, files rewritten) | done |
| 2 | Files open as themselves, outside the vault: saved to the file, banner, copy in the vault | done |
| 3 | Sidebar "Outside the vault" above the tree, only while such files are open | done |
| 4 | Table of contents: button left of the Trash, headings of the note in front | done |
| 5 | Unit and UI tests (`openFiles.test.ts`, `outline.test.ts`, `open-files.spec.ts`, `outline.spec.ts`), screenshots, docs and gate | done |
| 6 | Solarized theme change, as Felipe describes it | done in the second round |

### M10f gate, second round (Felipe, 6 December 2026)

Branch `m10f-gate-round2`.

| # | Task | State |
| --- | --- | --- |
| 1 | Table of contents: more space above higher levels | done |
| 2 | Theme names swapped: the cream theme is "Solarized Light"; stored ids read as before | done |
| 3 | A new, brighter Tamanduá Light (`Theme_idea.png`), with `--link` and `--check` | done |
| 4 | Tests (`themes.test.ts` on both themes, `theme.spec.ts`), screenshots, docs and gate | done |

### M10f gate, third round, and release (Felipe, 6 December 2026)

Branch `m10f-gate-round3`. Felipe passed F-M10f-13 to 16 and asked for three small changes, then a release to stable.

| # | Task | State |
| --- | --- | --- |
| 1 | Readable line width 750 px (`READABLE_WIDTH_PX` in `config.ts`), the Settings hint following it | done |
| 2 | Table of contents: compact rows (22 px, gaps 6, 2, 0 px); each highlight starts at its indentation | done |
| 3 | Kitchen-sink baselines for the wider column; docs | done |
| 4 | Version 0.8.0, CHANGELOG; tag `m10f` and `v0.8.0` after the merge | done |

## Folding addendum 1 into PLAN.md (6 December 2026)

Branch `fold-addendum-1`, after Felipe's "All pass on the stable version" for `v0.8.0`. One commit, as the addendum's section 12 asks:

| # | Task | State |
| --- | --- | --- |
| 1 | Every change of the addendum's section 3 table applied to PLAN.md, as finally accepted at the gates (themes swapped, tables always drawn, files opened outside the vault, 750 px, coloured highlights, footnotes, Reload's fallback) | done |
| 2 | New sections 4.17 Callouts, 4.18 Commands and the right-click menu, 4.19 Tables, 4.20 Delete checked items, 4.21 The note's title, 4.22 The sidebar's bar, the tree and the table of contents, 4.23 Opening `.md` files; 1.12 lists the changes for Felipe | done |
| 3 | The decisions of 1.3, as confirmed and later changed, in PLAN.md 12; section 11's additions in the M11 row of PLAN.md 7; the baselines rule in PLAN.md 8; new risks in PLAN.md 11 | done |
| 4 | Code comments cite PLAN.md instead of the addendum (about 260 citations in 90 files, and ARCHITECTURE); DECISIONS, PROGRESS, MANUAL_TESTS and BASELINES keep theirs as records | done |
| 5 | The addendum moved to `docs/plan/addendum-1.md`, with a first line on the fold and a map of its sections to PLAN.md's | done |

## M11: polish, guides and release

Branch `m11-polish`. PLAN 7, M11 row; the definition of done of PLAN 2.

| # | Task | State |
| --- | --- | --- |
| 1 | "Move to a new key" (PLAN 4.5, 6.3): engine, Settings → Sync, a moved device connects with the new key; sync tests | done (commit `ac6899e`) |
| 2 | Settings → About: version, storage state and Brave advice, "Install as an app", "Reset app files", "Copy diagnostics" (PLAN 4.16, 5.9) | done (commit `e33d10f`; the licences part of task 6 too) |
| 3 | Two guide notes in `src/lib/vault/guides/`: seeded in new vaults with fixed ids, "Add the guide notes", the shortcut-table test, parity and screenshot | done |
| 4 | Header comments on every source file (`.css`, workflows included), checked by `npm run check` | done (`scripts/check-headers.ts`, in `npm run check`) |
| 5 | ARCHITECTURE.md for a newcomer (flows, structure with its test, module map, how-to guides); README "Code tour" and the definition of done's topics | done (overview with three flow diagrams, structure, module map, 22 guides; `tests/unit/architecture.test.ts`; README with code tour and every shortcut) |
| 6 | `THIRD_PARTY_LICENSES.md` current and served; a last pass for stale comments | done (licences from the build, checked in CI; milestone-future comments rewritten; every `PLAN n.n` cited exists, tested) |
| 7 | Performance pass against every budget of PLAN 8 | done (every budget met; `tests/perf/budgets.spec.ts` for those not measured before; DECISIONS "Performance pass") |
| 8 | MANUAL_TESTS (the full checklist, Fedora and Windows), screenshots, docs and gate | done; gate pending Felipe (M11 checks and the v1.0.0 steps in `docs/MANUAL_TESTS.md`, screenshots in `docs/screenshots/m11/`) |

### M11 gate fixes (Felipe, 8 December 2026)

Branch `m11-gate-fixes`. Felipe passed every M11 check and asked for six changes before the release (DECISIONS M11, "At the gate").

| # | Task | State |
| --- | --- | --- |
| 1 | Settings → About: logo on top, facts one per row, storage as a status card, tips in boxes, tools as rows (`AboutSection.svelte`) | done |
| 2 | The manual's "The window" with four pictures in `attachments` (fixed ids, `scripts/guide-images.ts`) | done |
| 3 | The right-click menu: one highlight, following the pointer at once; none under a still pointer | done |
| 4 | A click outside Settings closes it | done |
| 5 | Coming back to a tab keeps the same line at the top (line and gap, not pixels) | done |
| 6 | Claude off the contributors list: no co-author line from now on (the old commits need a history rewrite: Felipe's call) | done, old commits open |
| 7 | Tests (`about.spec.ts`, `editor-menu.spec.ts`, `tabs.spec.ts`, `guides.test.ts`, `whole.test.ts`), docs, gate | done; Felipe passed F-M11-13 to F-M11-18 |
| 8 | Every Settings section in the About style (`settings.css`, branch `m11-settings-style`; DECISIONS M11 item 8) | done; Felipe passed F-M11-19 |
| 9 | Version 1.0.0, CHANGELOG; tag `m11` and `v1.0.0` after the merge (branch `release-v1.0.0`) | done |

Felipe passed F-M11-19 and accepted M11 on 8 December 2026 ("All approved. Go for v1.0.0."), which also confirms the merge rule of M11 decision 17. Released as `v1.0.0`; deploying it to stable is Felipe's (MANUAL_TESTS, "Release v1.0.0", R-1.0-1 to R-1.0-6).

## Next

- Felipe: "Release v1.0.0" in `docs/MANUAL_TESTS.md`: export first (R-1.0-1), then the stable repository's "Deploy stable" with tag `v1.0.0` (R-1.0-3), then R-1.0-4 to R-1.0-6 on Fedora and Windows.
- Felipe's call: whether the 161 commits before 8 December 2026 should lose their co-author line (a rewrite and force-push of `main`).
- Still open: F-M10e-2 (spelling in Brave), skipped by Felipe; F-M9-6 (the calendar moves on to the next day), skipped by Felipe; they report if a problem shows.

## Blockers

None.
