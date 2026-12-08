# Decisions

Every choice the plan left open, with its reason (PLAN 10, "Deciding versus asking"). Newest milestone last. Entries marked **asked** were approved by Felipe before they were made.

## M0: environment, skeleton and deploy

### Toolchain (checked 19 November 2026)

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 22.23.1 | LTS line; runs `scripts/*.ts` directly (type stripping) |
| npm | 10.9.8 |  |
| Java | OpenJDK 25.0.4.1 (Red Hat) | The emulator needs 21+; 25 works (spike C) |
| git | 2.56.1 |  |
| gh | 2.97.0 | Fine-grained token, expires 16 February 2027 |
| Brave | 157.1.99.57, `/usr/bin/brave-browser` (RPM) | Not the Snap, so the launcher problem of PLAN 11 does not apply |
| podman | 6.1.3 | Not needed: Playwright runs natively (spike C) |

**The token's reach.** `gh api` with the token reads and writes `saddamdocs/saddamdocs.github.io` (admin, push). The stable repository and Felipe's other repositories are listed only because they are public: an endpoint that needs token access (`/collaborators`) returns 403 "Resource not accessible by personal access token" on `tamanduanotes/tamanduanotes.github.io`. The token reaches the source repository and nothing else, as PLAN 1.4 asks.

### Decisions

1. **TypeScript 6.0.3, not 7.0.2 (asked).** TypeScript 7 (the native compiler) is the latest stable, but `typescript-eslint` 8.73 supports TypeScript below 6.1 and `svelte-check` 4.7 supports 5 and 6: TypeScript 7 has no compiler JS API for them. Felipe chose 6.0.3 on 19 November 2026. Move to 7 when both tools support it.
2. **Channel by Vite mode.** `npm run build:next` and `build:stable` run `vite build --mode <channel>` instead of setting `VITE_CHANNEL`. The mode also picks the output folder and the emulator, so one switch does all three. Two more modes exist: `emulator` (next channel, database = local emulator, output `dist-emulator/`, for Playwright) and `development` (`npm run dev`, also on the emulator). Neither is ever deployed.
3. **Database address folded at build time.** `channel.ts` holds both addresses (PLAN 10 allows them only there). Vite replaces `__TAMANDUA_CHANNEL__` with a literal and the bundler drops the other branch, so the stable build contains only `STABLE_DB` and the next build only `NEXT_DB`. `check:origins` proves it after every build, and fails when a build is checked as the wrong channel.
4. **The probe is left out of stable builds.** A small Vite plugin resolves the probe's import to an empty module in stable builds. Without it the bundler still emitted the unreachable chunk and Workbox precached it.
5. **No source maps in published builds.** A map of `channel.ts` would carry the other channel's database address, and maps are not needed by the app.
6. **Fonts start in M1.** The M0 skeleton is not the app's interface yet; it uses `system-ui`. The Fontsource packages were removed again until M1 needs them (PLAN 10: add a dependency only when it is needed). The theme colours of PLAN 4.9 are in place from M0.
7. **Allowlist of the origin check.** Strings that are never fetched: `http://www.w3.org/` (XML namespaces), `https://svelte.dev/e/` (Svelte's error-message links), `https://bit.ly/wb-precache` (a Workbox error-message link), and the CSP's own `https://*.firebasedatabase.app`.
8. **Scripts in TypeScript without a runner.** Node 22.18+ strips types, so `node scripts/x.ts` works and no `tsx` dependency is needed. Local imports use the `.ts` extension everywhere (`allowImportingTsExtensions`), and scripts use only erasable syntax (`erasableSyntaxOnly`).
9. **The header-comment rule** is a 20-line local ESLint rule in `eslint.config.js` (`tamandua/file-header`): TypeScript and JavaScript files must start with a block comment, Svelte files with an HTML comment (the `@component` doc). `jsdoc/require-jsdoc` with `publicOnly` covers exported functions, classes, interfaces, types and constants. Both were checked to fail on a file without comments.
10. **Rules tests use one emulator namespace per test file**, and load `database.rules.json` into it with the emulator's owner token (`PUT /.settings/rules.json?ns=…`). Files can run in parallel and never see each other's data. The helper refuses any database host other than `127.0.0.1` or `localhost`.
11. **Service worker settings.** Workbox `cacheId` is the channel prefix, so cache names are `tamandua-next-precache-…` (PLAN 5.9 rule 6, tested). `navigateFallback: index.html` serves `/?probe` and any other navigation offline. No runtime caching: database requests always go to the network. Precache patterns: js, css, html, svg, png, woff2, webmanifest.
12. **`SCHEMA_VERSION = 1` in `config.ts` from M0**, so release notes can state it (PLAN 9). M0 stores nothing; M1's first IndexedDB schema is version 1.
13. **`docs/reference/Obsidian/` renamed to `docs/reference/obsidian/`**, the path the plan uses; Linux paths are case-sensitive.
14. **CI** uses Node 22 and Temurin Java 21 on `ubuntu-latest`, caches npm, Playwright's Chromium and the emulator jar, and keeps the Playwright report for 7 days when a run fails.
15. **The stable workflow refuses a next-channel archive** (its manifest name contains "(next)"), in addition to the tag shape and the checksum.

### Dependencies

All versions exact, pinned by `package-lock.json`. Licences read from the installed packages.

| Package | Version | Licence | Purpose | Ships in the app |
| --- | --- | --- | --- | --- |
| svelte | 5.58.0 | MIT | UI framework (PLAN 3) | yes; the whole first-screen bundle, app included, is 18 KB gzip |
| workbox-window | 7.4.1 | MIT | Service worker registration and update prompt | yes, 2.2 KB gzip |
| vite | 8.3.8 | MIT | Build tool | no |
| @sveltejs/vite-plugin-svelte | 7.3.1 | MIT | Svelte in Vite | no |
| vite-plugin-pwa | 2.0.0 | MIT | Manifest and Workbox `generateSW` | generated SW |
| typescript | 6.0.3 | Apache-2.0 | Type checking | no |
| svelte-check | 4.7.8 | MIT | Type checking of components | no |
| eslint, @eslint/js | 10.15.0, 10.0.1 | MIT | Lint | no |
| typescript-eslint | 8.73.0 | MIT | TypeScript rules | no |
| eslint-plugin-svelte | 3.24.1 | MIT | Svelte rules | no |
| eslint-plugin-jsdoc | 65.5.0 | BSD-3-Clause | The doc-comment rule (PLAN 10) | no |
| globals | 17.14.0 | MIT | ESLint globals | no |
| prettier, prettier-plugin-svelte | 3.10.1, 4.2.0 | MIT | Formatting | no |
| vitest | 5.1.1 | MIT | Unit and rules tests | no |
| @playwright/test | 1.65.1 | Apache-2.0 | UI tests, Brave smoke run, icon rendering | no |
| firebase-tools | 15.37.0 | MIT | The database emulator only | no |
| @types/node, @tsconfig/svelte | 26.6.6, 5.0.9 | MIT | Types and base tsconfig | no |

`npm audit --omit=dev` reports 0 vulnerabilities. `npm audit` reports 16 moderate ones, all in development tools (transitive dependencies of `firebase-tools` and `workbox-build`, through `glob`, `uuid` and `archiver`). None of that code ships or runs in the browser; revisit when those packages update.

### Spike A: release path (done)

What is built and proven locally:

- `deploy.yml` builds the next channel and deploys it to Pages on every push to `main`.
- `release.yml` builds the stable channel from a `vX.Y.Z` tag, checks the tag against `package.json`, zips `dist/` as `tamandua-stable.zip`, writes its SHA-256, and creates the GitHub Release with notes that state the schema version.
- `deploy/stable-deploy.yml` (Felipe pastes it into the stable repository) validates the tag, downloads the asset and checksum from the public release, verifies the checksum, refuses a next-channel archive and deploys. A local dry run of its shell steps passed: checksum OK, archive accepted, a malformed tag rejected.
- Playwright proves, for the next build: the service worker installs and controls the page, an offline reload serves the app, a navigation to `/?probe` works offline, and every cache name starts with `tamandua-next`.

Done on 19 November 2026:

- PR #1 merged; CI green (check 35 s, emulator-ui 1 min 24 s); "Deploy next" published NEXT_URL. A headless Chromium run against the live NEXT_URL: the service worker controls the page, the only cache is `tamandua-next-precache-v2-https://saddamdocs.github.io/`, and an offline reload and an offline navigation to `/?probe` both work.
- Tag `v0.0.1` → release with `tamandua-stable.zip` and its SHA-256, notes stating schema version 1. The stable workflow's download-and-verify steps, run locally against the public release URL, passed: checksum OK, a stable build (title "Tamanduá"), no probe chunk.
- PR #2 (version 0.0.2 only) merged; tag `v0.0.2` → release.

Felipe's checks on Fedora, 20 November 2026 (MANUAL_TESTS F-M0-1 to F-M0-11, all ticked): the next app opens, installs and reopens offline; the stable workflow pasted into the stable repository deployed `v0.0.1`; both apps installed side by side; deploying `v0.0.2` brought the "A new version is ready" prompt, and the version changed only after Reload; deploying `v0.0.1` again put it back the same way. Afterwards STABLE_URL serves 0.0.1 (commit `ab6b84b`), checked by fetching the page.

On Windows (Brave 158), reported by Felipe on 20 November 2026: the next app opens, installs with a Start menu entry and reopens offline; the stable app installs beside it; deploying `v0.0.2` brought the update prompt and deploying `v0.0.1` put it back. Spike A is complete on both systems.

### Spike B: shortcuts (done)

The probe page (`NEXT_URL/?probe`, next channel only) lists every row of PLAN 4.12 with its fallback, marks each combination whose `keydown` reaches the page, cancels it with `preventDefault`, and copies the results as JSON. A Playwright test proves the matcher (Alt+N, Ctrl+Shift+\, Alt+- reach a headless page).

That test cannot show what Brave keeps for itself: Playwright injects key events into the page, past the browser's own shortcut handling. Only Felipe's run in a Brave tab and in the installed window, on Fedora and Windows, answers it. Expected from Chromium's behaviour: every primary reaches the page (none is on the reserved list of PLAN 4.12), with Ctrl+O, Ctrl+S, Ctrl+P, Ctrl+F, Ctrl+H and Ctrl+E cancelled by the page. PLAN 4.12 will be updated from the results.

Results, one JSON file per run in `docs/spike-b/`:

| Run | Date | Brave | Primaries reached | Fallbacks reached | Brave also acted |
| --- | --- | --- | --- | --- | --- |
| Fedora, tab | 20 Nov 2026 | 157 (Linux) | 29 of 29 | 13 of 13 | none |
| Fedora, installed app | 20 Nov 2026 | 157 (Linux) | 29 of 29 | 13 of 13 | none |
| Windows, tab | 20 Nov 2026 | 158 (Windows) | 29 of 29 | 13 of 13 | none |
| Windows, installed app | 20 Nov 2026 | 158 (Windows) | 29 of 29 | 13 of 13 | none |

On Fedora, in a tab and in the installed window alike, every shortcut of PLAN 4.12 reaches the page and the page's `preventDefault` stops Brave's own action (Ctrl+O, Ctrl+S, Ctrl+P, Ctrl+F, Ctrl+H, Ctrl+E included). No fallback is needed on Fedora.

Windows gives the same result, in a tab and in the installed window: every primary and every fallback reaches the page, and Brave acts on none. (The user agent says "Windows NT 10.0" on Windows 10 and 11 alike; Chromium freezes that string.)

**Outcome for PLAN 4.12:** every primary shortcut stands as written, on both systems, in a tab and in the installed window. The fallbacks are not needed and are not bound; they stay in the table as the documented plan B should a later Brave start keeping a primary. M6 binds the primaries only.

### Spike C: test tooling on Fedora (done)

- **Playwright's Chromium** (Chrome Headless Shell 159.0.8154.6, build 1255) installs into `~/.cache/ms-playwright` and runs natively on Fedora 45. The container fallback is not needed.
- **Brave through `executablePath`** (`/usr/bin/brave-browser`, 157.1.99.57) runs headless under Playwright: the three `@brave` tests pass (skeleton, offline reload, probe).
- **The Realtime Database emulator** (`firebase-database-emulator-v4.11.2.jar`, downloaded once into `~/.cache/firebase`) runs on OpenJDK 25 inside `firebase emulators:exec --project demo-tamandua`, with no login. The rules of Appendix B load without error, and 21 rules tests pass.

### Spike D: browser to database (done)

From a page of the emulator build, under the app's real content security policy plus the emulator origin, all of these work against the emulator: `PUT` of an item; a multi-path `PATCH` of an item and `head`; a 401 on a wrong revision; `print=silent` answering 204 with an empty body; server timestamps; the `ns` parameter isolating namespaces; and an `EventSource` on `head` that delivers the initial `put` and later `put` events for the page's own writes and for another client's. No CSP violation is reported. The emulator answers cross-origin requests (CORS) from the preview server.

The probe button sends one `GET` for `/tamandua/<32 random characters>/head.json` through `sync/rest.ts`. Against an emulator namespace in locked mode it reports PASS (401). At NEXT_URL in Brave on Fedora, against the real locked `NEXT_DB`, Felipe's press of the button gave (20 November 2026): "PASS: the database answered 401, as expected for a locked database." Brave's Shields (at their defaults) and the content security policy let requests to `*.firebasedatabase.app` through; no Shields exception is needed. On Windows (Brave 158) the same press gave PASS twice, in a tab and in the installed window.

## M1: vault, tree and plain editor

### Decisions

1. **Names are stored in Unicode NFC.** A name typed with dead keys (decomposed) and the same name typed composed are one name, so "ação" cannot appear twice in a folder.
2. **Names may not start with a dot.** Import skips every entry whose name starts with a dot (PLAN 4.15), so such a name would export but never import back, breaking R12's round trip.
3. **Reserved Windows names are checked on the export name**: a note `con` exports as `con.md`, which Windows also refuses, so it is rejected; `COM10` and `console` are allowed.
4. **Sibling clashes compare export names**, ignoring case: a note `plan` (`plan.md`) and a folder `plan` (`plan/`) may sit side by side.
5. **Restoring an item whose folder is no longer live** creates a new folder with that folder's name under the root (or "Restored" if the name is unknown) and puts the item in it, as PLAN 4.3 says. Other contents of the old folder stay in the Trash.
6. **Delete forever, locally:** an item never uploaded (`rev` 0) is removed outright; one that was uploaded keeps a local tombstone (`gone`, still dirty) so the deletion can upload in M3a. Text, file and snapshots go either way.
7. **A move into a folder that already has an item of that name is refused** with the reason, not renamed. A restore or an Undo that meets a clash renames with ` (2)` instead, because the user did not choose the target.
8. **Moves can be undone** from the snackbar, like deletions.
9. **The Trash is a sidebar view** in place of the tree (PLAN 4.9 lists the Trash view under `--sidebar`), opened and closed with the Trash button.
10. **The vault's name in the sidebar is "Notes"**, as in the layout sketch of PLAN 4.1; the plan gives the vault no other name.
11. **Buttons of features still to come** (search, calendar, settings) are shown disabled with the milestone in their tooltip, so the sidebar already has its final layout.
12. **Folder expansion survives the Trash**: a folder deleted and then restored, or undone, comes back expanded if it was. Expanded state is forgotten only when an item is deleted forever.
13. **The save state machine of PLAN 6.2 is built in M1**, because the plain editor must save. M2 adds the failure banner, the persistent-storage request and their tests.
14. **Workspace saves**: opening or closing a tab or a folder is written after 50 ms; cursor and scroll positions after 1 s, coalesced. Both are written at once when the page is hidden.
15. **The editor has no focus ring**: CodeMirror shows focus with its cursor, and the ring of PLAN 4.9 drew gold bars beside the text column. Every other focusable element has the ring.
16. **Fonts in M1: Inter and JetBrains Mono** (Latin and Latin Extended, upright and italic, 396 KB in all). The three other note fonts arrive with the font setting in M8.
17. **Device name**: Brave hides its name from the user agent, so the default name ("Linux · Brave") uses `navigator.brave.isBrave()`. Playwright's Chromium is named "Linux · Chrome".
18. **ESLint parses `*.svelte.ts`** (rune modules) with the Svelte parser and the TypeScript parser.
19. **The 5.10 rule "Clipboard images" is tested in M5**, where pasting images is built. The other rules of 5.10 each have a Playwright test in `tests/ui/hardening.spec.ts`.
20. **Size to watch:** `@codemirror/lang-markdown` imports `@codemirror/lang-html` at module level, which brings the HTML, CSS and JavaScript grammars into the main bundle (the first-screen JavaScript is 208 KB of the 300 KB budget). Notes never render HTML (PLAN 4.2), so M4, which rebuilds the parser setup for live preview, should build the Markdown language without `lang-html`.

### Copied from Obsidian, not verified against the screenshots

The screenshots in `docs/reference/obsidian/` show the layout, the tree and the tabs. They do not show these behaviours, which follow Obsidian as I know it (PLAN 10):

- A new folder is named `Untitled`, then `Untitled 1`, like a new note.
- Duplicating `plan` makes `plan 1`, beside it, with the text only. Folders are not duplicated.
- A click on a folder row toggles it; the tree shows chevrons for folders and no icons for notes.
- Leaving the rename field keeps a valid name and drops an invalid one with a notice. Obsidian focuses a new note's inline title in the editor; Tamanduá has no inline title, so the name is edited in the tree.
- Closing the active tab activates its right neighbour, else its left.

### Changed at the M1 gate (Felipe, 24 November 2026)

- **Tree indent:** notes keep no empty chevron space, so a note's first letter lines up with the chevrons of the folders beside it (asked with sketches of three layouts; Felipe chose this one). Files show their icon where a folder has its chevron.
- **Settings icon:** a cogwheel with eight teeth, drawn for Tamanduá.

M1 accepted with these changes.

### Dependencies added in M1

| Package | Version | Licence | Purpose |
| --- | --- | --- | --- |
| idb | 8.0.4 | ISC | Typed promise wrapper for IndexedDB (PLAN 3) |
| @codemirror/state, view, commands, language | 6.7.6, 6.43.15, 6.11.1, 6.13.1 | MIT | The editor (PLAN 3) |
| @codemirror/lang-markdown | 6.5.2 | MIT | Markdown language support |
| @lezer/markdown | 1.8.1 | MIT | The parser and its GFM extensions |
| @lezer/highlight | 1.2.5 | MIT | Highlight tags for the source-mode colours |
| @fontsource-variable/inter | 5.3.0 | OFL-1.1 | Interface font and default note font |
| @fontsource-variable/jetbrains-mono | 5.3.0 | OFL-1.1 | Code font |
| fake-indexeddb (dev) | 6.2.8 | Apache-2.0 | IndexedDB in Vitest |

`npm audit --omit=dev` still reports 0 vulnerabilities.

## M2: saving, history, and plain Markdown in and out

### Decisions

1. **Image links on a move (PLAN 4.3).** A link is rewritten when its path names a file from the note's old folder and would not name the same file from the new one. Links that only worked through the same-name fallback keep working the same way and are left as written; links to missing images stay as written. Undo rewrites the links back from where the note is then, to their shortest path, so edits made after the move are kept and a move plus its Undo gives back the original text. Links inside code spans and fenced blocks are not links.
2. **Link paths are written with `%20`, `%28`, `%29` and `%25`** for spaces, parentheses and percent signs, so a rewritten link is always valid Markdown; reading decodes them.
3. **An open note whose links a move rewrote reloads in its editor**, which loses that tab's undo history in this one case. M3b builds the in-place apply of remote changes (PLAN 6.3) and can take this over.
4. **Snapshots keep the current text**, taken after 5 minutes idle and when a tab closes, only if the note was edited in that tab, subject to the 10-minute rule in the vault. Restore first keeps a forced snapshot of the current text (reason "before a restore"), then replaces the text through the editor as one transaction, so Ctrl+Z undoes it and autosave stores it.
5. **Export layout.** Every folder gets a folder entry, empty or not. Names that clash ignoring case get ` (2)` in creation order, before a file's extension (`map (2).png`). Images are stored without recompression. fflate sets the ZIP UTF-8 flag on non-ASCII names (checked byte by byte and with Python's `zipfile`), so accented names unpack correctly on Windows.
6. **The Trash in an export** is offered for the whole vault only; inside `.trash/`, a deleted folder keeps everything it held.
7. **Import, the ` (2)` rule for folders:** a folder whose path already exists in the target is imported as `name (2)` with its contents inside, as PLAN 4.15 says ("the imported one gets (2) and nothing existing is changed"). Items of the same import that clash ignoring case also get ` (2)`, in source order.
8. **Import, hidden entries:** the folders above a hidden entry are created (a folder holding only `.gitkeep` or `.DS_Store` arrives empty); each hidden folder is listed once in the summary.
9. **Import, name fixes:** `_` for each forbidden or control character and for each trailing dot or space; `_` after a reserved Windows name (`CON_`, `aux_.png`); 200 characters at most. Links in the same import follow a renamed image, also when its old name contained `:`.
10. **Import sources:** one picker takes `.md`, `.markdown`, images and `.zip` files together (loose files land in the target, a zip's top level too); a second picker takes a folder, whose own name is dropped from the paths.
11. **fflate runs in a worker of our own** (`transfer/zip.worker.ts`), with its synchronous functions: its asynchronous API starts workers from `blob:` URLs, which `worker-src 'self'` forbids (PLAN 5.9). The worker is precached, so export and import work offline.
12. **The reminder's "changed since the last export"** is computed from the items' `updated` times, instead of a `changedSinceExport` flag that every save would have to write.
13. **The Settings dialog starts in M2**, with Files ("Show all files") and Data (export, import); the Settings button is enabled. M8 adds the appearance and other settings, M3c Sync, M11 About.
14. **"Remove all data from this device"** (PLAN 4.5, Settings → Data) arrives with Settings → Sync in M3c, where disconnecting is built too.
15. **Unit tests have their own `tsconfig.test.json`** with Node's types for reading fixtures; the app keeps browser types only.
16. **The import fixtures** come from `scripts/fixtures.ts`. Names Windows refuses on disk (`what?`, `CON`, `a:b.png`) and a `.git/` folder (Git will not track one inside a repository) are only inside `source.zip`. `.gitattributes` marks the fixtures `-text` so the CRLF note and the byte-order mark survive any checkout.
17. **The failure banner is tested** by making IndexedDB writes to `texts` throw from a test init script, as a full disk would.

### Dependency added in M2

| Package | Version | Licence | Purpose | Ships |
| --- | --- | --- | --- | --- |
| fflate | 0.8.3 | MIT | Zip and unzip for export and import (PLAN 3) | yes, in the zip worker (13 KB) |

`npm audit --omit=dev`: 0 vulnerabilities.

### Changed at the M2 gate (Felipe, 25 November 2026)

- **Tree layout, from Felipe's Obsidian screenshot** (`docs/reference/obsidian/tree-indent-guides.png`): notes keep the chevron's space again, so the names of one level share one column; a thin `--border` guide runs under the chevron of every expanded folder, beside its contents; files show their name without the extension and a muted extension badge (PNG, JPG) on the right, with no icon; files sort among the notes. This replaces the M1 gate's "notes flush with chevrons", which came from my misleading sketches.
- **Images inside notes** are not drawn in M2: source mode shows `![](picture.png)` as text. Image widgets are M5 (PLAN 7, "Live preview, blocks and images"); M2 covers the files, the viewer and the link rules, which Felipe confirmed work.
- The status bar shows the word count for notes only.
- M2 accepted with these changes.

## M3a: sync, part 1 (format, rules and transport)

### Decisions

1. **Test vectors** (`tests/unit/crypto-vectors.json`) pin the derived key and the seal of fixed bytes for every AAD of PLAN 5.6. The derived key was checked independently with Python's `hashlib.pbkdf2_hmac`, and the body's compressed bytes with Python's `zlib`. AES-GCM was not cross-checked in Python (the `cryptography` package is not installed and I did not install it); `tools/recover.mjs`, written separately from the spec, opens the app's seals in tests instead. Compressors may differ, so the body vector pins one compressed form and checks it inflates back.
2. **Remote records meet local edits (until M3b):** the record is not applied and the item is listed "waiting for a merge"; it is neither pulled nor pushed again until M3b. One case is settled at once: when the record's name, place, deletion state and text equal the local copy, it is the upload of a page that closed before its local commit, and it is adopted (no duplicate).
3. **Remote changes to an open note** go into the editor only when it holds no unsaved edits; the change is one minimal transaction (common start and end kept), annotated as remote and with `addToHistory: false`. An open note with unsaved edits waits like a dirty one.
4. **Tombstones are written** (deleting forever an item that was uploaded) but not yet applied when they arrive; M3b applies them by the merge table. Until then they wait like a conflict.
5. **Uploads run one at a time** in the order of PLAN 5.8; downloads of blobs run two at a time. The REST client still allows four requests in flight for the later parallel work.
6. **The online check** treats only an explicit `navigator.onLine === false` as offline: Node.js has a `navigator` without `onLine`.
7. **Settings → Sync in M3a** offers "Start a new synced vault" for a vault already on the device (PLAN 4.5: it uploads every note already there), so Felipe's existing next profile can sync. "Connect to my vault" stays on the welcome screen (a device with no notes) until M3c's reconcile.
8. **The sync form** puts the key in an `autocomplete="username"` field and the passphrase in a password field, so a password manager can store both together (PLAN 5.9 rule 5).
9. **The recovery tool reads the vault in parts** (`info`, `moved`, `items`, then each blob): the rules of Appendix B grant reads on those children, not on `/tamandua/<key>` as a whole. Found by the emulator test; `--file` takes the console's export of the node as it is.
10. **The format-1 fixture** (`tests/fixtures/format1/`) is sealed by the app's code with the test passphrase "test passphrase for the format 1 fixture"; its expected tree comes from the app's export planner, so the recovery test compares two implementations. Never regenerate it to make a test pass (PLAN 8).
11. **Scripts that import the sync modules** run with `node --experimental-transform-types` (constructor parameter properties need more than type stripping) and are type-checked by `tsconfig.test.json`.
12. **The probe test restores the emulator's rules** after locking its default namespace, because the browser sync tests use that namespace.
13. **`database.rules.json` is unchanged from Appendix B.** Every rule now has an allowed and a refused test (27 rules tests).

### Not verified (for the M3a gate)

- The stream against the real `NEXT_DB`: Firebase may redirect an `EventSource` to another server; the CSP allows any `*.firebasedatabase.app` host, but only Felipe's test shows the real behaviour. Settled at the gate: F-M3a-3 (an open note updating within about 5 s) passed in Brave.
- In a Settings screenshot the first section button looked tinted after typing elsewhere; the computed style in tests is transparent. Cosmetic; noted for M8, which rebuilds Settings.

### At the M3a gate (Felipe, 1 December 2026)

All eight Fedora checks passed against the test database. Two points came up on the way:

- **A note waiting for a merge leaves the chip at "Synced"**; only the chip's details name it. This is as built (the chip counts items that can upload), and it goes away in M3b, where such a record is merged instead of held.
- **F-M3a-8's `<key>`** was typed literally, which the shell reads as a redirection. The check's text should say to replace it with the key without spaces.

M3a accepted.

## M3b: sync, part 2 (merges and deletions)

### Decisions

1. **Rule F4 (asked; Felipe chose it on 1 December 2026).** The simulation found a race the three folder rules miss: device C deletes a folder, device B uploads a new or changed note inside it, and C's deletion lands a moment later without C having caught up in between. F2 does not apply (the deletion is uploaded), F3 does not (the change is older), F1 does not (nothing waits on B). F4: a device that uploaded a folder's deletion brings the folder back when a later catch-up brings a change inside it. It knows the deletion was its own from a local-only field, `deletedHere` (IndexedDB only, never uploaded, no migration: absent reads as false). It catches up right after uploading such a deletion, and a folder deleted forever whose Trash state is not in the database yet uploads that state first, then catches up, then sends the tombstone. PLAN 6.3 now has the F4 row and the corrected "why these rules are enough".
2. **Text merges on lines** with `node-diff3`'s `diff3Merge` on arrays of lines (a string would be split on white space). Identical changes on both sides merge (the library's default).
3. **The deleted mark**, written as one rule: X is the side that has it set, Y the other. A deletion by X stands unless Y changed text, name or parent; a restore by Y always stands. With an unknown base, both sides count as changed, so the change wins (I8).
4. **Display fields decide nothing.** `updated` and `device` follow the side with the later device time; `created`, `mime` and `sha256` are theirs (they never change).
5. **A local "delete forever" not uploaded yet** has no text left, so only metadata can be compared: the item comes back as the database has it unless the other side also has it in the Trash, unmoved and unrenamed.
6. **Tombstones and I2.** Any item outside the Trash here, a pending restore included, only moves to the Trash; an edit to text, name or parent not uploaded yet revives it; a file whose bytes never arrived is removed even with such an edit, because it can be neither uploaded nor shown. A file that stays sends its bytes again on its next upload (`needsBlob`, local only).
7. **A never-uploaded item meeting a record** (found by the simulation): the record can only be this device's own upload from a page that closed before its local commit. Revision 1 is exactly that upload and becomes the base, so later edits win. A later revision was built on it by another device; with no base known, an empty one turns any disagreement into a conflict copy, never a loss. This replaces M3a's "adopt when equal".
8. **After a tombstone moves an item to the Trash or keeps an edit, its old base is cleared**: it described an earlier revision, and F2's cancel had used it to mark a folder clean at the tombstone's revision (found by the simulation).
9. **A tombstone that moves a folder to the Trash counts as a folder deletion that arrived**, so F1 brings it back for changes inside not uploaded yet (found by the simulation).
10. **F2 also cancels a pending "delete forever" of a folder**, following stored parents, since such a folder has left the tree. A cancelled deletion that was the folder's only change returns it to the database's version, clean, so nothing of it uploads (found by the simulation).
11. **Conflict copies** are made only by the device whose upload lost the race, in the same transaction as the merge, beside the note. The device name in the copy's name goes through the import's name fixes (`fixName`, moved to `vault/names.ts`), and the name leaves room for ` (2)`. The banner lives for the session (`Session.conflicts`); the copy stays in the tree.
12. **An open note merges** after its saver has flushed; then, without an await, the engine reads the editor's text as "ours", merges, puts the result in the editor (remote, outside undo, saver marked clean) and queues the snapshot and the write. A clean note whose editor still holds typing not saved merges too, with the stored text as the base.
13. **Snapshots**: a clean note's old text is kept under the 10-minute rule (reason `remote`); a merge always keeps one first (reason `merge`).
14. **Upload order**: a folder deleted to the Trash or forever waits for every dirty item whose stored parents lead to it, tombstones included, so a purge's contents always reach the database before the folder's tombstone.
15. **The purge with sync on** takes Trash entries whose deletion reached the database (clean, or dirty with the deletion already uploaded). The device-clock purge at start-up no longer runs once the vault is synced; in M3a it ran regardless (an I9 gap, fixed).
16. **"Waiting for a merge" is gone**: records are merged, so the chip's details no longer list it.
17. **A note deleted on another device while open here** closes its tab with the notice "“name” was deleted on another device"; while it is only in the Trash, Undo restores the outermost deleted entry above it and reopens the tabs (PLAN 4.5).
18. **The simulation** (`tests/sim/`): three devices on fake-indexeddb and one simulated database that enforces the revision rule and the blob rule, writes atomically and hands out rising times. 150 steps per run, weighted towards edits, moves and deletions of shared items. Text loss is caught with unique tokens on every edited line: a token may disappear only through an edit that replaced its line or a deletion by a device that held it; every other token must end in a note outside the Trash (I5, I8). I9: in a run where the Trash time never ran out, nothing is deleted forever except by a step. A crash step reopens the device, which catches up first, as the app does. Ids and nonces come from the seed, so a seed replays exactly. About 21 ms per seed. Two planted bugs (overlapping edits taking theirs, F1 switched off) were caught within 500 seeds.
19. **Emulator purge tests** set the Trash time to 0 days: the emulator's clock cannot skip 30 days, and the rule compares database times only, so the result is the same.

### Dependency added in M3b

| Package | Version | Licence | Purpose | Ships |
| --- | --- | --- | --- | --- |
| node-diff3 | 4.0.0 | MIT | Three-way line merge of note text (PLAN 6.3) | yes, under 3.3 KB gzipped |

First-screen JavaScript is 233.8 KB of the 300 KB budget. `npm audit --omit=dev`: 0 vulnerabilities.

### Not verified (for the M3b gate)

- Merges and folder rules between two real Brave profiles against the test database: the M3b checks in `MANUAL_TESTS.md`.
- **What F4 still cannot catch**: the deleting device uploads a folder's deletion, the network drops in the instant before its catch-up, and the device then stays away longer than the Trash time while the other devices purge the folder. The change made inside it goes with the purge. Closing that for good would mean recording in the deletion itself what the deleting device had seen, a change to the record format; noted for later.

### At the M3b gate (Felipe, 1 December 2026)

All eight Fedora checks passed. Felipe approved closing the gap F4 leaves (see "Not verified" above) by recording in a folder's deletion what the deleting device had seen: a change to the record format, to be done in M3c. F-M1-10's expected window title was put back to "`<note> — Tamanduá (next)`" after an accidental edit. M3b accepted.

## M3c: sync, part 3 (whole-vault flows)

### Decisions

1. **`deletionSeen` (asked at the M3b gate; Felipe approved the record-format change).** Before a folder's deletion goes up, the device catches up and records its cursor as `deletionSeen` in the folder's sealed metadata; F3 compares the items inside with that time instead of the deletion's own. Older readers keep the field as an unknown one (PLAN 5.5), and a deletion without it keeps the old comparison. A named regression test reproduces the case that was left open: a change lands between the deleting device's catch-up and its upload, the deleting device's network drops in that instant, and it stays away past the Trash time. F4 stays as well.
2. **The cursor is used as it is**, without the catch-up's minute of overlap: subtracting it would undo every "edit a note, then delete its folder" within a minute, and a Realtime Database writes one location's server times in order.
3. **Reconcile lives in `SyncEngine.reconcile`**, not in a `sync/reconcile.ts` (PLAN 5.2): it reuses the engine's pull, merges and the rules after a catch-up, and must not run beside the pump; it waits for a running pump and holds it while it works. During a reconcile, an item never uploaded under this key merges with PLAN 6.3's reconcile base (its base text if dirty, its own text if clean); outside a reconcile such an item can only meet its own interrupted upload (M3b, decision 7).
4. **Knowing the last key without keeping it**: a device stores the SHA-256 of the sync key it last used (`lastKeyHash`), kept after Disconnect. Connecting to another key resets every revision to 0 (and drops local tombstones); the same key keeps them.
5. **A moved vault stops everything under the old key** at once: the pump, `pushNext` and the wake-up all check it, because the test found one upload slipping out in the same run.
6. **Unreadable items** are re-listed from the stored `unreadable` mark at start, and show as "Sync problem" while sync carries on. "Overwrite with this device's copy" takes the record's revision and uploads the local version as the next one; it is offered only when this device has a copy. A file is overwritten without its bytes, which the rules forbid replacing.
7. **Retry** appears in the chip's details whenever sync has stopped on a problem; it clears the stop and catches up at once.
8. **Settings → Sync** in M3c: the key (Show, Copy), the device name (editable; later changes record the new name), the last sync, the size estimate (each item's size × 1.34 for the seal and base64, plus 400 bytes of metadata), Check passphrase, Repair sync, Forget the passphrase (the panel then asks for it to resume), Disconnect (with a confirmation), and "Move to a new key" shown disabled until M11. A device without sync gets "Start a new synced vault" and "Connect to my vault instead".
9. **Remove all data from this device** deletes this channel's IndexedDB database and reloads, which shows the welcome screen; the service worker's files stay. It asks first, whatever the "Confirm before deleting forever" setting says.
10. **The device-clock purge** follows whether sync is on now (paused included), not only at start.
11. **The initial-sync measurement** (`tests/perf/`, `npm run test:perf`, not in CI): 5,000 notes, 23.7 MB of text, against the emulator on this laptop in headless Chromium: 8.3 s to "Synced", no long task at all, progress shown, all 5,101 items stored. The emulator stands in for broadband; the budget is 60 s.
12. **I6 over the browser suite**: every sync browser test checks, after it runs, that each database request went to `/tamandua/<32-character key>`.

### Not verified (for the M3c gate)

- Sync between Fedora and Windows against the test database, and the Settings flows in Brave: the M3c checks in `MANUAL_TESTS.md`.
- The initial sync over a real connection: the measurement above used the local emulator.

### At the M3c gate (Felipe, 2 December 2026)

All Fedora and Windows checks passed, and the 50,000-seed simulation passed on the M3c sync code (16 min 56 s). Felipe chose to release this state as `v0.1.0`, the first release with sync. `THIRD_PARTY_LICENSES.md` gained node-diff3; it is still kept by hand and not yet served with the app (Settings → About, M11). M3c accepted.

## M4: live preview, inline

### Decisions

1. **The Markdown language is built without `markdown()`** (`editor/language.ts`). That function imports `@codemirror/lang-html`, whose HTML, CSS and JavaScript grammars notes never use (M1, decision 20). The language is CodeMirror's CommonMark language reconfigured with GFM and our extensions, keeping its data facet so lang-markdown's commands recognise it. First-screen JavaScript went from 237.3 KB to 169.3 KB; with all of M4 it is 175.4 KB of 300 KB.
2. **A fifth parser extension, footnotes.** PLAN 6.1 lists four (highlight, math, front matter, colour span), but `@lezer/markdown` has no footnote syntax: it read `[^1]` as a shortcut link and `[^1]: text` as a link reference definition. `parser/footnote.ts` adds `FootnoteReference` and `FootnoteDefinition`.
3. **Math syntax** (PLAN 4.10, drawn in M10): a formula never contains a backtick, so a code span always wins over an overlapping formula; `$$…$$` inside a paragraph is inline math with two-character markers; a `$$` line opens a block that runs to the next line ending in `$$`, or to the end of the note when unclosed, as a code fence does.
4. **Front matter** opens only on the note's first line, closes at `---` or `...`, and runs to the end of the note when unclosed, so YAML being typed is never read as Markdown.
5. **The colour span's exact shape** (PLAN 4.14, drawn in M10): spaces around the value and one trailing `;` are accepted (`color: #DC322F;`); single quotes, other attributes, other properties, named and three-digit colours are not. In nested spans, both the outer and the inner are rejected.
6. **Reference links** (`[text][ref]`, `[text]`) are styled only when `[ref]: url` is defined in the note. Lezer reads any `[label]` as a link, so without this `[[wikilinks]]` would look like links.
7. **List markers are inline elements** for the reveal rule: the `-` shows when the cursor touches the marker itself, not anywhere on the line (rule 2 names only `#` and `>` as line markers).
8. **Tasks** show the checkbox in the bullet's place; the bullet is hidden. Done tasks are dimmed (`--text-muted`), not struck through, as PLAN 4.2 says.
9. **Code blocks in M4**: monospace lines on `--panel` with the fences hidden while untouched (the empty fence lines pad the box, PLAN 6.1). Highlighting and the language label are M5.
10. **Left as text until their milestone**: images, tables, block math and front matter (M5), inline math and the colour span (M10). Their syntax is parsed, so nothing inside them is styled.
11. **List layout.** The indentation, the marker and the space after it are set in the code font, each in a box of an exact width (columns × 0.6 em, `MONO_ADVANCE_EM` in `fonts.ts`), and the line hangs by the prefix's width. Fixed boxes are needed because Chromium on Linux rounds each glyph's advance to whole pixels (JetBrains Mono at 16 px draws 10 px, not 9.6), and because a tab inside a line with a negative text indent would jump to the wrong stop. A revealed `-` takes exactly the bullet's place; a revealed `- [ ]` is wider than the checkbox alone and moves the task's text right while touched.
12. **The inline plugin has the lowest precedence.** In CodeMirror, higher-precedence marks make the inner elements and are split at the boundaries of lower ones (checked in the type definitions after a test showed the number boxes split). Lowest makes ours the outer, unsplit elements.
13. **Live preview has its own syntax colours** (`previewHighlight`): only markers and labels are muted; the decorations draw headings, emphasis, links and code. Source mode keeps M1's style.
14. **The drag freeze** holds the selection of the moment the button went down until it comes up, for clicks too: a click reveals the element under it on mouse-up, so nothing moves under the pointer while the button is held.
15. **Compositions freeze the whole editor's decorations**, not only the composing line: while `view.composing`, decorations are mapped through the changes and never rebuilt; they are rebuilt once the composition ends. Simpler than per-line tracking and meets "no decoration changed".
16. **Enter** wraps lang-markdown's command: on an empty item the list ends at once (lang-markdown first turned a tight list into a loose one), an empty nested item moves out one level, and an empty quote line leaves the quote.
17. **Tab** indents list items by one tab character (Obsidian's default, "Use tabs"); outside a list it inserts a tab, or indents selected lines. Shift+Tab removes a tab or up to four spaces.
18. **Ctrl+B and Ctrl+I toggle**, telling `*` from `**` by the run of stars around the selection. **Ctrl+K** makes `[text]()` with the cursor in the parentheses, `[](url)` when the selection is a URL, and `[]()` with nothing selected.
19. **Auto-pairing** of `( [ { ' " `` ` `` uses `closeBrackets` from `@codemirror/autocomplete`; a quote after a letter does not pair, so apostrophes (d'água) type as one character, and nothing pairs during a composition. Typing `*`, `_`, `~` or `=` over a selection wraps it.
20. **Ctrl+E is bound in the editor's keymap.** It works while the editor has focus; M6 adds the app-wide shortcuts. The mode is kept per tab in the workspace and survives a reload.
21. **Ctrl+click on links is M6** ("link opening", PLAN 7); M4 styles links only.
22. **Solarized Light's values are in `themes.ts` from M4**, for the screenshot tests in both themes (PLAN 7). The screenshot test applies them as CSS variables; M8 adds the setting.
23. **Heading sizes** follow Obsidian's default theme (1.802, 1.602, 1.424, 1.266, 1.125 and 1 em), with a line height of 1.3 on heading lines.
24. **UI tests reach the editor's view** through the `cmTile` property CodeMirror keeps on `.cm-content` (`tests/support/editor.ts`), to place the cursor at exact offsets. It is an internal of the pinned version; the app exposes nothing for tests.

### Dependency made direct in M4

| Package | Version | Licence | Purpose | Ships |
| --- | --- | --- | --- | --- |
| @codemirror/autocomplete | 6.20.4 | MIT | `closeBrackets` for auto-pairing (PLAN 4.2); no autocompletion | yes; already installed by lang-markdown |

`npm audit --omit=dev`: 0 vulnerabilities.

### Copied from Obsidian, not verified against the screenshots

- Heading sizes (decision 23); the bullet as a dot one character wide; numbers in muted text.
- The checkbox in place of a task's bullet (decision 8); a list marker revealed only when touched (decision 7).
- Tab inserts tab characters (decision 17); Enter on an empty nested item moves it out a level.
- Ctrl+B and Ctrl+I toggle, and Ctrl+K's three forms (decision 18).

## M5: live preview, blocks and images

### Decisions

1. **Code languages come from `@codemirror/language-data`**, each loaded the first time a block names it (`editor/codeLanguages.ts`). The info string's first word is matched against each language's name and aliases, case-insensitively (`js`, `py`, `sh`), and failing that against a name found inside it (`CodeMirror`'s `matchLanguageName`, fuzzy). An unknown language, or one that fails to load, leaves the block as plain monospace; a failure is logged once per language (`code-language-load-failed`, the name only). Every language chunk is precached, so code highlights offline; the precache went from 1,052.8 KB to 2,276.5 KB of the 5 MB budget.
2. **Code colours** (PLAN 4.9) are five new theme variables, `code-keyword`, `code-string`, `code-title`, `code-type` and `code-builtin`, plus `code-keyword-weight`: Tamanduá Light uses one dark green with bold keywords and a brown for strings; Solarized Light uses its published accents. Comments are muted and italic in both. All pass the contrast test of PLAN 4.9.
3. **The language label** shows the info string's first word as typed (`JS` stays `JS`), small and muted at the top right of the block, and only while the block is untouched: touched, the fence line shows the same word.
4. **Front matter** is a dim monospace block at 0.9 em without a background, so it reads as data and not as code. Its keys are not styled.
5. **Tables are drawn from the syntax tree** (`widgets/table.ts`) while untouched, as an HTML table with the header row on `--panel` and the alignment of the delimiter row. Cells are built from text nodes only (never `innerHTML`): bold, italic, struck, highlighted and code text keep their styles; a link shows its text, not clickable (link opening is M6); inline math shows as source until M10. A row with fewer cells is padded, extra cells are dropped, as GFM says. A touched table shows its whole source in monospace.
6. **A click on a drawn table's cell** puts the cursor at the start of that cell's text, which reveals the source with the cursor where the click was aimed. Obsidian edits the cell inside the drawn table; a second editing surface was not worth its risk here.
7. **Images are block widgets** (`blocks.ts`). A line holding only images, outside lists, quotes and footnotes, is replaced by them while untouched. Anywhere else the image's source is hidden inline and the image is drawn below the line. A touched image shows its source with the image still below it, so the text never jumps when the cursor arrives.
8. **Remembered image heights live in memory only**, keyed by the file's id, with 160 px (`IMAGE_ESTIMATE_PX`) before the first load. Kept in IndexedDB they would be one more store to migrate, for a jump that happens once per image per session.
9. **Images from the internet are never loaded** (PLAN 5.9): a dashed box names the address. A link to a file that does not exist shows a box naming the path; one whose file has not arrived yet shows "Waiting for this image to arrive from another device…" at the remembered height and fills in when it arrives.
10. **Paste and drop.** A paste with files and no text is images; a paste with text (a cell copied from a spreadsheet carries both) pastes the text. A drop of files is always handled here, at the drop point. One file that is not a PNG, JPEG, GIF, WebP or SVG, or is over 7 MB, refuses the whole paste with a message, so nothing half happens. Ctrl+Z removes the link and keeps the file, as Obsidian does.
11. **Pasted names** are `pasted-YYYYMMDD-HHMMSS.png` in local time (PLAN 4.2); a name already taken, or a second image in the same second, gets `-2`, `-3` before the extension, never a space.
12. **"Pasted images go to" is in Settings → Files from M5**, as two radio buttons, not M8, so the `attachments` choice of PLAN 4.13 can be used and tested now. An existing `attachments` folder is found whatever its case, and the link uses its real name.
13. **A pasted image reaches the other device by the ordinary file sync**: it is stored through the same path as an import, marked for upload, and the other device's open note redraws when the file arrives (`vaultImages.ts`). Tested with two browser contexts and the emulator in `tests/ui/sync.spec.ts`.
14. **The drag freeze moved into the editor state** (`livePreview/freeze.ts`), shared by the inline plugin and the block field, so a press inside a table or on an image freezes both.
15. **Block math stays text until M10**, with inline math, as planned; its syntax is parsed so nothing inside it is styled.
16. **The block layer rebuilds only what an edit reached.** After a single edit, the top-level blocks around it in the old tree and in the new one are rebuilt, and the range grows until both trees agree again (a fence turned into text makes the next fence open a block to the end of the note). Everything else is mapped. Several edits at once, a changed parse, an image arriving or the cursor entering or leaving a block rebuild everything. A unit test checks that the result always equals a whole rebuild, over 2,000 random edits. Table widgets are kept by their source text, and image lookups until the vault's images change.
17. **The typing budget is measured as main-thread work** (`tests/perf/typing.spec.ts`): from a Chromium trace, the busy time from the keydown to the end of the first paint after the input. Wall-clock latency includes the wait for the next frame, up to 16.7 ms on a 60 Hz display even in an empty note (17–19 ms p95 for every note size, 100 lines included), so it cannot tell a slow editor from the display's clock. It is reported beside the work, not checked.
18. **The word count follows typing after a 300 ms pause** (`WORD_COUNT_DELAY_MS`). Counting the 10,000-line note on every key cost about 2 ms, an eighth of the budget.
19. **The large-note fallback.** A note over 500,000 characters (`LARGE_NOTE_CHARS`, about 21,000 lines of the fixture) opens as plain text: no live preview, no syntax colours, no list continuation, with a notice above it; Ctrl+E says why the mode does not change. Plain, because the cost at that size is Lezer's incremental Markdown parse itself, which source mode needs too (typing at the end of a 1.4-million-character note: 28 ms in live preview, 24 ms in source mode, 6 ms as plain text). The size is checked when the note opens; a note that grows past it while open stays as it is until reopened.
20. **lang-html stays off the first screen** (M1 decision 20, M4 decision 1). Loading languages on demand put it back, through two imports the bundler resolved into the main chunk; a Vite plugin (`markdownWithoutHtml` in `vite.config.ts`) resolves them to Tamanduá's own Markdown language and, inside lang-markdown only, to a stub. First-screen JavaScript: 175.4 KB at M4, 260.1 KB before the plugin, 196.1 KB with it, of 300 KB. A Markdown code block is parsed with Tamanduá's own Markdown; an HTML block loads the real lang-html.
21. **A notice the user did not cause waits for the snackbar to be free** (`Notices.notifyWhenFree`). CI caught "Tamanduá is ready to work offline" replacing "“with images” moved · Undo" a moment after a move, so Undo was gone before its 5 s (PLAN 4.3). The larger M5 precache made the service worker finish later, into the test. The three service-worker notices (ready offline, a new version is ready, registration failed) now wait for the notice on screen to leave; a notice the user caused still replaces it at once. A unit test of `Notices` was not added: unit tests run without the Svelte compiler, and the class keeps its state in a rune.
22. **The editor accepts a drag that carries files** (F-M5-4 failed at the M5 gate, 3 December 2026). The shell's guard (PLAN 5.10) refused every `dragover` reaching the document, the editor's included, so the browser showed the forbidden cursor and never sent the drop; the UI test had dispatched only the `drop`. The editor now listens on its outer element, in the capture phase: a drag with files is accepted as a copy and kept from the document, and a drop anywhere over the editor, below the last line too, is stored and linked at the nearest position. Capture also keeps the files from CodeMirror's own drop handler, which reads dropped files as text. Text drags are unchanged. The UI test now sends the `dragover` to the element under the pointer and fails on the old code; Chrome ignores a drop effect set on a script-made DataTransfer, so it checks that the drag-over did not reach the document's guard.

### Typing budget (PLAN 8), measured on 2 December 2026

The development machine (Fedora 45), Chromium from Playwright, viewport 1280 × 900, 150 key presses per place at about 15 a second. Work p95 in ms (latency p95 in brackets); budget 16 ms of work.

| Note                                  | Mode         | Start       | Middle      | End         |
| ------------------------------------- | ------------ | ----------- | ----------- | ----------- |
| 100 lines                             | live preview | 8.8 (18.3)  | 7.6 (18.0)  | 7.5 (18.4)  |
| 10,000 lines, before the M5 work      | live preview | 16.5 (17.7) | 18.6 (18.6) | 20.0 (20.1) |
| 10,000 lines (234,000 characters)     | live preview | 9.0 (18.4)  | 9.8 (18.1)  | 11.3 (18.0) |
| 21,000 lines (just under the limit)   | live preview | 9.3 (18.6)  | 9.8 (18.3)  | 13.2 (18.0) |
| 60,000 lines (1.4 million characters) | live preview | 9.7 (18.5)  | 9.7 (18.7)  | 28.4 (28.4) |
| 60,000 lines                          | source       | 8.1 (18.0)  | 8.6 (18.3)  | 23.8 (23.8) |
| 60,000 lines, as opened               | plain text   | 5.6 (17.4)  | 5.8 (17.3)  | 5.8 (18.1)  |

"Middle" is beside section 100 of the fixture (about line 5,000), among tables, code and images.

### Dependency added in M5

| Package | Version | Licence | Purpose | Ships |
| --- | --- | --- | --- | --- |
| @codemirror/language-data | 6.5.2 | MIT | The list of code languages and their loaders, for highlighting in code blocks | yes: its list on the first screen; each language a lazy chunk |

First-screen JavaScript with all of M5: 196.1 KB of 300 KB (175.4 KB at M4).

`npm audit --omit=dev`: 0 vulnerabilities. `npm audit` (development tools included): 19, in firebase-tools and vite-plugin-pwa's build dependencies; none ships.

### Copied from Obsidian, not verified against the screenshots

- An image-only line replaced by the image; the source above the image when touched (decision 7).
- The code label at the top right of the block (decision 3).
- The table's look: borders, a header on the panel colour (decision 5).
- Undo after a paste keeps the file (decision 10).

## M6: tabs, split view and navigation

### Decisions

1. **Every open editor is registered with the session, by note** (`Session.editors`), with its tab, its view and its `NoteSaver`; the save state and word count are kept per note (`noteStatus`), and the status bar shows the focused pane's. Sync, history restore and the link rewrite reach an editor in either pane through this registry.
2. **A tab keeps its undo history while it is open** (PLAN 4.2): when its editor unmounts (another tab shown, a move to the other pane, the split closed), the editor state is kept as JSON with CodeMirror's `historyField` and restored on the next mount, with any newer stored text applied as one change outside the history. Closing the tab drops it. This **replaces M2 decision 3**: a note whose image links a move rewrote keeps its undo history.
3. **An editor re-reads its note after registering.** A remote write that landed between the editor's first read and its registration was missed before (an older race, found in M6); the editor now reads again and takes the newer text when it has no edits of its own.
4. **"Split right" on a pane's only tab opens an empty right pane**, because a note is open in at most one tab (PLAN 4.6). With more tabs, the tab moves to the new pane. The new pane takes the focus, and the divider goes back to half.
5. **Closing the split** (the split button, or Ctrl+Shift+\ while split) closes no tab: the right pane's tabs go to the end of the left pane's, and the focused pane's active tab stays active.
6. **Drop zones.** While a tab is dragged, a single pane's right quarter (`SPLIT_DROP_ZONE`) splits and drops the tab in the new pane; with two panes, the other pane's body takes the tab at the end of its bar. In a tab bar the tab lands before the tab under the pointer (by its midpoint); a gold line shows where.
7. **The tab menu also has "Move to the right pane" / "Move to the left pane"**, so a tab can change panes without dragging.
8. **The tab bar's buttons.** "+" does what New note does (in the selected folder, named in the tree), but in a new tab. The text-colour button is shown disabled ("coming in M10") so the bar already has its final layout. The divider also moves with the arrow keys, 2 % a press (`DIVIDER_KEY_STEP`); a window narrower than two minimum panes shows them at half each.
9. **Quick switcher.** It lists notes only: no files, nothing in the Trash. A note's path is matched only when its name does not match, and a name match ranks above any path match. An empty query lists every note, the most recently changed first. A note created from it ("Create "…"") goes at the top of the vault, under the name rules of PLAN 4.3; a refused name shows the reason in the switcher, which stays open. Ctrl+Enter and a middle-click open in a new tab; "Always open in a new tab" flips both, as in the tree. At most `SWITCHER_MAX_RESULTS` (50) results show.
10. **The fuzzy scoring weights stay in `workspace/fuzzy.ts`**, not `config.ts`: they only mean something relative to each other (a word start against a run against a gap), and changing one alone reorders results the unit tests pin. Accents and case are ignored (NFD, marks removed).
11. **One window listener runs the app's shortcuts** (`Shell.svelte`, `app/shortcuts.ts`), after every component: a key a component used (the editor's Ctrl+B, the tree's F2, the switcher's Enter) arrives cancelled and is skipped. An app shortcut is always cancelled, so the browser never acts on it. While a modal dialog is open, only Ctrl+S runs; the others are cancelled and do nothing. Key presses during a composition (dead keys) are never shortcuts. The matcher moved from the probe to `app/keys.ts`; the fallbacks of PLAN 4.12 stay unbound (spike B).
12. **Editor keys.** CodeMirror's Ctrl+Shift+\ (go to the matching bracket) is removed, so the key splits the view from inside the editor too. Ctrl+Shift+Z redoes on Windows as well; CodeMirror binds it on Linux only. Ctrl+S and Ctrl+E stay bound in the editor and do the same as the app's.
13. **Focus follows the shortcut.** Alt+1 and Alt+2 put the cursor in that pane's editor; Alt+W puts it in the tab that takes over; Ctrl+Shift+\ in the new pane; the switcher in the note it opened. Alt+N with the sidebar hidden shows it, since the new name is typed in the tree.
14. **Link opening** (PLAN 4.6). Links are read from the syntax tree: inline, reference (through their definition; the first definition of a label wins, as in CommonMark), autolinks and bare addresses. A bare e-mail address gets `mailto:`. A `www.` address takes the page's scheme, `https` on the published channels (GFM would say `http`), so that no scheme-built address is in the bundle for the origin check of PLAN 5.9 rule 4. A Ctrl+click on a link to a note or a file does nothing at all, not even CodeMirror's "add a cursor"; elsewhere Ctrl+click keeps its editor meaning. In a drawn table each link's text carries its address (`data-href`).
15. **The status bar's stray separator** ("Saved · · 5 words" with sync off) is gone: the separator and the sync chip show only with sync on.

### Dependencies

None added. First-screen JavaScript: 202.9 KB of 300 KB (196.1 KB at M5); precache 2,300.0 KB of 5,120 KB.

### Copied from Obsidian, not verified against the screenshots

- The quick switcher's look: a box near the top, matched letters in bold, the folder after the name, a footer of key hints, and the "Create" row.
- The gold line where a dragged tab will land.
- "Split right" moving the tab, and the "+" button making a new note in a new tab.

## M7: search

### Decisions

1. **Find in the note is `@codemirror/search` with Tamanduá's own bar** (`editor/find.ts`, `editor/FindBar.svelte`, mounted in the editor's top panel). CodeMirror keeps the query, marks every match in view and provides find next, find previous, replace and replace all; the bar only edits the query and shows the count. It works in both modes and in a note opened as plain text.
2. **Only PLAN 4.12's keys are bound**: Ctrl+F (find), Ctrl+H (find and replace), Escape (close). CodeMirror's other search keys are not: Ctrl+G, F3, Ctrl+D and Ctrl+Shift+L are not in the plan, and Ctrl+Alt+G is an AltGr combination. Ctrl+F shows the bar without its replace row, Ctrl+H with it; both put the focus in the find field, and words selected on one line (100 characters at most) become the query, as CodeMirror does. Enter and Shift+Enter step and wrap around; Enter in the replace field replaces the selected match and moves on. A regular expression's replacement may use `$1` and `$&`. From outside the editor, Ctrl+F and Ctrl+H open the bar of the focused pane's note (app-wide actions `find` and `replace`).
3. **The match count** reads "3 of 12" when the selection is on a match, "12 matches" otherwise, "No results" and, for a broken expression, "Not a valid regular expression". It stops at `FIND_COUNT_LIMIT` (1,000: "1000+ matches") and is counted again `FIND_COUNT_DELAY_MS` (100 ms) after typing pauses, so typing with the bar open costs no scan per key.
4. **Match colours without new theme variables**: other matches take `--highlight` with a 1 px gold outline, so they differ from `==highlighted==` text; the selected match is dark green on gold (5.6:1, PLAN 4.9).
5. **One set of match rules for both searches** (`search/match.ts`, the same as CodeMirror's): text is literal (CodeMirror's default would read `\n` as a line break; the bar turns that off); without "match case" letters match in either case, accented ones included; accents always count (`acao` does not find `ação`, unlike the quick switcher); "whole word" is CodeMirror's rule, with letters, digits and `_` of any script as word characters; a regular expression is JavaScript's with the `u` and `m` flags, may cross line breaks, and its empty matches are skipped. The unit tests check that both searches find the same matches.
6. **The all-notes search reads note texts only**, not names (the quick switcher finds names), and not files, the settings item or anything in the Trash, a note inside a deleted folder included.
7. **Results** come in path order (natural, case-insensitive, as the tree). Each line with a match is one result with every match on it marked; a line longer than `SEARCH_SNIPPET_LENGTH` (160) is cut around its first match, `SEARCH_SNIPPET_BEFORE` (40) characters before it, with an ellipsis on each cut side; a match running past its line end is marked to the end of the line. A note's header shows its name, its folder and its number of matches, and folds its lines.
8. **The cap counts matches** (`SEARCH_MAX_MATCHES`, 1,000), across notes, not lines or notes; the scan stops there, and the view says "Showing the first 1,000 matches. Add words to the search to narrow it."
9. **The worker opens the database for each search and closes it afterwards** (`readVault`): it keeps nothing between searches (PLAN 4.7) and never stands in the way of a schema upgrade. It reads `items` and `texts` with `getAll` in one read-only transaction. The page passes the database's name and version, so the worker does not import `channel.ts`.
10. **Streaming and cancelling.** The worker sends what it found after every `SEARCH_SLICE_MS` (25 ms) of scanning, then yields; a newer search or a cancel that arrived meanwhile stops it. The page drops results of a replaced search, and keeps the results on screen until the new search sends its first, so the list does not flicker while typing. In practice a 2.5 MB vault is scanned within one slice: the read dominates (see the budget below).
11. **Freshness.** Before a search typed or changed by the user, the open notes' pending edits are saved (`SaveRegistry.flushAll`). While the view shows, any change to the vault (`Session.index` replaced: an edit saved, a deletion, an import, a change from another device) runs the query again `SEARCH_REFRESH_MS` (1 s) later, without that flush, since the change was itself a write. The UI tests cover a search after an edit, an import, a deletion and a restore, and on B after a change synced from A.
12. **The search view replaces the tree** (PLAN 4.1). The sidebar's search button toggles it; Ctrl+Shift+F shows it, the sidebar too when hidden, and focuses its field with its text selected; words selected on one line become the query. Results follow a pause of `SEARCH_DEBOUNCE_MS` (150 ms); Enter searches at once; Escape goes back to the tree. The query and options stay for the session, not across reloads.
13. **Opening at a match.** A click opens the note in the focused pane (Ctrl+click in a new tab, as in the tree), selects the match, centres it and puts the focus in the text. The session keeps the match until the note's editor has registered (`Session.openAt`); if the text changed since the search read it, the range is kept inside the note.
14. **User Timing entries** (`tamandua-search-start`, `-first`, `-done`, the last with the worker's read and total times) mark each search, for the performance test; each search replaces the previous entries.

15. **Tab goes from the find field to the replace field** (Felipe at the M7 gate), then on to the option buttons, the arrows, the close button, Replace and Replace all. The bar's fields come first in the page's order and a grid puts each part in its place on screen, so the bar looks as before and every button is still reached with Tab.

### Search budget (PLAN 8), measured on 3 December 2026

The development machine (Fedora 45, Intel Core i7-12700H), Chromium from Playwright, through the search view (`tests/perf/search.spec.ts`): notes of about 5 KB written into the profile's IndexedDB, each query searched seven times, medians in ms (worst in brackets). "Done" runs from the start of a search to its last results painted; "read" is the worker's `getAll` of `items` and `texts`. The first results arrive with the last ones at both sizes: the scan fits in one slice.

| Vault                | Query                         | Done      | Read |
| -------------------- | ----------------------------- | --------- | ---- |
| 500 notes, 2.4 MB    | a word in one note in ten     | 51 (73)   | 39   |
| 500 notes            | a word once in every note     | 52 (75)   | 36   |
| 500 notes            | a word in no note             | 52 (55)   | 37   |
| 500 notes            | a word on every line (capped) | 48 (62)   | 39   |
| 5,000 notes, 23.7 MB | a word in one note in ten     | 303 (347) | 271  |
| 5,000 notes          | a word once in every note     | 291 (337) | 271  |
| 5,000 notes          | a word in no note             | 290 (303) | 274  |
| 5,000 notes          | a word on every line (capped) | 287 (301) | 276  |

Budget for 500 notes: first results within 150 ms and complete within 500 ms: met. 5,000 notes has no budget; at about 0.3 s, nearly all of it reading from IndexedDB, the simple design of PLAN 4.7 reaches well past the expected vault. Felipe's laptop in Brave is the reference (PLAN 8).

### Dependency added in M7

| Package | Version | Licence | Purpose | Ships |
| --- | --- | --- | --- | --- |
| @codemirror/search | 6.7.3 | MIT | Find and replace in the note: the query state, match marks, commands | yes: on the first screen, with the find bar |

First-screen JavaScript with all of M7: 214.7 KB of 300 KB (202.9 KB at M6); precache 2,349.8 KB of 5,120 KB. The search worker is its own file, loaded on the first search.

`npm audit --omit=dev`: 0 vulnerabilities. `npm audit` (development tools included): 19, as at M5; none ships.

### Copied from Obsidian, not verified against the screenshots

- The find bar across the top of the editor, with the count inside the field, arrows, a close button and the replace row under it.
- The option buttons "Aa", "ab" and ".*" (their look follows VS Code's; Obsidian's bar has fewer).
- The search view: the field, the options, a summary line, results grouped under each note's name with its match count, foldable, each line with its matches in bold on the highlight colour.

## M8: appearance and settings

### Decisions

1. **Five sections in Settings**: Appearance, Editor, Files, Data, Sync. The sidebar's gear and Ctrl+, open Appearance; "Export now" on the reminder and "Import here" in the tree open Data. The dialog keeps one height (at most 620 px) and its section scrolls, so switching sections does not move it.
2. **Where the settings of PLAN 4.13 live.** Editor: the mode of new tabs and "Always open notes in a new tab". Files: "Show all files", where pasted images go, and a Trash group with "Confirm before deleting forever" and the days items stay. Data: "Remind me to export after", under the export it is about. The device name stays in Sync, beside the key, since only sync uses it. The week chip comes with the calendar in M9.
3. **Every choice applies before it is saved.** `SettingsStore.update` now hands the change to its listeners first, then writes the settings item; before M8 it wrote first. A failed write is logged (`settings-save-failed`, the error's name only) and the snackbar says the settings apply until a reload; nothing is swallowed. `Session.changeSettings` is the one way components change a setting.
4. **Sliders save on every step.** Font size (10 to 32 px, 1 px steps) and line height (1.2 to 2.0, 0.1 steps, shown with one decimal) save as they move. Writing the settings item makes no snapshot, and uploads coalesce under the schedule of PLAN 5.8, so a drag costs a few small local writes and one upload.
5. **The font list shows each font in itself**: its name and a sample line, "Ação, coração e pão: the quick brown fox jumps over the lazy dog.", so the accents of Portuguese show too. The fonts are registered while Appearance shows; their files come from the precache, offline included.
6. **Font files**: the `wght` axis of each font, Latin and Latin Extended, upright and italic, as for Inter. Literata and Merriweather also ship optical-size (and, for Merriweather, width) axes; they are not used, which keeps their four files at 188 KB and 343 KB. Serif fonts fall back to Georgia, then any serif; sans-serif ones to the system font.
7. **The fonts' budget is checked.** `npm run check:size` adds every precached `.woff2` file and fails above 3 MB (PLAN 4.9): 1,022 KB in 20 files with M8. KaTeX's fonts will count there from M10.
8. **No font name outside `fonts.ts`** is a unit test (`tests/unit/fonts.test.ts`): it reads every file of `src/`, `public/`, `index.html` and `vite.config.ts` for the label and family name of every shipped font, comments included, and requires every CSS `font-family` to take a `--font-*` variable. It found two: a comment in `livePreview/theme.ts` and the probe page's own monospace stack; both changed.
9. **A font id from a newer version** marks no choice in the list; a line under the heading says a newer version chose a font this version lacks. The notes show in Inter, and the saved value is kept when any other setting changes (PLAN 4.9). An unknown theme id draws as Tamanduá Light, which the list then marks; it too is kept until a theme is chosen.
10. **The theme choice is two cards**, each a small picture of the theme in its own colours (paper, panel, gold line, heading and highlight), taken from `themes.ts`. The radio inside is hidden; the card shows the focus ring, and the arrow keys move between the two.
11. **The installed window's title bar follows the theme**: `applyAppearance` sets `<meta name="theme-color">` to the theme's panel colour. The manifest and the splash before the first script stay Tamanduá Light's: the settings live in IndexedDB (no `localStorage`, PLAN 5.4), which only a script can read, so a Solarized start shows Tamanduá's cream for a moment.
12. **Colours only in `themes.ts`, now tested** (`tests/unit/themes.test.ts`): seven rules had the dark green or black written into them (dialog backdrops, the quick switcher's backdrop, shadows of menus, the snackbar and the chip's details). They now mix `--dark` with transparency (`color-mix`), so they follow the theme. The test also checks that both themes set every variable.
13. **Radios, checkboxes and sliders** take `--dark` (`accent-color`) everywhere, as checkboxes already did; the browser's blue is gone.
14. **The font-size keys** (PLAN 4.12): Alt+= and Alt+- step by `FONT_SIZE_STEP` (1 px) and stop at 10 and 32 px; Alt+0 goes back to 16 px. They are matched by physical key, so they work on a Portuguese layout (where those keys print « and '), never on AltGr, and they also run while a dialog is open, so the Settings dialog shows its slider move. Ctrl+= and Ctrl+- stay the browser's zoom.
15. **The days fields** (Trash 7 to 365, reminder 1 to 90) save a whole number within the range when the field is left or Enter is pressed; anything else puts the saved value back. "Never remind me" stores 0 and greys the field; unticking it sets 7 days again.

### Dependencies added in M8

| Package | Version | Licence | Purpose | Ships |
| --- | --- | --- | --- | --- |
| @fontsource-variable/atkinson-hyperlegible-next | 5.3.0 | OFL-1.1 | Font for notes (PLAN 4.9) | yes: 4 files, 108 KB, loaded when chosen |
| @fontsource-variable/literata | 5.3.0 | OFL-1.1 | Font for notes (PLAN 4.9) | yes: 4 files, 188 KB, loaded when chosen |
| @fontsource-variable/merriweather | 5.3.0 | OFL-1.1 | Font for notes (PLAN 4.9) | yes: 4 files, 343 KB, loaded when chosen |

All fonts: 1,022 KB of 3,072 KB. First-screen JavaScript: 215.2 KB of 300 KB (214.7 KB at M7); precache: 2,991 KB of 5,120 KB (2,350 KB at M7), the difference being the three fonts.

`npm audit --omit=dev`: 0 vulnerabilities. `npm audit` (development tools included): 19, as at M7; none ships.

### Copied from Obsidian, not verified against the screenshots

- The Settings dialog's layout: sections listed on the left, one section's settings on the right, each setting with a short explanation under its name.
- The font size and line height as sliders with their value beside them.
- A theme picker that shows each theme rather than only its name (Obsidian's community themes do; its own picker is a list).

## M9: calendar

### Decisions

1. **The Calendar tab is a tab like the others**, with the item id `calendar` (`CALENDAR_ID` in `workspace/model.ts`). Item ids are 20 characters, so it can never be a note's. It is saved with the workspace and comes back after a reload, can move to the other pane by its menu or by dragging, and closes like any tab. At most one is open: opening the calendar again focuses it, in whichever pane it is. Its menu offers only the pane move and Close; History, "Download as .md", Ctrl+E, Ctrl+F and Ctrl+H do nothing on it.
2. **A note never replaces the Calendar.** Opening a note (tree, quick switcher, search result) while the Calendar is the focused pane's current tab opens it in a new tab beside it, as if Ctrl+click. Otherwise a click on a note would make the calendar vanish. The tree keeps its selection while the Calendar shows, since the Calendar has no row.
3. **Opening the calendar always shows the current year** (PLAN 4.8): the sidebar button, the week chip and Alt+C set the shown year to today's calendar year, also when the tab was open on another year. The year switcher, previous and next, keeps going from there; "Today" appears beside it when another year shows. It stops at the years 1 and 9999 (`CALENDAR_YEARS`).
4. **The summary line** reads "Today is in week 47 of 2026.", in our own words; the week and the year are the ISO ones, so on 29 December 2025 it says week 1 of 2026. The footer reads "2026 is not a leap year and has 53 weeks. It starts on a Thursday and ends on a Thursday."
5. **Date logic** (`calendar/weeks.ts`) works on day numbers (days since 1 January 1970, in UTC), set through `setUTCFullYear`, never `Date.UTC`, which reads the years 0 to 99 as 1900 to 1999. The unit test checks every day from 1900 to 2100 against the ordinal-date formula of ISO 8601, computed without `Date`, and runs in five time zones.
6. **Today's date** is the only local time the calendar reads (`calendar/clock.ts`). The session's `Today` (`calendar/today.svelte.ts`) sets a timer for 500 ms after the next local midnight (`MIDNIGHT_MARGIN_MS`), and reads the date again whenever the window gains focus or the page becomes visible, because a timer does not run while the computer sleeps. The timer is set again after every read. A day with a daylight-saving change is 23 or 25 hours long; the local-time `Date` used for the timer accounts for it.
7. **The week chip** reads "WN 47", two digits like the calendar's week numbers ("WN 07"), and sits at the right end of the status bar, after the sync chip and the word count. Its tooltip names the week and year and the shortcut. Its setting, "Week chip in the status bar" (PLAN 4.13, on, synced), is in Settings → Appearance, under "Readable line width".
8. **The look follows the reference, in the theme's colours**, with Felipe's changes at the gate: month titles bold and upright (not italic), right-aligned; a `--dark` header row with `--on-dark` text; week numbers bold in `--text-muted`; the month's own days at 14 px in a medium weight; every other week's row on a light band, half `--panel` and half `--paper` (`color-mix`); the current week's row in gold with bold `--dark` text; year links underlined in gold, the shown year bold in `--accent-text`. The seven day columns share the width equally (`table-layout: fixed`).
9. **Four month blocks a row at most**, then three, two or one: the grid's columns are `minmax(max(220px, (100% - 3 gaps) / 4), 1fr)`, so a block is never under 220 px and a row never holds a fifth.
10. **The calendar's code loads on demand** (PLAN 8): `EditorPane` imports `Calendar.svelte` the first time a Calendar tab shows; it is 3.8 KB and precached, so it opens offline. A failed load is logged (`calendar-load-failed`, the error's name) and the tab says so. The week chip's date logic is in the first screen, since the chip is.
11. **Alt+C** opens the calendar from anywhere but a dialog. It is matched by letter, so it works on any layout; Ctrl+Alt+C (AltGr on Windows) and Alt+Shift+C are not it. While a field is being typed in (a rename), the field keeps the keys, as for every shortcut.
12. **The sidebar's gear now opens Settings on Appearance**, as M8 decision 1 says; it opened Data since M2, which M8 missed.

First-screen JavaScript: 220.7 KB of 300 KB (215.2 KB at M8): the week chip and its date logic, the calendar's texts and the on-demand loader. Precache: 3,016 KB of 5,120 KB. No dependency added.

A test that splits the view and reloads at once now waits for the workspace's save first. A layout change made less than a second (`WORKSPACE_SAVE_DELAY_MS`) before a reload can be lost, as since M6: the save on `pagehide` does not always finish before the page goes. `npm audit --omit=dev`: 0 vulnerabilities; `npm audit`: 19, as at M8, none shipped.

### Deviation from the plan

- **The neighbouring months' days are fainter than PLAN 4.9's contrast rule allows**, at Felipe's request at the M9 gate: "the goal is to show that they don't belong to that specific month". He accepted skipping the rule here. They take a new theme variable, `--text-faint`, used only there: in Tamanduá Light muted green with 60% paper, `#B5BCB6`, 1.8:1 on paper and 1.7:1 on the striped rows (the rule asks 4.5:1); in Solarized Light base1 with 50% base3, `#C8CCC2`, 1.5:1. These days are context: the same dates show at full strength in their own month. A unit test keeps the colour lighter than muted text and at least 1.6:1 (Tamanduá) or 1.3:1 (Solarized) on paper and on the stripes.

### Not taken from the reference

- The site's name as a title, its sentence wording, its magenta, the German link and the credits.
- Its underlined current year: here the shown year is bold gold, not a link, since it is where you are.

## M10: math, text colour and PDF

### Decisions

1. **KaTeX lives in `src/lib/math/katex.ts`**, shared by live preview and the print page, with one set of options: `throwOnError` (so a bad formula is caught and shown, never half-drawn), `trust: false` (no `\href`, `\url`, `\includegraphics`), `strict: 'ignore'`, HTML and MathML output, `maxSize` 50 em and `maxExpand` 1,000 (`MATH_MAX_SIZE_EM`, `MATH_MAX_EXPAND`), so a mistyped `\rule` or a recursive `\def` cannot freeze the editor.
2. **KaTeX loads the first time a formula is drawn** (PLAN 4.10, 8): its JavaScript (76.9 KB gzipped) and stylesheet come by dynamic import and are precached. Until they arrive a formula shows as its source, dimmed; then every editor redraws (`katexReady`). If loading fails, the failure is logged (`math-load-failed`, the error's name) and formulas stay as source.
3. **Only KaTeX's `.woff2` fonts ship.** A small Vite plugin (`katexWoff2Only`) removes the `.woff` and `.ttf` sources from KaTeX's CSS and fails the build if any remain; every browser the app supports reads `.woff2`. Vite inlined the smallest font (3.6 KB) as a `data:` URL, which the CSP (`font-src 'self'`) blocks, so fonts are never inlined (`assetsInlineLimit`), and `check:size` now fails on a font inlined in any precached CSS. KaTeX's 20 files: 254 KB.
4. **A formula KaTeX cannot read** shows its source, delimiters included, in `--danger`, with KaTeX's message as the tooltip; the same in the PDF. Any other error from KaTeX is logged (`math-render-failed`) and shown the same way.
5. **Inline math over a line break stays source** in live preview: a view-plugin decoration cannot replace a line break. It still reads as math (the parser and the PDF draw it).
6. **A block formula in a list item or a quote**: untouched and alone on its lines, it is replaced by the drawn formula; when its first line starts with a list or quote marker, the source stays and the formula is drawn below. Quote markers on its lines are dropped before KaTeX reads it (`blockMathTex`), and an unclosed block ends where its list item or quote ends, as a code fence does. Both readers agree (parity case `math-block-containers`).
7. **The colour span may cross a soft line break** in a paragraph, as other inline styles do. Whatever is drawn inside it (bold, a link, a formula) takes its colour (`.cm-lp-color *`).
8. **The colour tool** (`editor/color.ts`) works line by line: on each line it colours the selected part after the line's own syntax (quote, list and task markers, heading hashes); skips blank lines and blocks where a span would be text (code, block math, front matter, HTML blocks, rules, link definitions, setext underlines); in a table, colours only a part within one cell. A part that cuts a code span, formula, link, image, autolink, escape or another colour span grows to take all of it; one that cuts bold, italic, strike or highlight takes the whole element unless it lies inside its text. Spans inside the part are removed, so colours never nest: a new colour replaces the old one. One change, one undo step; the selection follows.
9. **The palette** is the app's own panel under the tab bar's colour button (right-aligned): eight round swatches in one row, the custom field with its preview swatch and Apply, then "Remove colour". Opened by Alt+T, the first swatch takes the focus and shows its ring at once: Chromium does not count Alt+T as keyboard use for `:focus-visible`. Alt+T with nothing selected does nothing (the browser's use of it is still cancelled). A selection with nothing that can be coloured (only a code block, say) shows a notice.
10. **The print renderer uses no markdown-it plugin.** Each rule of ours (highlight, inline and block math, the colour span, footnote references and definitions, task items, front matter) copies the algorithm of the editor's parser extension, 20 to 60 lines each; keeping the two in step by copying is surer than auditing a plugin's rules against the parity list. Footnotes print where they stand with their own labels, as the editor shows them, not gathered and renumbered at the end as markdown-it-footnote does.
11. **Bare links in the PDF are the editor's**: a scheme, `www.`, or an e-mail address; never a bare `example.org` (linkify-it's fuzzy links, filtered to `www.`). Link and image paths are kept as written (`normalizeLink` is the identity; `validateLink` still refuses `javascript:` and the like), so an image's path is looked up in the vault exactly as live preview looks it up.
12. **The parity list** (`tests/fixtures/parity/`, 24 cases): each case's reading lists runs of text with their styles, block by block (`README.md` there). The readings were written from the editor's parser and then read line by line against PLAN 4.2, 4.10 and 4.14 before being kept; the print renderer matched 21 of 24 on the first run, and the three differences (bare `www.` links, e-mail links, white space at a soft break) were fixed in the renderer or the reader.
13. **The printed page**: Tamanduá Light's colours on the container, whatever the app's theme; the note font at 11 pt (`PRINT_FONT_SIZE_PT`); the screen's sizes for headings, code and tables. The paper is left white, not cream; code blocks, table headers, inline code and highlights keep their backgrounds (`print-color-adjust: exact`). Code wraps; table rows, images and block formulas are not split across pages. Task boxes are drawn, done items dimmed.
14. **Images on paper** stand in the line, like the link in the text (an image alone in its paragraph is alone on its line), scaled down to the page's width. A missing image or one from the internet prints as a small dashed label with live preview's own text; one not yet on this device says so.
15. **The print flow**: the text is the saved note's, after pending edits are saved. The page is laid out off screen first, so its fonts load; the dialog opens when fonts and images are ready, or after 10 s (`PRINT_WAIT_MS`). The document title is the note's name while the dialog is open, so "Save as PDF" proposes it as the file name. `afterprint` removes the container, revokes the image URLs and restores the title. A second Ctrl+P while one is being prepared does nothing. The keyboard focus returns to the note. A failure is logged (`print-failed`) and shown.
16. **Ctrl+P is always the app's.** With no note in the focused pane (the Calendar, an empty pane) it does nothing, and the browser's dialog does not open either. Printing from the browser's own menu prints the window as it is; the app does not intercept it.
17. **The print code loads on first use**: markdown-it, highlight.js (its 36 common languages) and the renderer are one chunk of 95.5 KB gzipped, with 1.4 KB of CSS; both are precached.
18. **Two entries on the origins allowlist** (`scripts/check-origins.ts`, PLAN 5.9 rule 4), both in the print chunk and never fetched: highlight.js's documentation links on GitHub, printed in its console warnings, and the template `http://${…}` with which markdown-it and linkify-it turn a `www.` address written in the note into a link's address.

### Dependencies added in M10

| Package | Version | Licence | Purpose | Ships |
| --- | --- | --- | --- | --- |
| katex | 0.19.1 | MIT | Math in live preview and the PDF (4.10) | yes, on demand: 76.9 KB JS, 3.6 KB CSS, 254 KB fonts |
| markdown-it | 15.0.3 | MIT | The print renderer (4.11) | yes, on demand, in the print chunk |
| highlight.js | 11.12.0 | BSD-3-Clause | Code colours in the PDF (4.11) | yes, on demand, in the print chunk |

markdown-it brings linkify-it 6.1.0, mdurl 2.1.0, uc.micro 3.0.0, punycode.js 2.3.1 (MIT) and entities 8.1.0 (BSD-2-Clause), all in the print chunk; argparse (markdown-it's command line) and commander (KaTeX's) do not ship.

First-screen JavaScript: 224.4 KB of 300 KB (220.7 KB at M9): the math widgets, the colour tool and palette. Precache: 3,818 KB of 5,120 KB (188 files). Fonts: 1,276 KB of 3,072 KB (40 files). `npm audit --omit=dev`: 0 vulnerabilities; `npm audit`: 19, as at M9, none shipped.

### Deviation from the plan

- **A tall inline formula changes its line's height when revealed** (PLAN 6.1 rule 3 allows this only for images, tables and block math). KaTeX draws `$\frac{1}{2}$` taller than a line of text; shrinking it to fit would make it unreadable, and keeping its height while showing the source would leave a gap. Most inline formulas (`$x^2$`) fit the line and do not move it. Felipe accepted it at the M10 gate (5 December 2026).

### Copied from Obsidian, not verified against the screenshots

- A `$` that opens or closes a formula only next to a non-space, so prices stay text (PLAN 4.10).
- The colour span's shape, which Obsidian displays as coloured text (PLAN 4.14).
- Export to PDF through the system's print dialog, with the note's name as the title.

## Addendum 1, M10a: references and spikes

Entries for `PLAN-ADDENDUM-1.md` start with "A1" (its section 3). Since 6 December 2026 the addendum is folded into `PLAN.md` and kept as `docs/plan/addendum-1.md`, whose first lines map its sections to `PLAN.md`'s.

### Decisions

1. **A1 spike 5.2: backgrounds inside notes are translucent; no layer is needed.** On the scratch branch `spike-m10a-backgrounds` (commit 6c5fd0b, pushed for the record, never to be merged), code blocks, inline code and source-mode code took a new variable, `--panel-note`, and `--highlight` became translucent: in Tamanduá Light `#D4AD63` at 25% and the gold `#E0A43A` at 40%; in Solarized Light `#C1BEAB` at 25% (which gives its `#eee8d5` over `#fdf6e3`) and the gold at 40% (its `#F1D59F`). A selection from a paragraph with a highlight and inline code into the middle of a code block, in the kitchen-sink note, then shows everywhere, in both themes (`docs/screenshots/m10a/m10a-spike-{before,after}-{tamandua,solarized}.png`). Pixels sampled from the screenshots:

   | Where | Before (opaque) | After (translucent) |
   | --- | --- | --- |
   | Tamanduá Light, code block, not selected | `#f2e6cf` | `#f2e5cf` (one unit off, from the 8-bit alpha `0x40`) |
   | Tamanduá Light, code block, selected | `#f2e6cf` (selection hidden) | `#eacf9e` |
   | Tamanduá Light, inline code, selected | `#f2e6cf` (selection hidden) | `#eacf9e` |
   | Tamanduá Light, highlight, selected | `#f1d7a9` (selection hidden) | `#ebc582` |
   | Solarized Light, code block, not selected | `#eee8d5` | `#ede8d5` |
   | Solarized Light, code block, selected | `#eee8d5` (selection hidden) | `#e6d2a9` |

   Unselected backgrounds stay within one unit per channel of today's colours, as addendum 6.1 asks, so the method of 6.1 stands and no background needs CodeMirror's `layer` (which `@codemirror/view` 6.43.15 exports, with `above: false` for layers below the text). The cause is confirmed in the same version: `drawSelection` draws its layer with `above: false`, and an opaque line or mark background inside `.cm-content` paints over it. Solarized's selected code looks greyer than Tamanduá's (`#e6d2a9`), because its tint is grey; M10b may pick a warmer tint with the same composite if Felipe prefers.

2. **A1 spike 5.3: how the next app takes files.** The next channel's manifest (and the emulator build's, which is next) declares `file_handlers` for `text/markdown`, `.md` and `.markdown`, with the action `/?probe=files`, and `launch_handler: {client_mode: ['focus-existing', 'auto']}`. The action leads to the probe page, which takes no lock, so a second window cannot disturb the open one. `focus-existing` is what M10f would want: the open window receives the files without reloading; `auto` follows for a browser that does not know it. To see whether Brave honours it, the consumer of `launchQueue` is installed in every page of the next app, not only the probe page (`LaunchProbe.svelte`, loaded by `App.svelte`): the card it shows says whether the window was opened for the file or was already open. Stable builds have neither the manifest entries nor the code (the probe stub of `vite.config.ts` now also covers `LaunchProbe.svelte`; checked on a stable build: no `file_handlers`, no `launchQueue` in `dist/`). TypeScript 6.0.3's DOM types have no `launchQueue`, so `probe/launch.ts` declares the few shapes it reads. Names and text appear only on screen; an error shows only its name, never its message, which could hold a path. M10f builds on this or removes all of it (addendum 10).

   **Felipe's results, 5 December 2026** (`docs/reference/open_md.png`, `open_md_windows.png`). On both systems "Tamanduá (next)" is listed under "Open with", the file arrives, and its whole text is read: on Fedora `PLAN.md`, 221,455 bytes, 0.0 s after its window opened; on Windows a 230-byte file, after 0.5 s. With the app closed, Brave opens a window at the handler's address, the probe page. On Fedora a second file arrived 11.6 s later in that same window, without a new one: `focus-existing` is honoured there. (Its card says "opened for the file" for both, because the probe decides that once per window, from the address the window opened at.) Felipe expected the file to open as a note, which only M10f does; the probe only reports. Still to learn from Felipe: the wording of a permission prompt, if one appeared, and whether a card appeared over the notes when the app was already open on a note.

3. **A1 5.5: the colours of 6.3 and 7.1 checked.** Computed in `docs/reference/addendum-1-swatches.html` (screenshot `docs/screenshots/m10a/m10a-swatches.png`) and by a script, WCAG 2 ratios, Tamanduá Light: callout body text 10.0:1 to 10.4:1 and titles 5.4:1 to 10.3:1 on their backgrounds; selected, body 8.1:1 to 8.4:1 and titles 4.3:1 to 8.1:1. All as the addendum says. Checked text `#778680` (the icon's dark green with 40% paper) reaches 3.6:1 on the page, 3.1:1 on code and 3.1:1 to 3.3:1 on callouts. **One conflict:** on a highlight (`#F1D7A9`) it reaches only 2.7:1, and 6.3 asks the contrast test for 3:1 on every translucent background, highlights included. A question for Felipe at the gate. Solarized Light's callouts are softer, titles 2.3:1 to 3.7:1 on their tints, as Solarized is by design; it is outside the contrast test (7.1). Text on selected code and highlights (6.1), Tamanduá Light: body at least 7.5:1, muted, gold and red at least 3.9:1.

   **Felipe, at the gate:** the 2.7:1 of checked text on a highlight is accepted (he plans to change Solarized Light later). So the contrast test of 6.3 checks `#778680` at 3:1 on the page, code and callout backgrounds, and leaves out highlights.

4. **A1 9.1 and 9.2: the menus Felipe approved at the gate** (his answers at the end of `docs/reference/addendum-1.md`). They replace the defaults of addendum 9.1 and 9.2.
   - **The right-click menu in a note:** Format ▸, Paragraph ▸, Insert ▸; a separator; Delete checked items; and, only inside a table, the table items of `Table_menu_1.png`, directly in this menu, not under a "Table ▸". No Cut, Copy, Paste, Paste as plain text or Select all: the clipboard part of 9.1 is not built. Ctrl+X, Ctrl+C and Ctrl+V stay, and so does Shift+right-click for the browser's menu.
   - **Format ▸** Bold, Italic, Strikethrough, Highlight ▸ (item 6), Inline code, Inline math, Text colour…, Clear formatting. Comment is left out (`%%` is not supported).
   - **Paragraph ▸** Bullet list, Numbered list, Task list; Heading 1, Heading 2, Heading 3, Body; Quote, in the image's order, with a tick on the type of the cursor's line. Headings 4 to 6 are not in the menu; they are still typed, drawn and printed.
   - **Insert ▸** Link, Footnote, Table, Callout ▸ (Note, Warning, Quote), Horizontal rule, Code block, Math block. Link runs the existing Ctrl+K command.
   - **Table items:** Row ▸ (Add row before, Add row after, Move up, Move down, Duplicate, Delete) and Column ▸ (Add before, Add after, Move left, Move right, Align left, Align centre, Align right, Duplicate, Delete) as in the images, Sort by column ▸ (A to Z, Z to A), and Delete table. No "Align: None".
   - **Icons:** menu items carry icons, Lucide's shapes (ISC licence) copied into `Icon.svelte` and listed in `THIRD_PARTY_LICENSES.md`. No new dependency.

5. **A1 7.1: three callout families, no icons.** Felipe's changes at the gate:
   - The families are **Note**, **Warning** (warning, caution, attention, question, help, faq) and **Quote** (quote, cite, example). The Danger family and the tip type are removed from the code; Note takes note and every other type, known to Obsidian or not, so a `> [!danger]` or `> [!tip]` from Obsidian is drawn as a Note titled "Danger" or "Tip". Insert ▸ Callout offers only the three.
   - **No icon.** Off the cursor's line, `[!type]` (with any `+` or `-`) is hidden and nothing takes its place; the title row is the bold title alone. Section 7.1's icon mapping and the print's icon are dropped.
   - **Note in Tamanduá Light takes Solarized's scheme:** bar, title and tint in blue `#268bd2`, the tint at 10%, which composites to `#E7EEF0` over the page. Body text stays `--text`. The swatches show it (`docs/screenshots/m10a/m10a-swatches.png`). That title would reach only 3.1:1 on its tint and 2.5:1 selected, against 5.3:1 and 4.5:1 in 7.1, so the swatches also showed a darker blue title; **Felipe chose it:** the title is `#1A6699` (5.2:1, 4.1:1 selected), while the bar and the tint keep `#268bd2`. Solarized Light keeps `#268bd2` for all three.
   - Warning and Quote keep the values of 7.1.

6. **A1 9.1: Highlight ▸ chooses the highlight's colour (Felipe's answer 2).** Markdown's `==text==` has one colour, gold. Felipe added green, yellow and red, in Tamanduá's style. They are stored like the text colour of PLAN 4.14: one more fixed HTML pattern, `<mark style="background:#rrggbb">text</mark>`, recognised in exactly that shape (six-digit hex, the same validation), drawn by a decoration, printed by a markdown-it rule, and shown by Obsidian as a coloured highlight. The submenu holds Gold (writes `==text==`), Green, Yellow, Red and Remove highlight; applying one replaces any other highlight on the selection. The stored value is the colour as it looks over Tamanduá Light's page; the editor draws the translucent form below (6.1), so selections show through:

   | Colour | Translucent form | Stored (over the page) | Body text | Muted | Body, selected |
   | ------ | ---------------- | ---------------------- | --------- | ----- | -------------- |
   | Gold   | `#E0A43A` at 40% | `==text==`, `#F1D7A9`  | 8.8:1     | 4.8:1 | 7.5:1          |
   | Green  | `#6B9A5B` at 25% | `#D8E1CD`              | 9.1:1     | 5.0:1 | 7.4:1          |
   | Yellow | `#E8C93A` at 40% | `#F4E6A9`              | 9.8:1     | 5.4:1 | 8.4:1          |
   | Red    | `#D06A50` at 22% | `#F2DACF`              | 9.1:1     | 5.0:1 | 7.4:1          |

   Every text colour of the contrast test keeps 4.5:1 on all four (lowest: gold text on green, 4.7:1). A `<mark>` holding another six-digit colour, written elsewhere, is drawn in that colour at 40%. Built in M10e with the menu. Swatches: `docs/screenshots/m10a/m10a-swatches.png`.

7. **The line under the sidebar's buttons meets the tab bar's** (Felipe's `misalignment.png`). The row of buttons was 43 px high with its line and the tab bar 41 px. The row is now at least 40 px plus its line, with the buttons centred, the tab bar's height. A narrow sidebar (180 px) still wraps the buttons onto a second row; M10d's collapse button (8.3) changes that row anyway. A UI test compares the two lines.

8. **The tab bar takes the sidebar's colour** (Felipe, at the gate), `--sidebar` instead of PLAN 4.9's `--panel`: `#F8F1E5` in Tamanduá Light; Solarized Light's two are the same. The active tab keeps `--paper` and its gold line. The status bar, code and the manifest's `theme_color` (the installed window's title bar) keep `--panel`.

9. **Translucency stays** (addendum 6.1). Felipe asked whether it slows the app; the answer at the gate: the browser blends these colours when it paints, at no measurable cost, and the other fixes (a separate layer, or restyling selected text) do more work on every change. M10b's typing budget measures it. Felipe: keep it.

10. **M10f is built** (Felipe, at the gate): spike 5.3 passed on Fedora and Windows. "Opened files" is an ordinary folder inside the vault, synced like any other, which Felipe may rename, move or empty. The `.md` files' icon in the manifest's `file_handlers` comes from `docs/reference/tamandua-file-note-small.svg` (Felipe's choice), rendered to PNG by `npm run icons` if Brave needs PNG; whether Fedora and Windows show it is checked in M10f.

### Gate

Felipe accepted M10a on 5 December 2026: the menus, the colours, the selection spike, the file-opening runs on Fedora and Windows, the aligned sidebar line and the tab bar's colour (MANUAL_TESTS M10a, all ticked). For F-M10a-G he gave no details beyond "accepted", so the wording of a permission prompt, if Brave shows one, is still unrecorded; M10f's gate asks again.

## Addendum 1, M10b: the editor's look

### Decisions

1. **A1 6.1: two translucent theme variables, used only inside notes.** `--panel-note` and `--highlight-note`, as `#RRGGBBAA` (Tamanduá Light `#D4AD6340` and `#E0A43A66`, Solarized Light `#C1BEAB40` and `#E0A43A66`), draw code blocks, inline code, source-mode code, rendered table headers, `==highlights==` and search matches. `--panel` and `--highlight` keep their opaque values for everything outside notes and for print, whose paper is white. Front matter and a table's source draw no background, so nothing changes there. A UI test reproduces `highlighted_block_code.png`: with the old opaque backgrounds, the selected code block's pixels stay `#F2E6CF` (and the test fails); now they are the translucent panel over the selection, `#EACF9E`, in both themes, and likewise for inline code and a highlight.
2. **A1 6.2: the list offset and the task gap are CSS variables of the live-preview theme** (`--list-offset: 1em`, `--task-gap: 0.35em`, on `.cm-line`, from constants in `livePreview/theme.ts`), not entries of `themes.ts`, which holds colours only. Measured before the change: a bullet's text 1.2em right of a paragraph's, a number's 1.8em, and 1.4em from a checkbox to its text (the box was three code columns wide). Now 2.2em, 2.8em and 0.35em, at 16 px and 24 px, inside quotes too. A drawn checkbox's box is 1em wide and stands where a bullet's box would. With the cursor on a task's markers, the raw `- [ ] ` shows in code columns, so the text moves right while they are revealed, as it did before (by more now: 3.6em against 1.35em); lines keep their height.
3. **A1 6.3: checked tasks.** `--text-done` (`#778680`, Solarized `#93a1a1`) on the task's own text; bold and links take it (`color: inherit` inside `.cm-lp-task-done`); user colours keep theirs through their own inline style; code and highlights keep their backgrounds. The setting is applied as one root variable, `--done-decoration` (`line-through` or `none`), read by the editor and by print. In print a checked item's own text is wrapped in `<span class="task-text done">`, so its colour and strike stop at nested items (on the `li`, a strike would cross them and could not be undone by a child). Print lists also move 1em in (`padding-left` 2.6em); print already had a 0.35em gap after its box.
4. **The new setting and older versions.** `strikeCheckedItems` is a new key of the synced settings item, off by default. v0.6.0's `parseSettings` is this one without the key (checked with `git diff v0.6.0`), and it keeps unknown keys and writes them back (the PLAN 5.5 test), so an older installed version leaves the setting as it found it. A unit test covers the default and a rewrite; the appearance sync test now also checks that the setting reaches the other device.
5. **Parity of the setting.** The strike-through changes no reading: it applies exactly where `task-done` applies, through the same class in both. The new parity case pins that extent (styles inside, nested items outside); the UI test checks the strike in the editor and in the print page.

### Typing budget (PLAN 8), measured on 5 December 2026

The 10,000-line note, live preview, 150 key presses per place, as on 2 December. Work p95 9.3 ms at the start, 9.7 ms in the middle and 11.3 ms at the end (latency p95 17.7, 18.2 and 17.5 ms): unchanged, within the 16 ms budget.

### Gate

Accepted by Felipe on 5 December 2026: "All tests passed", on Fedora and in the installed window on Windows (MANUAL_TESTS M10b, all ticked), and tagged `m10b`. One change asked for at the gate: "Don't make the selected area occupy the whole width of the line, only the part with content." It is the first task of M10c (DECISIONS "Addendum 1, M10c").

## Addendum 1, M10c: new things inside notes

### Decisions

1. **The selection covers each line's text (Felipe at the M10b gate).** CodeMirror's own selection layer draws whole-width bands between the first and last line; it is hidden (`display: none` on `.cm-selectionLayer`, its cursor layer kept) and `editor/selection.ts` draws a layer of its own with the same class on each rectangle (`cm-selectionBackground`), so every theme rule still applies. For each visible line, the selected part's rectangles are grouped into rows; each row reaches from the line's start, or the selection's, to the end of its text, plus a strip 0.3em wide where the selection crosses the line break, which is also all an empty line shows. Rows that follow each other meet with no gap. Block widgets (a table, a formula, an image) keep their whole box. Redrawn on a document, selection or viewport change only: about 0.2 ms more per redraw in the 10,000-line note.
2. **A1 7.1: callout boxes are CodeMirror block wrappers, not line decorations.** Section 7.1 asks for line decorations with padding and rounded corners on the first and last line; a block wrapper (`@codemirror/view` 6.43, `EditorView.blockWrappers`) puts every line of the callout and every block widget among them in one `<div class="cm-lp-callout cm-lp-callout-note">`, so a table or a formula inside sits inside the box, and a nested callout is a box inside the box, with no arithmetic on padding. The wrapper ends at the end of the callout's last line: CodeMirror 6.43 keeps a wrapper open for a block that starts at its `to` (its documentation says otherwise), so an end one character later would take in the next line. The boxes live in a state field that, after an edit, looks again only at the top-level blocks around the edited lines, one line more on each side; a unit test checks it against a full build over eleven edits, splits and joins included.
3. **One reader for the callout header, shared by the editor and print.** `parseCalloutHeader` (`livePreview/callouts.ts`) reads `[!type]`, a `+` or `-`, and the title from the first line's text; `detectCallout` applies it to the syntax tree, and the print's markdown-it rule applies it to the first text token of a quote's first paragraph. Other syntax is copied into print as separate rules (PLAN 4.10); sharing this one keeps the two from drifting, and the parity cases compare the result. An escaped `\[!NOTE]` reaches the print rule as a `text_special` token, so it stays a quote, as in the editor.
4. **What a callout shows.** As decided at the M10a gate (A1 item 5): three families, no icon. Off the cursor's line the `> [!type]` is hidden and the title row is the bold title alone, the type's name when none is written; on the cursor's line `> [!NOTE]` shows in muted text and the title stays bold in its colour, so the row keeps its height and the box does not move. A callout with only a title is its title row. The `>` before each line of a code block inside a quote is now hidden off the cursor's line, as on other quoted lines; before, it always showed.
5. **Quote bars stop at callouts.** A plain quote's bar is drawn on its own lines and not on the lines of a callout inside it, which draw their box instead. A lazy line after a callout belongs to it, as CommonMark and Obsidian read it.
6. **`insertCallout(state, family)`** (`editor/insertCallout.ts`) is ready for M10e's menu, tested but not yet reachable: the type is written in capitals, as Obsidian inserts it, and "Title" is selected. A selection that ends at the start of a line leaves that line out, as line commands do. Enter continues a callout with `> ` from its title and from its body, through the existing quote rule.
7. **A1 7.2: mhchem.** `math/katexChemistry.ts` imports `katex` and `katex/contrib/mhchem` (the installed 0.19.1 exports that path; the extension imports `../katex.mjs`, the same file `katex` resolves to) and is what `katex.ts` loads, so KaTeX and mhchem arrive in one lazy chunk, precached. A unit test checks that the module is `katex` itself and that plain `katex` knows `\ce` once it has loaded. mhchem adds 33.7 KB to the chunk, 8.4 KB gzipped; the first screen stays at 227.6 KB of 300.
8. **A1 7.3: one frame for wide tables and formulas.** `widgets/sideScroll.ts` puts the box that scrolls (`overflow-x: auto`, which it already had) in a frame whose `::before` and `::after` are 14 px shadows, shown by a class when columns are hidden on that side; a scroll listener and a `ResizeObserver` keep the classes right. The position is remembered by the table's or formula's content (up to 100 boxes), and put back when CodeMirror builds the widget again after the cursor showed a table's source. Table cells now wrap only between words: the editor's own wrapping (`overflow-wrap: anywhere`) broke words in the middle and squeezed a wide table into narrow columns, so nothing ever scrolled. In print, a table is at most the page's width and a word too long for its cell breaks.

### Deviations

- **Line decorations** (7.1, "Live preview"): a block wrapper instead; same look and behaviour, item 2.
- **Shared header reader** (7.1, "Print" names a markdown-it rule; PLAN 4.10 copies rules): the rule is a markdown-it rule, but it calls the editor's pure reader, item 3.

### Typing budget (PLAN 8), measured on 5 December 2026

The 10,000-line note, live preview, 150 key presses per place. Work p95: 9.3 ms at the start, 9.6 ms in the middle, 11.5 ms at the end. With 510 callouts (`PERF_CALLOUTS=1`): 10.0, 11.3 and 12.4 ms. Both are within the 16 ms budget. An earlier version that walked the whole tree for the boxes on every key press measured 16.9 ms in the middle of the callout note; item 2's update around the edit replaced it.

### Gate

Felipe on 5 December 2026: every check passed, on Fedora and on Windows (MANUAL_TESTS M10c), except one: "Chemistry inside a Callout prints both the rendered chemical formula and the `$$\ce{2H2 + O2 -> 2H2O}$$`. Outside the Callout it works as intended." It was the editor, not the PDF: since M10, a block formula after a quote's `>` keeps its source line, with the formula drawn below, so that a plain quote's bar goes on along that line. In a callout the box is a block wrapper that goes on around block widgets, as it already did around a table, so there the formula now replaces its lines when the cursor is away, like a formula at the start of a line (`blockMathReplaced` in `livePreview/blocks.ts`). Plain quotes and list items are unchanged. Golden cases and a UI test, which fails without the fix; F-M10c-8 is Felipe's check of it, at the M10d gate. Tagged `m10c` after the fix, as Felipe asked: "After fix, proceed to milestone M10d".

## Addendum 1, M10d: sidebar, tree, tabs and the note title

### Decisions

1. **A1 8.1: the command registry.** `src/lib/commands/registry.ts` holds one table of the actions the tab bar and the shortcuts share: `delete-checked`, `text-color`, `toggle-split` and `toggle-sidebar`. Each entry has an id, a label and a tooltip from `strings.ts` (functions of the context, since some carry a count or a state), its shortcut if any, `isEnabled(context)` and `run(context)`. The context is the session, the pane and whether the keyboard started it. The tab bar's buttons, the collapsed sidebar's button and the shortcuts `Ctrl+\`, Alt+T and the split shortcut call `runCommand`; M10e's menus will too. Other shortcuts keep their own code in `shortcuts.ts` for now and move to the registry as the menus need them.
2. **A1 8.2: the History snapshot before "Delete checked items" reuses the reason `idle`, forced.** A new reason would change the stored data's format (addendum 3). `vault.snapshot(…, 'idle', true)` skips the 10-minute rule. If the snapshot cannot be written, nothing is deleted and the snackbar says so. The deletion is one transaction (`userEvent` `delete.checked`), so Ctrl+Z restores it in one step. It carries `isolateHistory.of('full')`: CodeMirror's history joins a `delete` event to an edit it touches within 500 ms, so a key typed in a checked line just before the click would otherwise be undone with it (seen in CI; a UI test now fails without it). The snackbar's Undo runs that undo only while the note's text is still the one the deletion left; after any other change it says it can no longer undo, and Ctrl+Z remains.
3. **A1 8.2: what counts and what goes.** `editor/tasks.ts` walks the Markdown syntax tree (lists in the document, quotes, callouts and list items; never code, front matter or math). A list item is a checked task when its `Task` starts with `[x]` or `[X]`. It goes with its whole extent unless an unchecked task lies anywhere under it; then it stays with all it holds, and the checked items under it are judged one by one. Tidying: whole lines go with their line breaks; a blank line left next to another blank goes too, as do blank lines the deletion leaves at the start or end of the note; at the note's end the line break before the deleted run goes. A numbered list is renumbered from its first number only when its numbers ran 1, 2, 3 without a gap.
4. **A1 8.2: the count follows typing, not every key.** The button's count is taken with the word count, `WORD_COUNT_DELAY_MS` after typing pauses, with a parse budget of `CHECKED_COUNT_PARSE_BUDGET_MS` (100 ms); deleting parses the whole note first, up to `DELETE_CHECKED_PARSE_BUDGET_MS` (2 s). Both are in `config.ts`.
5. **A1 8.3: collapsing reuses `sidebarVisible`.** The workspace's `sidebarVisible: false` now means "collapsed to the bar", so a stored workspace needs no migration and the width stays as it was. Collapsing has no animation: the addendum allows up to 150 ms, and none at all is the simplest way to meet the reduced-motion rule.
6. **A1 8.4: root rows keep their full width.** The highlight starts 4 px left of the chevron or icon at depth 1 and below; at the root it starts at the row's left edge, as before, as the addendum's "Items at the root look as they do now" asks. The highlight, the drop outline and the keyboard's focus ring are drawn on the row's `::after`, the gold bar on its `::before`.
7. **A1 8.5: tabs are border-box, "All tabs" is the context menu.** A tab is `flex: 0 1 200px` with `box-sizing: border-box`, so `--tab-min-width` (96 px) is the width drawn, padding and border included. The "All tabs" list is the app's `ContextMenu`, which gained `checked` entries (`menuitemradio`, a ✓, the checked entry focused on opening), so its keys are the menus' keys. The row scrolls the active tab into view after any change of tabs, names or size, and the wheel scrolls it sideways.
8. **A1 8.6: the title is a block widget, not an element above the editor.** The trial of an element above the content stopped at the layout: `.cm-scroller` lays its children out in a row, so an element above `.cm-content` would mean moving the scroll container or styling CodeMirror's own layout. The block widget (`editor/noteTitle.ts`), at position 0 from a state field, sits in the content column, so "Readable line width", scrolling and the text's left edge come for free. Its field is a `<textarea>` with `field-sizing: content`, so a long name wraps like a heading. `ignoreEvent()` returns true: CodeMirror 6.43.15 leaves typing and clicks in it alone. Checked, as the addendum asks:
   - a selection in the field shows, in `--selection`: CodeMirror gives a focused element in its content the system's Highlight with `!important`, so the title's theme overrides it (a UI test checks the colour and fails without the rule);
   - scroll positions restore (the existing tests pass with the title on);
   - find and Ctrl+A see only the text, and the word count is unchanged (UI test);
   - the image height tests pass, because the title is one block before line 1 with an estimated height of 64 px that CodeMirror replaces once it is measured.

   A rename made elsewhere updates the field unless it has the focus; then the name typed there is committed when the field is left, and the state's name is used for "nothing changed" and for restoring.

9. **A1 8.6: the setting `showNoteTitle`**, on by default, is part of the synced settings item like the other editor settings; an item without the key reads as on. v0.6.0 keeps the key and writes it back unchanged, as with `strikeCheckedItems` (M10b, item 4); a unit test covers the default and a rewrite. While it is on, a new note (the button, Alt+N, the tab bar's +) opens with its title focused and "Untitled" selected, and a collapsed sidebar stays collapsed; while it is off, the name is typed in the tree as before. The PDF starts with an `<h1 class="note-title">` (the name escaped) before the front matter.

### Deviations

None.

### Typing budget (PLAN 8), measured on 5 December 2026

The 10,000-line note, live preview, 150 key presses per place, with the title shown. Work p95: 10.8 ms at the start, 9.8 ms in the middle, 10.9 ms at the end, within the 16 ms budget.

### Gate

Accepted by Felipe on 5 December 2026: "All tests passed". F-M10d-1 to 8 on Fedora, W-M10d-1 on Windows, and F-M10c-8 (M10c's fix, a formula in a callout drawn once). Tagged `m10d`. Felipe then asked for a release: M10a to M10d go to stable as `v0.7.0`.

## Addendum 1, M10e: the right-click menu and tables

### Decisions

1. **A1 9.1: the menu is the app's `ContextMenu`, grown.** It gained submenus (a stack of levels, each beside its parent), icons, colour swatches, shortcut labels (`aria-hidden`, with `aria-keyshortcuts` on the item) and ticks on the right in menus with icons. It flips left or up when there is no room and is then kept 4 px inside the window; a submenu flips to the left of its parent. Keys: Up, Down, Home, End; Right or Enter opens a submenu, Left or Escape closes it; Escape on the first level and Tab close the menu. It closes on a press outside every level, on any scroll and when the window loses the focus. The mouse opens a submenu after `MENU_SUBMENU_DELAY_MS` (200 ms, `config.ts`), so a pointer crossing other entries on its way to a submenu does not close it; reaching the submenu cancels a pending close. Only a real pointer move takes the focus: Chromium sends pointer events when a menu appears under a resting pointer, which stole the keyboard's place (seen in the UI tests). The focused entry is drawn with the hover background and a thin gold line inside it, instead of the app's 2 px ring, which crowded the entries. The tree, tab and Trash menus share all of this.
2. **A1 9.1: where it opens and what it acts on** (`editor/contextMenu.ts`). A right-click with the mouse (`button === 2`) opens it at the pointer, in the text and in the margins beside the text column. With Shift held the handler does nothing and the browser's menu appears, the only place with Brave's spelling suggestions. Shift+F10 and the Menu key open it at the cursor; a `contextmenu` event from the keys within 1 s of that is ignored, so the Menu key cannot open it twice. A right-click outside every selected range moves the cursor there first; inside one, the selection stays, so Format acts on it. This replaces PLAN 5.10's "the browser's menu in the editor"; the hardening test now checks both: the app's menu, and the browser's with Shift.
3. **A1 9.1: on a rendered table the cursor does not move.** Moving it into the table would show the table's source under the open menu. The menu remembers the cell under the pointer (from the widget's DOM, `renderedCellAt`), the table items act on that cell, and any other item first puts the cursor at the cell's text and is enabled and ticked by what it would do there. In a table's source, the cell under the cursor.
4. **A1 9.1: every item is a command of the registry** (`commands/editor.ts`, 8.1), with `isEnabled` and, for Paragraph and the alignments, `isChecked`. An item that does not apply is disabled, not hidden; the table items alone appear only in a table, as Felipe asked. The menu's entries are built once when it opens (`ui/editorMenu.ts`), so nothing rebuilds them while a submenu is open.
5. **A1 9.1: Format.** Strikethrough, Inline code and Inline math toggle: a selection inside such an element, or holding exactly one, loses its markers; otherwise each line's part of it, trimmed of spaces, is wrapped; an empty selection gets the two markers with the cursor between. Bold and italic are the existing Ctrl+B and Ctrl+I. Clear formatting removes `**`, `*`, `_`, `~~`, `==`, backticks, `$`, colour spans and coloured highlights that overlap the selection; an element the selection only touches loses both markers, so none is left unpaired. Links, footnotes and HTML other than these two spans are left alone. Text colour reads "Text colour…" in the menu, since it opens the palette.
6. **A1 9.1, item 6: coloured highlights.** Green, yellow and red are stored as `<mark style="background:#rrggbb">` with the light colours of A1 item 6; gold stays `==text==`. Only that shape is read (`parser/markSpan.ts`, the same rules as the colour span: a six-digit hex colour, no other attribute or property, no nesting), by the editor and by print alike (parity case `highlight-colors`). The editor and print draw each colour translucent, as A1 item 6 lists; any other hex colour at 40%. Choosing a colour replaces the highlight a selection is in or holds, rather than nesting one in another; Remove highlight takes off both kinds. `color.ts` now drives the text colour and the highlight from one function, with the colour span and the highlight each treated as the other's wrapper.
7. **A1 9.1: Paragraph.** The tick is the innermost type of the cursor's line (`> - item` is a bullet, `> text` a quote); none in code, math, tables, front matter and headings 4 to 6. A type is a toggle: when every selected line already has it, it is taken off. Body takes off the innermost type (a list marker with its task box, or the heading's hashes) and keeps quotes, since Quote is its own item. Quote adds one level (`> `, and `>` on blank lines) or, as a toggle, removes one. A numbered list continues from the item above. Indentation is kept; lines in code, math, tables and front matter, and blank lines (except in a quote), are left alone.
8. **A1 9.1, 9.2: Insert.** A block (table, rule, code block, math block) replaces the cursor's line when it is blank and goes on new lines after it otherwise, with a blank line before it when the line above holds text and one after it when the line below does: a `---` under text would make a heading. Code and math blocks wrap the selected lines when there is a selection. A new table has headers "Column 1" to "Column 3" and one empty row, with "Column 1" selected. Footnote puts `[^n]` at the cursor, with the next free number, and `[^n]: ` at the end of the note with the cursor there. Callout is M10c's `insertCallout`, at the start of the cursor's line.
9. **A1 9.2: table operations rewrite the whole table in one shape** (`editor/tables.ts`): outer pipes and one space inside each cell, the delimiter row as `---`, `:---`, `:---:` or `---:`. Cell text is kept byte for byte, escaped pipes and HTML included; so is each line's prefix of quotes and indentation. Short rows are padded with empty cells and extra cells are kept. Rows are split as Lezer splits them. Each operation is one change and one undo step, and puts the cursor at the start of the cell it leaves in focus (the moved, added or neighbouring cell), so the table's source shows after it. Sorting compares numbers when every non-empty cell of the column is a number (`.` or `,` as the decimal sign), and otherwise text with `Intl.Collator(['pt', 'en'])` (numeric, accents and case ignored); empty cells go last both ways and equal rows keep their order. A sort takes a forced History snapshot first (reason `idle`, as in 8.2) and is isolated in the undo history; if the snapshot fails, nothing is sorted and the snackbar says so. Delete table takes the line break after the table, or the one before it at the end of the note. The header row cannot move, be duplicated or deleted, and nothing goes above it.
10. **Icons and types in `.ts` files.** Lucide's shapes (ISC, listed in THIRD_PARTY_LICENSES) are copied into `ui/icons.ts`, with Tamanduá's own; rects and lines were turned into paths. The shapes and the menu entry type moved out of `Icon.svelte` and `ContextMenu.svelte` into `icons.ts` and `menu.ts`, because `tsc` cannot import a type from a `.svelte` module into a `.ts` file; the components re-export them.

### Deviations

None. Cut, Copy, Paste, Paste as plain text, Select all and Comment are left out, and "Align: None" too, as Felipe decided (A1 item 4).

### Typing budget (PLAN 8), measured on 5 December 2026

The 10,000-line note, live preview, 150 key presses per place, with the coloured highlight's parser in. Work p95: 11.5 ms at the start, 9.9 ms in the middle, 11.5 ms at the end (latency p95 18.1, 18.3 and 18.1 ms), within the 16 ms budget.

### Fixes from Felipe's gate (6 December 2026)

1. **Reload after "A new version is ready".** Felipe pressed Reload and nothing happened for a couple of versions. It could not be reproduced here, in Chromium or Brave: with a version found while the app is open or already waiting at start, with a note open and edited, with sync on. What was seen: a page that the service worker does not control (as after Ctrl+F5) never hears that the new worker took over, which is what the reload waited for. Reload now runs in order (`updates.ts`, `reloadForUpdate`): it saves every open note, waiting up to `UPDATE_SAVE_WAIT_MS` (10 s; if the save is slower it says so and Reload can be pressed again); it asks the waiting worker to take over; and if the page has not reloaded `UPDATE_RELOAD_FALLBACK_MS` (3 s) later, it reloads itself. Each step is in the diagnostic log (`update-activate`, `update-reload-fallback`, `update-activate-failed`, `update-save-slow`). The version that brings this is installed by the old Reload, so Ctrl+F5 may be needed once more.
2. **Footnotes show `[1]`.** Away from the cursor, the `^` of a reference `[^1]` is hidden, and the `^` and the `:` of a definition `[^1]:`; the reference stays raised and the definition does not. At the cursor, or in source mode, the whole source shows. In table cells and in print it is `[1]` the same way.
3. **An empty row is as tall as one with text**: an empty cell draws a zero-width space.
4. **A table without a header.** GFM has no table without a header row, so "Remove header" (on the table menu, after Column) moves the header's cells down into a new first row and leaves the header row empty (`|  |  |`). A table whose header has no text is drawn without one, in the editor and in print; the menu then offers "Use first row as header", which puts the first row back up. Other apps show the empty header as an empty row.
5. **Tables are always drawn in live preview, even with the cursor in them** (Felipe: "They should always be rendered, except when on Source code mode. Even if the user clicks on it."). Their cells are edited where they are drawn (`livePreview/tableEditing.ts`):
   - The cell with the note's cursor holds a small editor of its own over that cell's text, with live preview, spellcheck and the note's fonts. The note stays the one truth: a change in the cell is passed on at once as the same change to the note, with the same kind (typing, deleting, pasting), so undo, saving, sync, History and the word count see ordinary typing. A change from elsewhere (undo, another device, a menu command) is copied into the cell.
   - The note's selection follows the cell's, so the right-click menu, Ctrl+B, Ctrl+K and Alt+T act on what is selected in the cell. Keys the cell does not use (Ctrl+Z, Ctrl+B, Ctrl+E, Ctrl+F, Ctrl+S…) go to the note.
   - A cell holds the text between its pipes but one space of padding at each end, so spaces typed between words stay. A typed or pasted `|` is stored as `\|` and a line break as a space, since a cell is one line.
   - Tab and Shift+Tab go to the next and previous cell, Enter to the cell below. Tab in the last cell and Enter in the last row add a row. Left and Right at a cell's edge go to the next cell; Up and Down at its first or last line go to the cell above or below, and out of the table at its top and bottom. Escape leaves the table below it. A line is added when there is none to go to.
   - Coming with the arrows from the line above, the cursor goes into the first cell; from below, into the last row. A cursor put on a pipe or on the alignment row goes to the nearest cell.
   - A click on a cell edits it at the click. A drawn cell missing from a short row is added first.
   - In source mode a table is its text, as before.
   - The menu's table items on a cell being edited act on that cell. Every operation still rewrites the table in one shape (decision 9); the cursor then lands in the cell it names.
   - The cell's language is the note's without the block parsers (`language.ts`), so a cell starting with `#` or `-` stays text, as GFM reads it.
   - What is lost: Find highlights its current match in a table, but not the others. The cell editor needs the text inside a cell to stay on one line, which GFM requires anyway.
6. **Strips to add a row and a column** (Felipe's `docs/reference/Table.png`). A thin strip along a drawn table's bottom edge, "Add row below", and one along its right edge, "Add column to the right", each `TABLE_ADD_STRIP_PX` (14 px) wide, show a `+` on hover. A click adds the row or the column and puts the cursor in the new row's first cell or the new column's top cell.
7. **Spellcheck.** The editor still asks the browser to check spelling (`spellcheck="true"`, as in M1), and in Chromium and headless Brave a misspelt word typed in a note is underlined. Text that was already there is not underlined in headless browsers even in a plain text box, so that cannot be checked here. Felipe's Brave settings are to be checked next (MANUAL_TESTS F-M10e-2).

Typing budget after the fixes, measured on 6 December 2026 as above: work p95 12.1 ms at the start, 10.9 ms in the middle, 12.5 ms at the end (latency p95 17.8, 18.9 and 17.9 ms), within the 16 ms budget.

### Gate

Felipe accepted M10e on 6 December 2026, with the fixes above (MANUAL_TESTS M10e, Fedora). F-M10e-2 (spelling) is skipped: still no red underline on his machine, which he puts down to Brave and checks later. W-M10e-1 waits for the addendum's last gate on Windows.

## Addendum 1, M10f: opening `.md` files from the computer

### Decisions

1. **A1 10: the probe becomes the real thing.** Spike 5.3's probe card (`probe/launch.ts`, `LaunchProbe.svelte`, its tests and its screenshots in `scripts/screens-m10a.ts`) is removed. `app/openFiles.ts` keeps its reading of a launch. App.svelte sets the `launchQueue` consumer when it mounts, on both channels; a launch with no files (an ordinary start) is ignored.
2. **A1 10: the manifest, both channels.** `file_handlers` declares `text/markdown` for `.md` and `.markdown`, with the action `/` (the spike's `/?probe=files` led to the probe page), and the `.md` icon Felipe chose (`docs/reference/tamandua-file-note-small.svg`) as PNGs of 32 and 256 px (`npm run icons`, whose resizing now works for drawings of any size). `launch_handler` stays `focus-existing`, then `auto`. vite-plugin-pwa's type has no `icons` on a file handler, so the handler is a named constant in `vite.config.ts`. Since the action changed, Brave may ask for permission again on next; the stable app gets all of this with Felipe's next release.
3. **A1 10: a file becomes a copy** (`session.openFiles`): a note in "Opened files" at the vault's top, made if missing, by the import rules of PLAN 4.15 (UTF-8 only, `\r\n` to `\n`, no byte-order mark, names made valid). The folder and the new notes are written in one transaction (`vault.importItems`), so they sync like any import. Each note opens in a new tab of the focused pane; the last one is in front, and "Opened files" is expanded in the tree.
4. **A1 10: the same file again.** An earlier copy is a note of "Opened files" named as the file, or that name with ` (n)`, ignoring case, whose text (the open editor's, if it is open) is the same: it opens, focusing its tab if it has one. Otherwise the new copy takes the first free name from ` (2)` on. Two files with the same name and text in one launch open one note.
5. **A1 10: the banner.** "Imported from your computer. Changes are saved in Tamanduá, not in the original file.", with "Download .md" (the note's download, PLAN 4.15) and "Dismiss". When the note links to images by relative paths, it adds "To bring images too, import the folder (Settings → Data).". The banner lasts until dismissed or the app closes; it is not stored.
6. **A1 10: what cannot be opened.** A file that is not `.md` or `.markdown`, not UTF-8, a folder or unreadable is not imported; the snackbar names the files (on screen only). The log gets counts only (`files-opened: 2 opened, 1 new, 1 skipped`), never a name or text.
7. **A1 10: one window.** Files that arrive before the vault is open (the welcome screen, the sync key screen) wait and open once it is. A window that Brave opens for files while another holds the lock (if `focus-existing` is not honoured) hands their names and bytes to the holder over the lock's BroadcastChannel (`instance/lock.ts`, `sendFiles` and `onFiles`) and shows the usual "Tamanduá is open in another window" screen.
8. **A1 10: README.** "Opening `.md` files with Tamanduá": "Open With" in Files and Explorer, making it the default, and reinstalling (with "Also clear data" left unticked) if the app is not listed.

### Deviations

None.

### At the gate (Felipe, 6 December 2026)

Felipe passed F-M10f-1 to 6 and W-M10f-1. F-M10f-2: no permission prompt. F-M10f-5: Files shows the default icon on `.md` files, not Tamanduá's; Windows shows a blank page. Both recorded; nothing changed for them. He then asked for files to open the other way around, and for a table of contents. Decisions 3 to 5 and 7 above are replaced by these:

1. **Files open as themselves, outside the vault.** A clicked file opens in a new tab of the focused pane, and its changes are saved to the file on the computer, unless Felipe makes a copy. The tab's item is an `ext:` id held by the session (`session.external`, with the handle in a private record that is never drawn); it is not in the vault, does not sync and is not kept across a reload, where its tab closes like a deleted note's. The file's handle (`FileSystemFileHandle`) is what Brave hands over; `createWritable` writes it. Text is read as UTF-8 with `\r\n` turned to `\n` for the editor, and written back with the file's own line endings and byte-order mark (`app/openFiles.ts`, `decodeText` and `encodeText`).
2. **Saving.** The NoteSaver writes through `session.textStore(id)`: the vault for a note, the file for an `ext:` id (`saveText`'s `Vault` type became `Pick<Vault, 'saveText' | 'db'>`). Before each write the file's `lastModified` is compared with what Tamanduá last read or wrote: if another program changed it, nothing is written and the banner offers "Overwrite the file" or "Make a copy in the vault". Without write permission (`queryPermission` not granted) the banner offers "Allow saving", which asks (`requestPermission` needs the click) and then saves; in a browser without `createWritable`, only the copy. The generic "not saved" banner is not shown for these files; their own says why.
3. **The banner.** "This file is outside the vault. Changes are saved to the file on your computer.", with "Make a copy in the vault" and "Dismiss". "Make a copy in the vault" first writes what the editor holds to the file, then makes a note in "Opened files" (by the old rules: an earlier copy with the same name and text is reused, otherwise the first free ` (n)`), points the file's tabs at it (`replaceItem` in `workspace/model.ts`) and says so in the snackbar. From then on the file no longer changes.
4. **The sidebar.** "Outside the vault" (Felipe's "OUTSIDE VAULT, or similar"), styled as "Notes", sits above the vault's tree and lists the files open in tabs, by name without `.md`, drawn as top-level notes (`ui/OutsideFiles.svelte`). A click shows the tab; the right-click menu makes a copy or closes the file. A file leaves the list when its last tab closes (after its last save); with none, neither the heading nor the list shows. The tab bar, the window title and the status bar ("teste.md (outside the vault)") name the file; its tab menu offers the copy too.
5. **What a file outside the vault cannot do.** It keeps no History snapshots, shows no images from the vault, takes no pasted image (the snackbar says to make a copy first) and keeps its name: renaming it in the title says to make a copy. Search, links and the calendar do not see it.
6. **One window.** A second window hands the file handles themselves over the lock's BroadcastChannel (a file handle survives the channel's copy), so the window holding the app saves to the file.
7. **The same file again** brings its tab to the front (`isSameEntry`), whatever changed in it.
8. **Table of contents.** A button left of the Trash ("Table of contents", Lucide's `list-tree`) replaces the tree with the headings of the note in the focused pane under the heading "Contents" (`ui/OutlineView.svelte`). Each heading shows its text only, without `#`, closing hashes or inline Markdown (`editor/outline.ts`, `plainHeading`), indented one step (16 px, as the tree) per heading it sits under: `##` under `#`, and a `####` right after a `##` one step in, not two; top-level headings are semibold. Headings come from the syntax tree, so a `#` line in code is not one and setext headings are. The list follows typing once typing pauses (it is read again on each status update, `WORD_COUNT_DELAY_MS`), and another tab when it comes to the front; with no note in front it says so, and a note without headings says that. A click puts the cursor at the end of the heading's line, scrolled to the top, and focuses the editor. The button again brings the tree back. With eight buttons in the sidebar's row, each is 28 px (5 px padding instead of 6) so the row still fits the default 260 px and lines up with the tab bar (M10a gate).
9. **Markdown files without hard line breaks** (Felipe): Prettier's `proseWrap` is `never` for `*.md`, and the project's own Markdown files were rewritten with one line per paragraph and list item. `PLAN.md`, the addendum and `docs/reference/` are Felipe's and stay as they are.

### Second round (Felipe, 6 December 2026)

Felipe passed F-M10f-7 to 12 and W-M10f-2. The permission prompt Brave shows on "Allow saving" or the first save (`docs/reference/Brave_permission.png`): "Save changes to PLAN_live.md?", "saddamdocs.github.io will be able to edit PLAN_live.md", with "Cancel" (the default button) and "Save changes". F-M10f-8: the "changed by another program" banner did not show; on leaving the tab and coming back, the file's new text was in the editor. Felipe: leave it like that.

1. **Table of contents: space by level.** The space above a heading shrinks with its step: 12 px for a top-level heading, 4 px for the second level, none deeper (`OUTLINE_GAPS_PX` in `config.ts`); the first row has none. Each group of headings reads apart from the next.
2. **The themes' names swapped.** The cream theme built from the icon, unchanged, is now "Solarized Light"; it stays the default (new vaults, the manifest and splash colours, printing; `DEFAULT_THEME`). The old Solarized Light's colours are gone; "Tamanduá Light" is a new, brighter theme after `docs/reference/Theme_idea.png`.
3. **Theme ids.** The stored ids changed with the names, to `solarized` and `tamandua`. An id stored before, `tamandua-light` (the cream theme) or `solarized-light` (the old Solarized), reads as the theme it now means (`renamedThemeId` in the settings schema, `themeIdOf` when drawing), so a device keeps the look it had, and one that had the old Solarized gets the new Tamanduá Light. The new id is written with the next settings change. An older version reading a new id draws its default, the cream theme. Any other unknown id is kept, as before, and drawn as the default.
4. **Tamanduá Light's colours.** Paper `#FCFCFD`, close to white; sidebar and tab bars a sober light grey `#F3F4F6`; status bar and code `#E9EBEE`; near-black text `#1F2328` (15.4:1) and headings `#111827`; a vivid blue `#3B8EF0` for the active tab, the selected row, the current week, link underlines and the focus ring; blue text `#1658C2` for links, footnotes and the calendar's figures; tick boxes blue `#2F7FE8` with a white tick; a deep navy `#14213D` for buttons, the snackbar, tooltips and the calendar's header row; selection a light blue; `==highlights==` a bright yellow. Callouts: Note blue, Warning orange (`#F59E0B` bar, `#9A4A05` title), Quote grey. Code: keywords red, strings navy, titles violet, types brown, built-ins blue, none bold. Every text colour reaches 4.5:1 on every light background, as the cream theme does; the old Solarized was never held to that, and the contrast tests now cover both themes.
5. **Two new theme variables**, so the bright theme can colour links and tick boxes without changing the cream one: `--link` (link text; the cream theme's is its body text, as before) and `--check` (checked task boxes in notes and in print, and the settings' tick boxes; the cream theme's is its `--dark`, as before).
6. **Baselines.** The kitchen-sink screenshot of the cream theme is renamed `kitchen-sink-solarized`, unchanged; the bright theme's is new, `kitchen-sink-tamandua`.

### Third round and acceptance (Felipe, 6 December 2026)

Felipe passed F-M10f-13 to 16 and accepted M10f with three small changes, and asked for a release to stable (`v0.8.0`, M10e and M10f).

1. **Readable line width: 750 px** (PLAN 4.9 said 700). The value is now a tunable, `READABLE_WIDTH_PX` in `config.ts`, and Settings' hint states it ("Keeps the text column at most 750 px wide, centred."). The kitchen-sink baselines were redrawn for the wider column; the wide-table tests measure 750 px.
2. **Table of contents, compact.** Rows are 22 px (`OUTLINE_ROW_PX`; the tree's are 26 px), with no vertical padding, and the gaps above a heading are 6, 2 and 0 px by level (`OUTLINE_GAPS_PX`).
3. **Table of contents, highlight.** A row's hover highlight starts at its indentation, 4 px before its text, as the tree's rows do (PLAN-ADDENDUM-1 8.4); top-level rows from the left edge.

## M11: polish, guides and release

### Decisions

1. **"Move to a new key" lives in `sync/moveKey.ts`**, with the session's side in `app/boot.ts` (`moveVaultToNewKey`, `finishKeyMove`). It follows PLAN 6.3's five steps in order. Nothing on the device changes until the new `info` is written, so a failure there leaves the device syncing on its old key (sync test). Before revisions are reset, the old engine is stopped and its run in progress awaited (`SyncEngine.stopAndWait`; `pushDue` now stops between items once the engine is stopped), so no upload of the old key can write a revision after the reset. Everything on the device is then marked to upload with `rev` 0 (`resetSync` and `prepareMissing` with an empty set, as reconcile does); dirty items keep their `base` and `baseText`. Local tombstones are dropped, as when connecting to another key: the new vault never learns of items deleted forever before the move.
2. **The old key is marked only once this device's copy is complete under the new key.** Writing the marker first would send other devices to an incomplete vault. When the uploads cannot finish (offline, a sync problem), the old key and salt stay in a new local state record, `movedFrom`, and its derived key stays in `keys`. Settings → Sync then says the other devices have not been told and offers "Tell the other devices now" (`finishKeyMove`). It is a local record only, ignored by older versions; no schema change. "Disconnect this device" removes it. A refused `PUT moved` means a marker is already there: the move still finishes, and Settings says the other devices must be given the new key by hand (PLAN 6.3 step 4).
3. **A device whose vault moved** shows "Your vault moved to a new key" in Settings → Sync, with the connect form (its own device name proposed) instead of the key and its buttons. Connecting there stops the old key's engine first, then runs the usual "Connect to my vault" from Settings: a different key resets revisions, and reconcile merges the edits made in the meantime.
4. **Fix: `session.sync` is reactive** (`$state.raw`). It was a plain field, so the Shell's focus, online and visibility listeners stayed on the first engine. A vault started from Settings → Sync, or resumed after "Forget the passphrase", caught up on focus only after a reload. The move's UI test found it.
5. **Settings → About is a sixth section** of the Settings dialog, after Sync. It shows the version, channel, commit and build date; the storage state with the browser's estimate of what the site uses and the two Brave paragraphs of PLAN 1.6; "Install as an app"; "Reset app files"; "Copy diagnostics"; and a link to the third-party licences.
6. **"Install as an app"** keeps Chromium's `beforeinstallprompt` (`app/install.svelte.ts`, started in `main.ts` because the event can fire before the app mounts) and shows the button only while the browser offers a prompt. Otherwise About names Brave's menu item; when the app runs in its own window (`display-mode: standalone`) or was just installed, it says so.
7. **"Reset app files"** (`app/resetFiles.ts`) saves everything, unregisters this origin's service worker, deletes only the caches whose names start with the channel prefix (PLAN 5.9 rule 6) and reloads. The button is disabled while offline: the files would then have nowhere to come from. It asks for confirmation first.
8. **"Copy diagnostics"** (`app/diagnostics.ts`): version, channel, commit, build date, user agent, installed or not, storage state with usage and quota, the sync mode (`local`, `synced`, `synced, paused`), and the 500-entry log. Any run of 32 or more letters and digits is masked as `<key>`, a second guard after the log's own rule. The engine already masks keys in its messages.
9. **Third-party licences are generated from what ships** (PLAN 9). A Vite plugin collects the module ids of every chunk of the app and of its workers and maps them to packages under `node_modules`. It emits `third-party-licenses.txt` with each package's version, licence, source and own licence text, and it is precached. Build-only dependencies never reach a chunk, so they are not listed: Svelte's compiler and its helpers, and the command-line tools of KaTeX and markdown-it (`commander`; `argparse`, which is PSF-2.0). The Workbox runtime that the generated service worker inlines, and the Lucide shapes copied into `ui/icons.ts`, are listed by hand. The Solarized palette is no longer listed: since the M10f gate no theme uses its colours. `THIRD_PARTY_LICENSES.md` in the repository is the same file (`npm run licenses` after a build). `npm run check:licenses`, in CI and in `release.yml`, fails when it is out of date. Prettier leaves it alone. The served copy is a `.txt` so the browser shows it as text, and it is not scanned by `check:origins`, because a plain text file makes the browser fetch nothing.
10. **`build.ts` outside a Vite build** returns placeholders (version `0.0.0`), as `channel.ts` does, so unit tests can import modules that read it.
11. **The guide notes** (`vault/guides/`) are two `.md` files bundled as text (`?raw`) in chunks of their own, loaded by `loadGuides()` only when a vault is made or "Add the guide notes" runs, so the first screen stays as it was (256.3 KB) while the precache holds them for offline use; they have fixed ids `guidetamandua0000001` and `guidemarkdown0000001`. Fixed ids make two vaults that were each started with the guides hold the same two items, so "Connect to my vault" merges them instead of doubling them; a guide edited on one side before joining is merged like any note, with a conflict copy when the texts disagree (tested in `tests/sync/whole.test.ts`). The ids are valid ids (20 characters of base 36); their first nine characters, read as a time, give a date in the year 3476, which is harmless because nothing reads the time in an id (only `newId` makes it, for uniqueness).
12. **Which vaults get them:** a vault started from the welcome screen, "Use only on this device" or "Start a new synced vault", before sync attaches, so they upload with the vault. "Connect to my vault" adds none (the vault already has its own, or chose to delete them), and neither does starting sync from Settings on a vault that already exists.
13. **"Add the guide notes"** (Settings → About) runs `Vault.addGuides`: a live guide, edited or moved, is left alone; one in the Trash is restored; one never seen is created with its fixed id at the root; one deleted forever is created with a new id, because the fixed one is a tombstone that every device has seen. A name clash at the root gets ` (2)`. Then both open in new tabs, the manual in front. A later version of the app never rewrites a guide that exists: the text of the bundled guides only reaches vaults made after it, or through this button.
14. **The shortcut list is checked, not trusted.** `shortcuts.ts` keeps each app-wide shortcut's label and lists the ones bound inside components (`COMPONENT_SHORTCUTS`); `tests/unit/guides.test.ts` requires the manual's table to list exactly these, each once, and the README to name every one. A new shortcut fails the test until both are updated.
15. **"Writing in Markdown" is a parity case** read from its source file, with its reading in `tests/fixtures/parity/guide-writing-in-markdown.reading`, and a screenshot in both themes (`tests/ui/guides.spec.ts`), so every element it shows is drawn and printed alike. Its link example uses `https://example.com`, a reserved example domain, which `check-origins` lists as a link the user may open, never a request the app makes. Prettier ignores the guide files, because they show `*italic*` and `_italic_` side by side on purpose.
16. **The README** now has the sections the definition of done lists (first use, the key and passphrase, devices, export and import, Brave settings, recovery, updates, every shortcut, releases, and a code tour). It names the stable and next addresses but no database address.
17. **Reconcile with no common ancestor** (PLAN 6.3, "Reconcile (full)" step 3; I5). The plan takes a dirty item's `baseText` as the ancestor; an item made on this device and never synced anywhere has none (`base` is null, and `baseText` is kept only while `rev > 0`), and the engine used to read that as "ours is the base", so the database's text replaced the local one, kept only in History's merge snapshot. Random ids made that case unreachable; the guides' fixed ids reach it (two vaults, each with its own guides, one edited, then "Connect to my vault"). Such an item now merges against an empty text, as an unknown base already does outside a reconcile: equal texts merge cleanly, different ones keep this device's text in the note and the database's in a conflict copy. An item with a `base` is unchanged. Tested in `tests/sync/whole.test.ts`; the 50,000-seed simulation was run after the change. **For Felipe to confirm at the gate:** it is a merge rule in a case the plan does not spell out.

### At the gate (Felipe, 8 December 2026)

Felipe passed F-M11-1 to 12 and W-M11-1 to 3, and stopped before the v1.0.0 release with these changes (branch `m11-gate-fixes`):

1. **Settings → About, laid out by kind** (`ui/AboutSection.svelte`, split out of `SettingsDialog.svelte`). On top, the logo (the app icon, `/icons/favicon.svg`, already precached) beside the name, a one-line description and the channel as a badge (gold for "Test version (next)", plain for "Stable"). Then the version, channel, commit and build date one per row, labels in a muted column and values bold. Section titles are small capitals, as the sidebar's "NOTES". The storage state is a status card with an icon and a bold line ("Storage is persistent", "Storage is not persistent yet", "Storage state unknown") over what it means: a dark-green bar and tick when persistent, the callouts' warning colours when not yet. The space used is a row. The two Brave paragraphs are a tip box in the callouts' note colours, as a list. "Install as an app" says whether it runs installed or in a tab, with the button when Brave offers a prompt, otherwise the menu item in a tip box. "Add the guide notes", "Reset app files" and "Copy diagnostics" are rows of one "Tools" box, text at the left, the button at the right; the licences link closes the page in small print. No new colour: every one is a theme variable already (`--check`, `--callout-warning-*`, `--callout-note-*`). Three icons drawn for it (`circle-check`, `circle-alert`, `lightbulb`).
2. **The manual's pictures.** "The window" is now a numbered list matching a picture of the whole window with numbered gold frames (sidebar, tabs, split button, status bar, note title, table of contents button, Tamanduá's menu), then three close-ups with each part named: the sidebar's buttons, the tab bar, the status bar (`vault/guides/attachments/*.png`, 138 KB together). `scripts/guide-images.ts` makes them from the emulator build (the status bar needs the sync chip), drawing the marks as an SVG over the page, from a small vault it builds (a folder "Garden" with two notes). They are bundled inline (`?inline`) in the guides' own lazy chunks, so the first screen is unchanged and unit tests read the same bytes. Felipe asked for an "attachment" folder; the app's word for the folder of pasted images is `attachments` (PLAN 4.3), so the pictures go there and paste and the guides share one folder.
3. **How the pictures enter a vault** (`Vault.addGuides`, for a new vault and "Add the guide notes"): each has a fixed id (`guideimagewindow0001`, `guideimagesidebar001`, `guideimagetabbar0001`, `guideimagestatus0001`), and so does their folder (`guideattachments0001`), so two vaults started apart merge them when they join, as the guide notes (sync test in `tests/sync/whole.test.ts`). The folder is the guides' own if live (restored from the Trash if there); otherwise the vault's own `attachments` folder at the root, in any case; otherwise a new one. A picture is left alone when live, restored when in the Trash, created again with a new id when deleted forever. A name already taken in the folder gets ` (2)`, and a manual created in the same run links that name (`renameLinkTargets`). An existing manual is never rewritten, so a vault made before this change keeps its text without pictures until the user deletes the manual and runs "Add the guide notes". Every new vault now shows an `attachments` folder at the root.
4. **The right-click menu: one highlight, where the pointer is.** The menu used to give the focus to its first entry when it opened, and Chromium drew it as focused because the editor had the keyboard focus before; the entry whose submenu was open was highlighted too, so moving to another entry showed two, the old one until the submenu changed 200 ms later. Now each menu level has one highlighted entry (`active`), moved at once by the pointer or by the keys, and the owner of an open submenu stays highlighted while the pointer is inside the submenu. A menu opened with the mouse starts with none and takes the focus itself, so Up, Down, Home and End still work from it; one opened with the keys (Shift+F10, the Menu key) starts on its first entry, as before; "All tabs" starts on the active tab, as before. The gold line inside the highlight shows only after a key. Applies to every menu of the app (`ContextMenu.svelte`).
5. **A click outside Settings closes it**, when the press and the release are both on the backdrop: a slider dragged past the dialog's edge does not close it. Not while a new sync key is shown once ("Move to a new key", "Start a new synced vault" from Settings), which a stray click would lose; Escape and Close still work there as before.
6. **Coming back to a tab keeps the same line at the top.** A tab remembered its scroll as pixels. The editor of a tab that stops showing is destroyed (PLAN 4.2), and a new one knows only estimates of the heights of lines it has not drawn, so in a note with tables, headings or formulas the same pixel offset showed another part of the note, often about a page away. A tab now also remembers the line at the top of the view and how far below that line's top the view starts (`Tab.top`, `Tab.gap`; `editor/setup.ts`, `scrollSpot`), read once CodeMirror has measured the lines in view (a measure request, not the scroll event, whose height map still holds estimates). Coming back scrolls to that line in the new editor's own height map, then reads its position again after the lines there are drawn and corrects, up to four times (`SCROLL_RESTORE_TRIES`); in the UI test a few pixels remain at most. A workspace saved by an earlier version has no line (`top` -1) and keeps the pixel offset. The workspace is local to each device: no sync change.
7. **No more co-author line in commits.** GitHub listed Claude among the repository's contributors because of the `Co-Authored-By` lines; Claude was never a collaborator (the only one is Felipe's account). New commits carry no such line. The 161 earlier commits keep theirs: removing them means rewriting and force-pushing `main`, which needs Felipe's say.
8. **Every Settings section in the About style.** Felipe passed F-M11-13 to F-M11-18 and asked for "the same style" in the other sections. The look is now one stylesheet, `src/lib/ui/settings.css`, scoped to `.settings-page` and used by `SettingsDialog.svelte` and `AboutSection.svelte` alike: a heading with one line on what the section holds (`settingsText.intros`); group titles in small capitals; cards of rows, each with a bold name and a muted hint at the left and its control at the right, or a tick box or radio button at the left with the whole row as its label; status cards for a state (sync off, paused, moved; an unknown font); warning boxes in the callouts' warning colours (an export is not encrypted); tips in the note colours; facts as label and value rows (last sync, space in the database); and a red-edged card for what cannot be undone (Remove all data, Disconnect), whose buttons now say "Remove all data…" and "Disconnect…" because the confirmation follows. Radio choices and tick boxes gained a one-line hint each where they had none (new tabs, pasted images, include the Trash). The sync forms keep their own titles, so their cards have no group title above them. Every test id is unchanged, so no test changed. The dialog's fixed height and the section switcher are as before.

Felipe passed F-M11-19 and accepted M11 on 8 December 2026, the merge rule of decision 17 with it. Released as `v1.0.0`.

### Performance pass (PLAN 8), measured on 6 December 2026

The development machine (Fedora 45, Intel Core i7-12700H), Chromium from Playwright against the emulator build and the database emulator; `npm run test:perf` and `npm run check:size`, after every M11 change. Medians of five runs unless noted. The new figures come from `tests/perf/budgets.spec.ts`; Felipe's Brave on his laptop and a real connection are the manual check (F-M11-11).

| Measure | Budget | Measured |
| --- | --- | --- |
| First-screen JavaScript, gzipped | 300 KB | 256.3 KB (the guide notes are chunks of their own) |
| Everything precached | 5 MB | 4,086 KB in 193 files; fonts 1,276 KB of their 3 MB |
| Installed app started to an editable note (service worker serving) | 1 s | 57 ms from navigation start |
| First visit to the welcome screen | 3 s | 85 ms over the loopback; broadband adds the download of about 260 KB |
| Opening a 50 KB note | 100 ms | 25 ms from the click to the painted note |
| Keystroke to paint, 10,000-line note, p95 | 16 ms | work p95 11.8 ms at the start, 9.8 in the middle, 11.3 at the end (150 presses each) |
| Tree visible with 5,000 notes | 300 ms after start | 159 ms (worst of five 239 ms, the first after an import) |
| All-notes search, 500 notes, 2.4 MB | first 150 ms, done 500 ms | first and done in 49–53 ms; worst 76 ms |
| All-notes search, 5,000 notes, 23.8 MB | none (recorded) | about 0.3 s, nearly all reading IndexedDB |
| Edit stored on the device | 1 s after the last key | 298 ms (`SAVE_DEBOUNCE_MS`) |
| Edit in the database | 3 s after typing stops | 1.6 s (the quiet second, then one `PATCH`) |
| Edit visible on another device with the note open | 5 s | 1.6 s |
| Initial sync, 5,000 notes, 23.7 MB | 60 s, no task over 50 ms | 7.8 s, no long task, progress shown |
| Memory with one note open (5,000-note vault) | 200 MB | JS heap 8.6 MB used, 10.1 MB allocated; 2,442 DOM nodes |
| CPU when idle | near zero | 19 ms of main-thread work in 10 s (0.2 %); no polling timer |
| Database downloads, two hours a day | 20 MB a day | 11.5 KB downloaded for each remote edit of a 5 KB note. The worst day, another device typing without a pause for two hours with this note open, is one upload every 10 s: 720 × 11.5 KB ≈ 8.3 MB. A record grows with its note's compressed text, so a much longer note typed in the same way would come nearer the budget; this was not measured. |

No budget needed a change. The first visit and the initial sync were measured on the loopback, so they show the app's own work, not the network's.
