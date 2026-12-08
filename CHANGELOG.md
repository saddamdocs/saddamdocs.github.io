# Changelog

Every release of the stable channel, newest first. Each entry gives the schema version of PLAN 5.3: an older release is safe to put back only if its schema version is the same as the current one.

## 1.0.0 (M11: polish, guides and the first full release)

Schema version: 1, as in 0.8.0 and every release before it, so all are safe to put back. No change to the database rules. If 0.8.0 is put back: the guide notes and their `attachments` folder stay as ordinary notes and pictures; a tab comes back to its scroll in pixels, as before; a device that moved to a new key but could not yet tell the others loses "Tell the other devices now" (the move itself is done).

- Settings → Sync → "Move to a new key": a new sync key and passphrase for the whole vault, which is also how to change the passphrase. Your other devices then show "Moved · new key needed" until you give them the new key and passphrase; their notes merge in, nothing is deleted.
- Settings → About: the logo, the version, channel, commit and build date, whether storage is persistent and the space used, the advice for Brave, "Install as an app", "Add the guide notes", "Reset app files", "Copy diagnostics" (no note text, name, key or passphrase) and the third-party licences.
- Two guide notes, "Tamanduá manual" (with four pictures of the window in `attachments`) and "Writing in Markdown", in every new vault. An existing vault gets them only from "Add the guide notes"; they are ordinary notes, to edit or delete.
- Every section of Settings has a new layout: a heading with what it holds, settings grouped in boxes with a hint under each, warnings and states highlighted. A click outside Settings closes it.
- The right-click menu highlights only the entry under the pointer, at once; none until the pointer moves.
- Coming back to a tab shows the same lines at the top, also in notes with tables, headings and formulas (it could land about a page away).
- Fix: a vault started or resumed from Settings → Sync caught up after a focus or a reconnection only after a reload.
- Fix: a note made on two devices with the same id before they were connected (the guide notes) keeps both texts, one in a conflict copy, instead of the database's replacing this device's.

M10e and M10f: the right-click menu, tables, files from the computer, table of contents, a new theme)

Schema version: 1, as in 0.7.0 and every release before it, so all are safe to put back. No change to the database rules. If 0.7.0 is put back: the theme setting's new names are not known to it, so it shows its default theme, the cream one; green, yellow and red highlights show as their HTML (`<mark style=…>`); a table without a header row shows an empty header row.

- Right-click in a note opens Tamanduá's own menu: Format (bold, italic, strikethrough, highlight in gold, green, yellow or red, inline code, inline math, text colour, clear formatting), Paragraph (with a tick on the current line's kind), Insert (including callouts) and "Delete checked items". Inside a table it adds Row, Column, Sort and Delete table. Shift+F10 and the Menu key open it at the cursor; Shift+right-click still gives Brave's menu, with its spelling suggestions.
- Tables are always drawn, except in source mode; click a cell to edit it in place. Thin strips along a table's bottom and right edges add a row or a column. "Remove header" makes a table without a header row. Sorting a table keeps a History copy first, and Ctrl+Z undoes it in one step.
- Footnotes read `[1]`, raised, in the text, and `[1] Text` at the bottom; click one to see its source.
- Opening `.md` files with Tamanduá ("Open With" in Files or Explorer): the file opens in a tab as itself, outside the vault, and what you type is saved to the file, keeping its line endings. The first save asks Brave's permission ("Save changes to …?"). "Make a copy in the vault" turns it into a note in "Opened files". The sidebar lists such files under "Outside the vault" while their tabs are open. The README explains how to make Tamanduá the default for `.md` files.
- Table of contents: the button left of the Trash shows the headings of the note in front, each level indented under the one above; click one to go to it.
- Themes: the cream theme is now called "Solarized Light", unchanged, and stays the default. "Tamanduá Light" is a new, brighter theme: a page close to white, a light grey sidebar and blue accents. A device keeps the look it had.
- "Readable line width" now keeps the text column at most 750 px wide (it was 700 px).
- "Reload" on "A new version is ready" reloads the page itself if the new version has not taken over within 3 seconds.

## 0.7.0 (M10a to M10d: the editor's look, callouts, chemistry, sidebar and tabs)

Schema version: 1, as in 0.6.0 and every release before it, so all are safe to put back. No change to the database rules. The two new settings below are kept unchanged by 0.6.0. If 0.6.0 is put back while the sidebar is collapsed, the sidebar is hidden instead; Ctrl+\ brings it back.

- The note's title: the note's name shows above its text, as large as a level-1 heading. Click it to rename the note; a refused name shows its reason under it, and Escape cancels. A new note opens with "Untitled" selected in its title. The PDF starts with the title. Settings → Editor → "Show note title" turns it off.
- Callouts: Obsidian's `> [!note]`, `> [!warning]`, `> [!quote]` and the like are drawn as boxes with a coloured bar and a bold title, nested ones too, on screen and in the PDF. There are three kinds, Note, Warning and Quote; any other type is drawn as a Note with its own name as title.
- Chemistry: `\ce{2H2 + O2 -> 2H2O}` inside a formula is drawn as a reaction, offline too.
- Wide tables and formulas scroll sideways in their own box instead of widening the note. In the PDF a wide table fits the page. Table cells wrap between words.
- "Delete checked items", a button at the right end of the tab bar, removes the ticked tasks of the note. A ticked task with an unticked one under it stays. History keeps the text from before, and Undo, in the notice or with Ctrl+Z, brings everything back in one step.
- Checked tasks turn a lighter green. Settings → Editor → "Strike through checked items" also draws a line through them, in the PDF too. Lists sit a little further in, with the text closer to its checkbox.
- A selection now shows over code blocks, inline code and highlights, and covers each line's text instead of the whole width.
- The sidebar collapses to a narrow bar with its button or Ctrl+\, and comes back at the width it had. It stays collapsed after a reload.
- The tree's names are a little smaller, and a row's highlight starts at the item's indentation.
- Many tabs: tabs shrink, then the row scrolls (the mouse wheel works too), the active tab always stays in view, and a ⌄ list shows all tabs when not all fit.
- In Tamanduá Light the tab bar has the sidebar's colour.

## 0.6.0 (M10: math, text colour and PDF)

Schema version: 1, as in 0.5.0 and every release before it, so all are safe to put back. No change to the database rules.

- Math: `$...$` inside a line and `$$...$$` on lines of their own are drawn as formulas, also in tables. Put the cursor in one to edit its source. A formula that cannot be read shows its source in red; hover it for the reason. Prices such as `$5 and $10` stay text. Formulas work offline.
- Text colour: select text and pick a colour with the button at the right of the tab bar, or Alt+T. The palette has the eight Solarized colours, a field for any other colour (`268bd2`) and "Remove colour". It colours line by line and Ctrl+Z undoes it in one step. The note keeps it as `<span style="color:#rrggbb">`.
- Export to PDF: Ctrl+P, or "Export to PDF" in a tab's right-click menu, opens the print dialog with only the note: A4, in Tamanduá Light's colours whatever the theme, with its formulas, coloured code, task boxes, tables, images and footnotes. Pick "Save as PDF"; the file is named after the note.
- A tall formula inside a line (a fraction) makes its line a little taller while its source shows.

## 0.5.0 (M9: calendar)

Schema version: 1, as in 0.4.0 and every release before it, so all are safe to put back. No change to the database rules.

- A calendar with ISO week numbers, in a tab of its own: the whole year, twelve months with the week number on every row, the current week in gold (in both months when it spans two), the neighbouring months' days faint, and every other week on a light band. Links move to the previous or next year, and "Today" comes back. A line at the bottom says whether the year is a leap year, how many weeks it has, and the weekdays it starts and ends on.
- Open it with the calendar button in the sidebar, the week chip in the status bar ("WN 49") or Alt+C. It always opens on the current year. It can sit in either pane, comes back after a reload, and a note opened while it shows goes to a new tab beside it.
- The week moves on at midnight, and when you come back to the window after the computer slept.
- Settings → Appearance: "Week chip in the status bar", on by default.
- The gear in the sidebar now opens Settings on Appearance, as Ctrl+, does.

## 0.4.0 (M8: appearance and settings)

Schema version: 1, as in 0.3.0, 0.2.0 and 0.1.0, so all three are safe to put back. No change to the database rules.

- Settings has five sections: Appearance, Editor, Files, Data and Sync. Ctrl+, opens it on Appearance.
- Appearance: the theme (Tamanduá Light or Solarized Light), the font for notes (Inter, Atkinson Hyperlegible Next, Literata, Merriweather or the system font, each shown in its own font), the font size, the line height and "Readable line width". Every change shows at once, is kept after a reload, and reaches your other devices. The installed window's title bar follows the theme.
- The new fonts work offline and include accented letters and italics.
- Alt+= and Alt+- make the note's text larger and smaller; Alt+0 puts it back to 16 px. They work on a Portuguese layout and while Settings is open. Ctrl+= stays Brave's zoom.
- Editor: whether new tabs start in live preview or source, and "Always open notes in a new tab". Files: "Confirm before deleting forever" and how many days items stay in the Trash. Data: the days before the export reminder, or "Never remind me".
- If settings cannot be saved on this device, a notice says so; they still apply until you reload.
- Fixes: menus, dialogs and notices had Tamanduá's colours written into their shadows and backdrops; they now follow the theme. The system's dark mode changes nothing, as before.

## 0.3.0 (M6 and M7: tabs, split view and search)

Schema version: 1, as in 0.2.0 and 0.1.0, so both are safe to put back. No change to the database rules.

- A tab keeps its undo history while it is open: switch to another tab and back, and Ctrl+Z still undoes. Drag a tab to reorder it.
- Split view: two notes side by side, from the split button at the right of the tab bar, the tab menu ("Split right", "Move to the right pane"), Ctrl+Shift+\ or by dragging a tab to the right edge. Drag the divider to resize; double-click it to go back to half. Both panes come back when the app is opened again.
- Quick switcher (Ctrl+O): find a note by name or folder as you type, ignoring accents and case ("acao" finds "Plano de ação"). Enter opens it, Ctrl+Enter opens it in a new tab, and Enter on a name that matches nothing creates that note.
- Ctrl+click on a web or mail link opens it in a new Brave tab, from the text and from tables. Links to notes and files are never followed.
- Keyboard shortcuts across the whole window: Alt+N new note, Alt+W close tab, Alt+PageDown and Alt+PageUp next and previous tab, Alt+1 and Alt+2 left and right pane, Ctrl+S save and sync now, Ctrl+E live preview or source, Ctrl+, Settings, Ctrl+\ show or hide the sidebar. They never fire on AltGr, so characters typed with AltGr on Portuguese layouts are safe.
- Find and replace in the note (Ctrl+F, Ctrl+H): a bar with the match count, match case, whole word and regular expressions, Enter and Shift+Enter to step through the matches, Replace and Replace all. Tab goes from the find field to the replace field.
- Search all notes (Ctrl+Shift+F): results in the sidebar as you type, grouped by note with the matches marked; a click opens the note with the match selected. Every search reads the notes as they are now, including changes from your other devices; the results follow changes while they show. At most 1,000 matches, with a notice.
- Fixes: a note that was still opening could miss an edit arriving from another device; the status bar no longer shows a stray "·" when sync is off.

## 0.2.0 (M4 and M5: live preview)

Schema version: 1, as in 0.1.0, so 0.1.0 is safe to put back. No change to the database rules.

- Live preview, the new default for each tab: Markdown is drawn as it will look (headings, emphasis, links, lists, task boxes, quotes, highlights, math, footnotes) and the syntax shows on the line you are editing. Ctrl+E switches a tab to source mode and back.
- Blocks in live preview: images from the vault, a box for a missing image, rendered tables that turn into their source when clicked, code blocks highlighted in their language (loaded when a note first uses it, available offline), front matter in a dim monospace block.
- Typing help: lists and quotes continue on Enter, Tab indents list items, Ctrl+B, Ctrl+I and Ctrl+K, pairs of brackets and quotes, a selection wrapped by typing a marker, a URL pasted on a selection becomes a link.
- Paste or drop an image into a note: it is stored as `pasted-YYYYMMDD-HHMMSS.png` beside the note, or in an `attachments` subfolder (Settings → Files), and linked where you pasted or dropped it. PNG, JPEG, GIF, WebP and SVG up to 7 MB. The image syncs to your other devices.
- A note over 500,000 characters opens as plain text, with a notice, so typing stays fast.
- "Tamanduá is ready to work offline" and "A new version is ready" no longer replace an Undo that is still on screen.

## 0.1.0 (M3c: the first release with sync)

Schema version: 1. Before deploying it, the database rules must be published to the production database (PLAN 1.5).

- Notes, folders and images in a vault on this device: a tree with the Trash and Undo, the plain editor (source mode), saving within a second, local snapshots and History.
- Plain Markdown in and out: export of the vault or a folder to `.zip`, "Download as .md", import from files, a folder or a `.zip`, the export reminder.
- Sync between devices through the database, end-to-end encrypted with the vault's passphrase: "Start a new synced vault", "Connect to my vault" (also on a device that already has notes), live updates of an open note, offline edits that upload later.
- Merges: edits to different lines combine; edits to the same line keep both versions, one in a conflict copy with a banner. Deletions follow the folder rules, so a change made on another device is never lost to a deletion that had not seen it; the Trash empties itself by the database's time.
- Settings → Sync (key, device name, Check and Forget passphrase, Repair sync, Disconnect) and Settings → Data (export, import, Remove all data from this device).
- `tools/recover.mjs` rebuilds the `.md` files from a database export with the passphrase.

## 0.0.2 (M0 skeleton)

Schema version: 1 (no notes are stored yet).

- No change but the version number. It exists so that the "A new version is ready" prompt and putting an older release back can be tried on the stable channel (spike A).

## 0.0.1 (M0 skeleton)

Schema version: 1 (no notes are stored yet).

- First skeleton: the app's name, version and channel on one screen, offline after one visit, installable from Brave, with the "A new version is ready" prompt.
- Proves the release path: release asset, checksum, and the manual "Deploy stable" workflow.
