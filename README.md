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
