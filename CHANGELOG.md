# Changelog

Every release of the stable channel, newest first. Each entry gives the schema version of PLAN 5.3:
an older release is safe to put back only if its schema version is the same as the current one.

## 0.2.0 (M4 and M5: live preview)

Schema version: 1, as in 0.1.0, so 0.1.0 is safe to put back. No change to the database rules.

- Live preview, the new default for each tab: Markdown is drawn as it will look (headings,
  emphasis, links, lists, task boxes, quotes, highlights, math, footnotes) and the syntax shows on
  the line you are editing. Ctrl+E switches a tab to source mode and back.
- Blocks in live preview: images from the vault, a box for a missing image, rendered tables that
  turn into their source when clicked, code blocks highlighted in their language (loaded when a
  note first uses it, available offline), front matter in a dim monospace block.
- Typing help: lists and quotes continue on Enter, Tab indents list items, Ctrl+B, Ctrl+I and
  Ctrl+K, pairs of brackets and quotes, a selection wrapped by typing a marker, a URL pasted on a
  selection becomes a link.
- Paste or drop an image into a note: it is stored as `pasted-YYYYMMDD-HHMMSS.png` beside the note,
  or in an `attachments` subfolder (Settings → Files), and linked where you pasted or dropped it.
  PNG, JPEG, GIF, WebP and SVG up to 7 MB. The image syncs to your other devices.
- A note over 500,000 characters opens as plain text, with a notice, so typing stays fast.
- "Tamanduá is ready to work offline" and "A new version is ready" no longer replace an Undo
  that is still on screen.

## 0.1.0 (M3c: the first release with sync)

Schema version: 1. Before deploying it, the database rules must be published to the production
database (PLAN 1.5).

- Notes, folders and images in a vault on this device: a tree with the Trash and Undo, the plain
  editor (source mode), saving within a second, local snapshots and History.
- Plain Markdown in and out: export of the vault or a folder to `.zip`, "Download as .md", import
  from files, a folder or a `.zip`, the export reminder.
- Sync between devices through the database, end-to-end encrypted with the vault's passphrase:
  "Start a new synced vault", "Connect to my vault" (also on a device that already has notes),
  live updates of an open note, offline edits that upload later.
- Merges: edits to different lines combine; edits to the same line keep both versions, one in a
  conflict copy with a banner. Deletions follow the folder rules, so a change made on another device
  is never lost to a deletion that had not seen it; the Trash empties itself by the database's time.
- Settings → Sync (key, device name, Check and Forget passphrase, Repair sync, Disconnect) and
  Settings → Data (export, import, Remove all data from this device).
- `tools/recover.mjs` rebuilds the `.md` files from a database export with the passphrase.

## 0.0.2 (M0 skeleton)

Schema version: 1 (no notes are stored yet).

- No change but the version number. It exists so that the "A new version is ready" prompt and
  putting an older release back can be tried on the stable channel (spike A).

## 0.0.1 (M0 skeleton)

Schema version: 1 (no notes are stored yet).

- First skeleton: the app's name, version and channel on one screen, offline after one visit,
  installable from Brave, with the "A new version is ready" prompt.
- Proves the release path: release asset, checksum, and the manual "Deploy stable" workflow.
