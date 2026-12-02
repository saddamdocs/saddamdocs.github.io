# Changelog

Every release of the stable channel, newest first. Each entry gives the schema version of PLAN 5.3:
an older release is safe to put back only if its schema version is the same as the current one.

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
