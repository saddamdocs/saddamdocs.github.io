# Tamanduá

An offline-first Markdown notebook with Obsidian-style live preview, built for Brave on Fedora and Windows. Notes live in the browser, work without a connection, and sync between your computers through Tamanduá's own Firebase Realtime Database, encrypted on each device before they leave it. Everything can leave as plain `.md` files at any time.

| Channel | Address                         | Use it for                 |
| ------- | ------------------------------- | -------------------------- |
| stable  | https://tamanduanotes.github.io | Real notes, from a release |
| next    | https://saddamdocs.github.io    | Testing; follows `main`    |

The two channels are separate sites with separate storage and separate databases: nothing written in one can be seen from the other. `PLAN.md` describes the whole app; `docs/PROGRESS.md` says where its construction stands.

Every new vault starts with two notes, "Tamanduá manual" and "Writing in Markdown", which explain the app inside the app. Settings → About → "Add the guide notes" brings them back.

## First use

1. Open the stable address in Brave. Install it from Brave's menu ("Install Tamanduá") so it gets its own window and works like any other app, offline included.
2. Choose one of:
   - **Start a new synced vault** — name this device and choose a passphrase. Tamanduá makes a sync key and shows it once with a Copy button.
   - **Connect to my vault** — for a second device: enter the sync key and the passphrase.
   - **Use only on this device for now** — no sync. Settings → Sync can start or connect later.
3. Before anything else, set Brave as described in [Brave settings](#brave-settings) below.

## The sync key and the passphrase

- **The sync key** is 32 letters and digits. It names your vault in the database; anyone who has it can download your notes, but only as ciphertext.
- **The passphrase** encrypts everything on the device before upload (AES-256-GCM with a key derived by PBKDF2, 600,000 rounds). It is never stored and never sent. Use at least 12 characters; four or more random words are best, because anyone with the key can try guesses offline.
- **Keep both in your password manager**, together. The forms are set up so a password manager offers to save them. A forgotten passphrase cannot be recovered by anyone.
- **Changing them:** Settings → Sync → "Move to a new key" makes a new key and passphrase and uploads everything under them. Your other devices then show "Moved · new key needed" and ask for the new pair; edits they made meanwhile are merged. The old key's data stays in the database until you delete `/tamandua/<old key>` in the Firebase console.

## Adding a device

On the new device, open the same address, choose "Connect to my vault", and enter the key and the passphrase. The passphrase is checked before anything downloads. If the device already had notes of its own (from "Use only on this device"), they are merged with the vault: nothing is deleted on either side.

The sync chip in the status bar shows the state: Synced, Syncing…, Offline · 3 waiting, Paused · passphrase needed, Moved · new key needed, or Sync problem. Click it for details, Retry, and "Overwrite with this device's copy" for an item that could not be read. Settings → Sync → "Repair sync" downloads the whole vault again and merges it with the device.

## Backups: export and import

Your notes never depend on Tamanduá, the browser or the database.

- **Export:** Settings → Data → "Export vault" saves `tamandua-YYYY-MM-DD.zip`: every note as a plain UTF-8 `.md` file, in its folders, with its images, as the sidebar shows them. The Trash is left out unless you tick "Include the Trash". **The files are not encrypted.** A folder's right-click menu exports just that folder, and a tab's menu has "Download as .md". A banner reminds you when your notes changed and the last export is older than the reminder setting (a week by default).
- **Import:** Settings → Data → "Import Markdown" takes a folder, a `.zip` or loose `.md` files and keeps the folder structure. PNG, JPEG, GIF, WebP and SVG images up to 7 MB come along. Nothing that exists is changed; a clash gets ` (2)`. The summary lists what was renamed or skipped, and "Undo import" takes it all back.
- Exporting and then importing into an empty vault reproduces every path, text and image byte for byte, so an export is a complete backup and also the way to Obsidian or any other editor.

## Opening `.md` files with Tamanduá

The installed app can open Markdown files from your computer. Each file opens in a new tab as itself, outside the vault: what you type is saved to the file on your computer, keeping its line endings. The sidebar lists these files under "Outside the vault" while their tabs are open. The file's banner offers "Make a copy in the vault": the text becomes a note in the folder "Opened files", the tab shows that note, and the file on your computer stays as it was. A file outside the vault does not sync, keeps no History, and takes no pasted images; make a copy for those. If another program changes the file while it is open, Tamanduá stops saving and asks whether to overwrite it or make a copy.

Brave may ask whether Tamanduá may open the file, or may save to it ("Allow saving" on the banner); allow it.

- **Fedora (Files):** right-click a `.md` file → **Open With…** → **Tamanduá**. To make it the default, choose it in **Open With…** and turn on "Always use for this file type".
- **Windows (Explorer):** right-click a `.md` file → **Open with** → **Choose another app** → **Tamanduá**. To make it the default, press **Always** (Windows 11) or tick "Always use this app to open .md files" (Windows 10).

If Tamanduá is not in the list, open the app once so that Brave picks up its new version, close it, and try again. If it is still missing, reinstall it from Brave (the app's menu → Uninstall, then install it again from the site). When uninstalling, leave "Also clear data" unticked: that data is your notes on this device.

## Brave settings

Tamanduá keeps your notes in Brave's storage for its site. Make sure Brave never clears it:

- In the Shields panel for the site (the lion icon), "Forget me when I close this site" must be **off**, and the site must not be on any "clear data on exit" list. Do the same for the next channel if you test there.
- "Clear browsing data" with **"Cookies and other site data"** ticked erases the notes on that device, whatever else is set. Export first, or leave that box unticked.
- Tamanduá asks Brave for persistent storage at every start; Settings → About shows whether Brave has granted it. Installing the app helps Brave decide.

**If a device's storage was cleared anyway,** the app starts at the welcome screen. With sync, "Connect to my vault" brings back everything that had reached the database. Without sync, import your last export.

## If everything else is lost

`tools/recover.mjs` rebuilds your notes as ordinary folders of `.md` files from the encrypted copy in the database, with nothing but Node.js 20 or newer: no app, no browser.

```bash
node tools/recover.mjs --url <database address> --key <sync key> --out <empty folder>
# or, from the Firebase console's "Export JSON" of /tamandua/<key>:
node tools/recover.mjs --file vault.json --out <empty folder>
```

It asks for the passphrase on the terminal and never writes to the database. It prints what it wrote and every item it could not open.

## Updates and problems

- A new version is announced by "A new version is ready" with **Reload**; the app never reloads by itself, and everything is saved first.
- If the app misbehaves after an update, Settings → About → **"Reset app files"** loads it again from the internet. Your notes and settings stay.
- Only one window edits at a time; a second one shows "Tamanduá is open in another window" with "Use it here".
- For a bug report, Settings → About → **"Copy diagnostics"** copies the version, the browser, the storage state and the recent log, never any note text, name, key or passphrase.

## Shortcuts

| Keys | What they do |
| --- | --- |
| `Alt+N` | New note |
| `Ctrl+O` | Quick switcher (Enter opens, Ctrl+Enter opens in a new tab, Enter on no match creates the note) |
| `Alt+W` | Close the tab |
| `Alt+PageDown`, `Alt+PageUp` | Next tab, previous tab in the focused pane |
| `Ctrl+Shift+\` | Split right, or close the split |
| `Alt+1`, `Alt+2` | Focus the left pane, the right pane |
| `Ctrl+S` | Save and sync now |
| `Ctrl+E` | Switch the tab between live preview and source |
| `Ctrl+F`, `Ctrl+H` | Find, replace in the note |
| `Ctrl+Shift+F` | Search all notes |
| `Ctrl+P` | Export the note to PDF (choose "Save as PDF" in the print dialog) |
| `Alt+C` | Calendar |
| `Alt+T` | Text colour for the selection |
| `Ctrl+,` | Settings |
| `Ctrl+\` | Collapse the sidebar to its bar, or expand it |
| `Alt+=`, `Alt+-`, `Alt+0` | Font size up, down, reset |
| `Ctrl+B`, `Ctrl+I`, `Ctrl+K` | Bold, italic, link |
| `Ctrl+Z`, `Ctrl+Y` or `Ctrl+Shift+Z` | Undo, redo |
| `Shift+F10`, `Menu key` | Tamanduá's menu at the cursor (Format, Paragraph, Insert, and the table items inside a table) |
| `Shift+right-click` | The browser's own menu in a note, with its spelling suggestions (a plain right-click opens Tamanduá's) |
| `F2`, `Delete` | Rename, delete (in the tree) |

Inside a table, Tab and Shift+Tab move between cells and Enter goes to the cell below. In the tree, the arrows move, expand and collapse, Enter opens and Ctrl+Enter opens in a new tab.

## Releases

Felipe deploys a release to the stable site by hand: the stable repository → Actions → "Deploy stable" → the tag. Putting an older release back works the same way and is safe when its schema version (in the release notes) equals the current one. Details in `PLAN.md`, section 9.

## Code tour

A static Svelte 5 and TypeScript app, built with Vite; CodeMirror 6 is the editor; IndexedDB holds the vault; sync is plain REST to Firebase. No server code.

| Where | What |
| --- | --- |
| `src/main.ts`, `src/App.svelte` | Entry point; start-up, the one-window lock, updates |
| `src/lib/app/` | The running session (the state every component reads), start-up and sync flows (`boot.ts`), shortcuts, About |
| `src/lib/vault/` | Notes, folders and files: names, the tree, every operation, image links, the guide notes |
| `src/lib/store/` | IndexedDB: the schema, strict-durability writes, the diagnostic log |
| `src/lib/autosave/` | The save state machine of each open note |
| `src/lib/sync/` | Encryption (format 1), the REST client and stream, the engine, merges, folder rules, purge, moving to a new key |
| `src/lib/editor/` | CodeMirror set-up, typing, find, format commands, tables, and `livePreview/` (the decorations that draw Markdown in place) |
| `src/lib/commands/` | The one registry of commands that buttons, shortcuts and menus call |
| `src/lib/ui/` | Svelte components: shell, sidebar, tree, tabs, panes, dialogs, menus |
| `src/lib/settings/` | Settings, themes (the only file with colours), fonts |
| `src/lib/print/`, `src/lib/math/`, `src/lib/search/`, `src/lib/transfer/`, `src/lib/calendar/` | PDF export, KaTeX, search worker, import and export, the calendar |
| `src/lib/strings.ts`, `config.ts`, `channel.ts` | Every text shown, every tunable, every channel value |
| `tests/` | Unit, rules, sync, simulation, UI (Playwright) and performance tests |
| `tools/recover.mjs` | The stand-alone recovery tool |

`docs/ARCHITECTURE.md` has the overview with the main flows, the module map and the how-to guides; `docs/DECISIONS.md` records every choice the plan left open.

## Development

Needs Node.js 22.18 or newer, and Java 21 or newer for the database emulator.

```bash
npm ci
npx playwright install chromium   # once, for the UI tests and the icon generator
npm run check                     # types, Svelte, lint, format, file headers
npm run test:unit
npm run test:rules                # starts the database emulator
npm run test:ui                   # builds, then Playwright inside the emulator
```

`CLAUDE.md` lists every command.
