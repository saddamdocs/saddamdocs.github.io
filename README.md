# Tamanduá

An offline-first Markdown notes web app with Obsidian-style live preview, built for Brave on Fedora
and Windows. Notes live in the browser and sync, encrypted on the device, through Tamanduá's own
Firebase Realtime Database.

**Status:** in development (see `docs/PROGRESS.md`). `PLAN.md` describes the whole app and the order it is built in.

| Channel | Address                         | Use it for                 |
| ------- | ------------------------------- | -------------------------- |
| stable  | https://tamanduanotes.github.io | Real notes, from a release |
| next    | https://saddamdocs.github.io    | Testing; follows `main`    |

In a note, a right-click opens Tamanduá's menu (Format, Paragraph, Insert, and the table's rows,
columns and sorting inside a table); Shift+F10 or the Menu key opens it at the cursor. For Brave's
own menu, with its spelling suggestions, hold Shift while you right-click.

## Opening `.md` files with Tamanduá

The installed app can open Markdown files from your computer. Each file is imported as a copy, a
note in the folder "Opened files", and opens in a new tab. Changes are saved in Tamanduá, not in
the original file; "Download .md" on the note's banner gives you the file back. Opening the same
file again, unchanged, opens the same note. Images next to the file do not come along: to bring
them, import the folder (Settings → Data → Import Markdown).

The first time, Brave may ask whether Tamanduá may open the file; allow it.

- **Fedora (Files):** right-click a `.md` file → **Open With…** → **Tamanduá**. To make it the
  default, choose it in **Open With…** and turn on "Always use for this file type".
- **Windows (Explorer):** right-click a `.md` file → **Open with** → **Choose another app** →
  **Tamanduá**. To make it the default, press **Always** (Windows 11) or tick "Always use this app
  to open .md files" (Windows 10).

If Tamanduá is not in the list, open the app once so that Brave picks up its new version, close
it, and try again. If it is still missing, reinstall it from Brave (the app's menu → Uninstall,
then install it again from the site). When uninstalling, leave "Also clear data" unticked: that
data is your notes on this device.

The full README (first use, devices, the sync key and passphrase, backups, export and import, the
recovery tool, Brave settings, shortcuts) is written in milestone M11.

## If everything else is lost

`tools/recover.mjs` rebuilds your notes as ordinary folders of `.md` files from the encrypted copy
in the database, with nothing but Node.js 20 or newer: no app, no browser.

```bash
node tools/recover.mjs --url <database address> --key <sync key> --out <empty folder>
# or, from the Firebase console's "Export JSON" of /tamandua/<key>:
node tools/recover.mjs --file vault.json --out <empty folder>
```

It asks for the passphrase on the terminal and never writes to the database.

## Development

Needs Node.js 22.18 or newer, and Java 21 or newer for the database emulator.

```bash
npm ci
npx playwright install chromium   # once, for the UI tests and the icon generator
npm run check                     # types, Svelte, lint, format
npm run test:unit
npm run test:rules                # starts the database emulator
npm run test:ui                   # builds, then Playwright inside the emulator
```

`CLAUDE.md` lists every command. `docs/ARCHITECTURE.md` maps the modules.
