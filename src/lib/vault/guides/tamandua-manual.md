Tamanduá is a notebook for notes written in Markdown. It runs in Brave, best installed as an app, works without a connection, and can keep your notes in step between your computers, encrypted on each device before they leave it. This note explains the app. Its companion, "Writing in Markdown", shows everything you can write in a note.

Both guides are ordinary notes: change them, move them or delete them as you like. Settings → About → "Add the guide notes" brings them back.

## The window

![The window, with numbers for the parts below](attachments/tamandua-window.png)

1. **The sidebar** on the left has buttons for a new note, a new folder, search, the calendar, the table of contents, the Trash and Settings. Below them is the tree of your folders and notes. Drag the sidebar's edge to make it wider. Ctrl+\ or the button at the right end of its row collapses it to a thin bar, and the bar's button brings it back.
2. **Tabs.** Click a note in the tree to open it in the current tab; Ctrl+click or a middle-click opens it in a new tab. Drag tabs to reorder them. When there are many they shrink and then scroll, and the ⌄ button lists them all.
3. **The split view** shows two notes side by side: click the split button at the right end of the tab bar, press Ctrl+Shift+\ or drag a tab to the right edge. Each side has its own tabs, and Alt+1 and Alt+2 move between them. Closing a side's last tab closes the split.
4. **The status bar** shows the note's path, "Saving" or "Saved", the sync chip, the word count and the week number. Click the week to open the calendar.
5. **The note's title** above its text is the note's name. Click it to rename the note. Settings → Editor → "Show note title" turns it off.
6. **The table of contents** button lists the headings of the note in front; click one to go there.
7. **Right-click** in a note opens Tamanduá's menu, with Format, Paragraph and Insert, and the table items inside a table. Shift+right-click opens the browser's own menu, which has the spelling suggestions.

The sidebar's buttons, from the left:

![The sidebar's buttons, each named](attachments/tamandua-sidebar.png)

The tab bar: tabs at the left; at the right, the buttons for the note in front.

![The tab bar, each part named](attachments/tamandua-tab-bar.png)

The status bar:

![The status bar, each part named](attachments/tamandua-status-bar.png)

## Notes, folders, the Trash and History

A new note starts as "Untitled", with the name selected so you can type its real name at once. Names cannot contain `< > : " / \ | ? *`, because every note must also be a valid file name on Windows and Linux. Drag notes and folders to move them. In the tree, F2 renames and Delete deletes; the right-click menu has the rest, such as new subfolder, duplicate and "Download as .md".

Deleted items go to the Trash, where they stay for 30 days (Settings → Files) before they are deleted forever. Right after a deletion the snackbar offers Undo, and the Trash view restores anything still in it.

Each device keeps up to 20 snapshots of every note it changes: after five quiet minutes, when a tab closes, and before a change from another device arrives. "History" in a tab's right-click menu lists them, and "Restore" puts an old version back as an ordinary edit, which you can undo.

## Saving and working offline

There is no save button. Every change is stored on this device within a second, and the status bar says "Saved". Ctrl+S saves and syncs at once. Tamanduá keeps working without a connection, and after the first visit it also opens without one.

Your notes live in Brave's storage for this site. In the Shields panel for the site, keep "Forget me when I close this site" off. In "Clear browsing data", never tick "Cookies and other site data" unless you have exported first.

## Sync

Sync is optional. Settings → Sync → "Start a new synced vault" asks for a passphrase of at least 12 characters and makes a **sync key** of 32 letters and digits. Every note is encrypted with your passphrase on this device before it is uploaded, so the database holds nothing it can read.

- **Keep both** the key and the passphrase in your password manager. Nobody can recover a forgotten passphrase.
- **Adding a device:** choose "Connect to my vault" there and enter the key and the passphrase. If that device already has notes, they are merged with the vault; nothing is deleted on either side.
- **The sync chip** in the status bar says "Synced", "Syncing…", "Offline · 3 waiting" (the changes upload when the connection returns), "Paused · passphrase needed", "Moved · new key needed" or "Sync problem". Click it for details.
- If two devices change the same lines of a note, both versions are kept: the other one becomes a note beside it, and a banner says so.
- A deletion never wins over a change that the deleting device had not seen: the changed note, and its folder, stay.
- **Move to a new key** in Settings → Sync changes the key and the passphrase. Your other devices then ask for the new ones.

## Export, import and the recovery tool

Your notes never depend on Tamanduá. Settings → Data → "Export vault" saves every note as a plain `.md` file, in its folders and with its images, in one `.zip`. The files are not encrypted. A reminder appears when your notes have changed and the last export is more than a week old. "Import Markdown" brings in a folder, a `.zip` or loose `.md` files, keeping the folders. A folder's right-click menu exports or imports just that folder.

Ctrl+P, or "Export to PDF" in a tab's right-click menu, opens the print dialog for the note in front: choose "Save as PDF" there.

If every device were lost, `tools/recover.mjs`, a small program in Tamanduá's source code, rebuilds the same folders of `.md` files from the encrypted database with your key and passphrase. The README explains how.

## Opening files from the computer

With Tamanduá installed, Files on Fedora and Explorer on Windows offer it under "Open with" for `.md` files. The file opens in a tab, outside the vault, and your changes are saved to that file. "Make a copy in the vault" turns it into an ordinary note. While such files are open, the sidebar lists them under "Outside the vault".

## Settings

Ctrl+, opens Settings. **Appearance:** the theme (Solarized Light or Tamanduá Light), the font for notes, its size, the line height and the readable line width. **Editor:** live preview or source for new tabs, opening notes in new tabs, striking through checked items, and the note title. **Files:** showing all files in the tree, where pasted images go, and the Trash. **Data:** export, import and the reminder. **Sync**, and **About**, with the version, the storage state, "Install as an app", "Add the guide notes", "Reset app files" and "Copy diagnostics". Settings sync between your devices; only the device name stays with each device.

## Every shortcut

| Keys | What they do |
| --- | --- |
| `Alt+N` | New note |
| `Ctrl+O` | Quick switcher: open a note by typing part of its name |
| `Alt+W` | Close the tab |
| `Alt+PageDown`, `Alt+PageUp` | Next tab, previous tab |
| `Ctrl+Shift+\` | Split right, or close the split |
| `Alt+1`, `Alt+2` | Focus the left pane, the right pane |
| `Ctrl+S` | Save and sync now |
| `Ctrl+E` | Switch between live preview and source |
| `Ctrl+F`, `Ctrl+H` | Find, replace in the note |
| `Ctrl+Shift+F` | Search all notes |
| `Ctrl+P` | Export the note to PDF |
| `Alt+C` | Calendar |
| `Alt+T` | Text colour for the selection |
| `Ctrl+,` | Settings |
| `Ctrl+\` | Collapse or expand the sidebar |
| `Alt+=`, `Alt+-`, `Alt+0` | Font size up, down, back to normal |
| `Ctrl+B`, `Ctrl+I`, `Ctrl+K` | Bold, italic, link |
| `Ctrl+Z`, `Ctrl+Y` or `Ctrl+Shift+Z` | Undo, redo |
| `Shift+F10`, `Menu key` | Tamanduá's menu at the cursor |
| `Shift+right-click` | The browser's own menu, with spelling suggestions |
| `F2`, `Delete` | Rename, delete (in the tree) |

Inside a table, Tab and Shift+Tab move between cells and Enter goes to the cell below. In the quick switcher and the tree, Ctrl+Enter opens in a new tab.

## When something goes wrong

- **"Sync problem":** click the chip. Retry is often enough. "Repair sync" in Settings → Sync downloads the vault again and merges it with this device, deleting nothing.
- **A note did not save:** a banner offers Retry and "Export now". Export first, then free some disk space.
- **"Tamanduá is open in another window":** only one window edits at a time. "Use it here" brings it to this one.
- **The app misbehaves after an update:** Settings → About → "Reset app files" loads the app again. Your notes stay.
- **A forgotten passphrase:** a device that still syncs can use "Move to a new key" to set a new one. Without such a device, only your exports are left, which is why the export reminder exists.
- **The notes are gone from a device,** because its browser data was cleared: "Connect to my vault" brings back everything that reached the database. Without sync, import your last export.
- **To report a problem:** Settings → About → "Copy diagnostics" copies what helps, and never your notes.
