# Manual tests

Checks only a person can make (PLAN 8, "What only Felipe can check"). Each milestone adds five to ten. Run the Fedora checks at every gate; run the Windows checks after M0, M3c, M6 and M11, which include every Windows check added since the last Windows run.

NEXT_URL is https://saddamdocs.github.io and STABLE_URL is https://tamanduanotes.github.io.

GitHub Pages can take up to about 10 minutes after a deploy to serve the new files everywhere. If a check expects a new version and does not see one, wait and reopen the app.

## M0: skeleton, install, offline, release path, probes

### Before the first check (both systems)

In Brave, for both NEXT_URL and STABLE_URL: Shields panel → "Forget me when I close this site" off, and neither site on a "clear data on exit" list (PLAN 1.6).

### Fedora

- [x] **F-M0-1 Next opens.** Open NEXT_URL in a Brave tab. It shows the anteater icon, "Tamanduá (next)", version 0.0.x, channel `next`, "Online", and a link to the probe. Within a few seconds the snackbar says "Tamanduá is ready to work offline".
- [x] **F-M0-2 Install next.** Brave menu → "Install Tamanduá (next)" (in recent Brave: menu → "Save and share" or "Cast, save and share" → "Install page as app"). A window opens with a cream title bar, and "Tamanduá (next)" appears in the GNOME app grid with the anteater icon.
- [x] **F-M0-3 Offline.** Turn the network off (Wi-Fi off, or unplug). Close the installed window and open it again from the app grid. It opens and says "Offline: the app still opens from this device." Turn the network back on.
- [x] **F-M0-4 Shortcut probe, tab.** In a Brave tab, open NEXT_URL/?probe. Press every shortcut in the table once, primary and fallback. Where Brave did something of its own (a menu, a dialog, a new tab, a bookmark star, the downloads page), tick "Brave also acted". Press "Copy results" and paste the JSON into the chat.
- [x] **F-M0-5 Shortcut probe, installed window.** In the installed "Tamanduá (next)" window, click "Open the shortcut and database probe" and repeat F-M0-4. "Display mode" must say "standalone (installed app)". Copy and paste the results.
- [x] **F-M0-6 Database probe (spike D).** On the probe page, press "Send the probe request". Expected: "PASS: the database answered 401…". Paste the line into the chat whatever it says. If it fails, try once more with Shields down for the site and say which result you got.
- [x] **F-M0-7 Paste the stable workflow.** In the stable repository (`tamanduanotes/tamanduanotes.github.io`) on github.com: Add file → Create new file, name `.github/workflows/deploy.yml`, content: the whole of `deploy/stable-deploy.yml` from the source repository. Commit to `main`.
- [x] **F-M0-8 Deploy v0.0.1.** Stable repository → Actions → "Deploy stable" → Run workflow → tag `v0.0.1`. When it is green, open STABLE_URL: "Tamanduá" (no "(next)"), version 0.0.1, channel `stable`, and no probe link. STABLE_URL/?probe shows the same screen, not the probe.
- [x] **F-M0-9 Both apps side by side.** Install STABLE_URL from Brave's menu ("Install Tamanduá"). The app grid now has "Tamanduá" and "Tamanduá (next)", and both windows can be open at once.
- [x] **F-M0-10 Update prompt.** Run "Deploy stable" with `v0.0.2`. Close and reopen the installed "Tamanduá". Within a few seconds the snackbar says "A new version is ready" with "Reload". Nothing changes until you press Reload; then the version reads 0.0.2.
- [x] **F-M0-11 Put an older release back.** Run "Deploy stable" with `v0.0.1`. Reopen "Tamanduá": the prompt appears again, and after Reload the version reads 0.0.1.

### Windows (any PC with Brave)

- [x] **W-M0-1 Next opens and installs.** As F-M0-1 and F-M0-2, on Windows. The app appears in the Start menu.
- [x] **W-M0-2 Offline.** As F-M0-3 (airplane mode, or Wi-Fi off).
- [x] **W-M0-3 Shortcut probe, tab and window.** As F-M0-4 and F-M0-5. Paste both JSON results. Note anything Windows does with Alt (for example the browser menu opening).
- [x] **W-M0-4 Database probe.** As F-M0-6.
- [x] **W-M0-5 Stable app and update.** Install STABLE_URL beside the next app. Run "Deploy stable" with `v0.0.2`, reopen the stable app, take the update; then deploy `v0.0.1` again and take the update back. (Do this after the Fedora checks, or together with F-M0-10 and F-M0-11.)

## M1: vault, tree and plain editor

All at NEXT_URL in Brave, in the installed "Tamanduá (next)" window unless a check says otherwise. The next channel has no notes yet, so it opens on the welcome screen.

### Fedora

- [x] **F-M1-1 Welcome.** The app opens on the welcome screen: icon, "Tamanduá", three buttons, the first two greyed out. Choose "Use only on this device for now". The window shows the sidebar, an empty editor area and the status bar.
- [x] **F-M1-2 Build a tree.** With the sidebar buttons and the right-click menu, make folders inside folders (three levels), notes in each, and a note at the root (click the empty space under the tree first). Names with accents (ação, coração) and spaces work. Rename with F2 and with the menu. Try a name with `:` or `?`: the reason shows under the field.
- [x] **F-M1-3 Move.** Drag a note onto a folder: it moves, and the snackbar offers Undo. Drag a folder into its own subfolder: refused, with the reason.
- [x] **F-M1-4 Trash.** Delete a folder that holds notes (Delete key or menu). It disappears with its contents; Undo brings it back within 5 s. Delete it again, open the Trash (sidebar button): one entry with the date, "Linux · Brave", and the number of items inside. Restore it. Delete it again and use Delete forever: a confirmation appears first.
- [x] **F-M1-5 Typing and accents.** Open a note and type a few lines with dead keys: á ã ç ê õ, in a heading (`# Ação`), a list and a quote. Nothing jumps, no character breaks. The status bar shows "Saved" within a second and the word count. Right-click a misspelled word: Brave's own menu offers spelling suggestions.
- [x] **F-M1-6 Restart.** Close the installed window right after typing, reopen it: the same note is open with its text, the cursor where it was, and the same folders expanded.
- [x] **F-M1-7 One window.** With the app open, open NEXT_URL in a Brave tab: "Tamanduá is open in another window". Press "Use it here": the tab gets the app, the installed window shows the message. Press "Use it here" in the window to take it back.
- [x] **F-M1-8 Offline.** Turn the network off, reopen the app: the tree and the notes are all there and editable.
- [x] **F-M1-9 Look.** Compare the window with the screenshots in `docs/screenshots/m1/` and with Obsidian's proportions (tree spacing, tab bar, status bar, text column). Approve the welcome screen, the empty shell and the tree, or say what to change (PLAN 7, M1 gate). **Felipe said:** proposed change is on the Plan file M1 gate table. Done: notes flush with the folders' chevrons, and a cogwheel for Settings (DECISIONS, M1).
- [x] **F-M1-10 Sharpness.** At your 150% scaling on the 4K screen, the interface text (Inter) and the note text are sharp, and the window title reads "`<note> — Tamanduá (next)`".

## M2: saving, history, and plain Markdown in and out

At NEXT_URL in the installed "Tamanduá (next)" window. Keep a small test folder of `.md` files ready (a few notes in nested folders, a picture or two), or use an Obsidian vault copy.

### Fedora

- [x] **F-M2-1 Abrupt close.** Type a sentence, wait a second, and close the window with the window manager (or kill Brave). Reopen: the sentence is there. Brave showed no "Leave site?" prompt.
- [x] **F-M2-2 Import a folder.** Settings (gear) → Data → "Choose a folder…", pick your test folder. The summary lists what was imported and skipped. The tree shows the same nested folders. Press "Undo import" once to see everything go to the Trash, then import again.
- [x] **F-M2-3 Import a .zip and loose files.** "Choose files or a .zip…" with a `.zip` of notes, then with two loose `.md` files. Accented names arrive intact.
- [x] **F-M2-4 Export.** Settings → Data → Export vault: Brave saves `tamandua-YYYY-MM-DD.zip`. Open it in Files (GNOME): the same folders and `.md` files, empty folders kept, and the notes open in a text editor exactly as typed. "Last exported" shows the time.
- [x] **F-M2-5 Folder export and one note.** Right-click a folder → Export folder; right-click a note (or its tab) → Download as .md.
- [x] **F-M2-6 Images.** Settings → Files → "Show all files": images appear in the tree with an icon and open in the viewer. Drag a note that links to an image (`![](picture.png)`) into a folder at another depth: its link changes so it still points at the picture; Undo changes it back.
- [x] **F-M2-7 History.** Edit a note, close its tab, reopen it and edit again. Tab right-click → History: one entry ("tab closed"). Restore it, then Ctrl+Z brings back the newer text.
- [x] **F-M2-8 Reminder.** With ten or more notes and no export yet, a gold banner suggests exporting. "Later" hides it until tomorrow; "Export now" downloads the archive and hides it.
- [x] **F-M2-9 Look.** (Tree layout changed at the gate to match Obsidian's, see DECISIONS M2.) Compare with `docs/screenshots/m2/` (Settings → Data, import summary, reminder, image viewer, History, save-failed banner).

### Windows (at the M3c gate)

- [x] **W-M2-1 Export on Windows.** Export the vault and open the `.zip` in Explorer: accented names (ação, coração) are correct and every note opens in Notepad.

## M3a: sync, part 1

You need two Brave profiles on Fedora (Brave menu → Profiles → Add): your usual one, which already has the next app with test notes, and a new empty one. Use only test notes and a test passphrase.

### Before the checks: publish the rules to the test database (PLAN 1.5)

Firebase console → the **test** project (`tamandua-test`) → Build → Realtime Database → Rules. Replace everything with the contents of `database.rules.json` from the repository (identical to Appendix B) and press Publish. Do not touch the production project.

### Fedora

- [x] **F-M3a-1 Start syncing.** Profile 1, NEXT_URL: Settings → Sync → fill in a test passphrase twice → "Create the vault". The key appears in groups of four with "Copy key"; save the key and the passphrase in your password manager (Brave offers to save the form). The status bar chip goes "Syncing…" then "Synced".
- [x] **F-M3a-2 Connect.** Profile 2, NEXT_URL: "Connect to my vault", paste the key (spaces are fine), the passphrase, a device name. A wrong passphrase is refused with a message first. With the right one, the tree fills in, images included (open one with "Show all files").
- [x] **F-M3a-3 Live edits.** Open the same note in both windows. Type in profile 1: within about 5 s the text appears in profile 2 without a reload, and its cursor stays where it was. Ctrl+Z in profile 2 does not undo profile 1's typing.
- [x] **F-M3a-4 Tree changes.** Rename, create and move notes in profile 1: profile 2's tree follows within 30 s, and at once when you click into its window.
- [x] **F-M3a-5 Offline.** Turn the network off, edit in profile 1: the chip says "Offline · 1 waiting". Turn it back on: "Synced", and the edit reaches profile 2.
- [x] **F-M3a-6 A conflict waits.** Turn the network off, edit the same note in both profiles, turn it on. One profile's chip details list the note as "waiting for a merge" and nothing is lost on either side. (Merging arrives in M3b.)
- [x] **F-M3a-7 The database holds only ciphertext.** In the Firebase console → test database → Data, open `/tamandua/<your key>/items`: names and texts are unreadable base64; only ids, revisions, times, sizes and kinds are plain.
- [x] **F-M3a-8 Recovery tool.** From the repository folder, run the command below with `<key>` replaced by the key itself (32 characters, no spaces, no angle brackets; "Copy key" gives that form), and type the passphrase. The folder holds your test notes as `.md` files.

      ```bash
      node tools/recover.mjs --key <key> --out ~/recovered-test \
        --url https://tamandua-test-default-rtdb.europe-west1.firebasedatabase.app
      ```

## M3b: sync, part 2 (merges and deletions)

The same two Brave profiles and test vault as M3a; the rules have not changed, so nothing needs publishing. "Profile 1" is your usual Brave profile, "Profile 2" the one you added for M3a.

**Taking one profile offline.** Both profiles share the computer's network, so to take only one offline, use that tab's developer tools: press F12, open the **Network** tab, and in its throttling menu (it says "No throttling") choose **Offline**. Keep the developer tools open while offline; choose "No throttling" again to come back. "Both offline" can use the network switch in Fedora's top bar instead.

When you first open the new version, the note that was left "waiting for a merge" in F-M3a-6 is merged: expect one conflict copy of it, named `<note> (conflict <date> <time>, <device>)`. That is the new behaviour, not a fault.

### Fedora

- [x] **F-M3b-1 Edits to different lines merge.** Make a note with ten lines and open it in both profiles. Both offline. Profile 1: add a word at the end of line 1. Profile 2: add a word at the end of line 10. Both online, then click into each window. Within a few seconds both windows show both words, in place, with no banner and no conflict copy in the tree. Ctrl+Z in profile 2 removes only profile 2's word.
- [x] **F-M3b-2 A deliberate conflict.** Open one note in both profiles. Both offline. Change the same line differently in each. Both online, click into each window. In one profile a gold banner at the top of the note says "Another device changed the same lines of this note…", the note keeps that profile's text, and the tree has a new note named "(name) (conflict (date) (time), (other device))". "Open the other version" opens it with the other profile's text. The other profile shows the same note and the same copy, with no banner. Neither text is lost.
- [x] **F-M3b-3 History before a merge.** In the profile that showed the banner in F-M3b-2, open the note's History (tab menu): the newest entry says "before a merge" and holds that profile's text as it was just before.
- [x] **F-M3b-4 A folder deleted offline while a note in it is edited.** Make a folder with a note in it; wait for "Synced" in both. Profile 2 offline (developer tools). Profile 2: delete the folder. Profile 1: edit the note inside it and wait for "Synced". Profile 2 online. The folder and the note stay in both profiles, outside the Trash, with profile 1's edit, and profile 2's snackbar says "“folder” was not deleted: “note” inside it was changed on another device".
- [x] **F-M3b-5 The other way round.** Folder with a note, "Synced" in both. Profile 1 offline. Profile 1: edit the note. Profile 2: delete the folder and wait for "Synced". Profile 1 online. The folder comes back out of the Trash in both profiles, with profile 1's edit, and profile 1's snackbar says the folder came back from the Trash.
- [x] **F-M3b-6 An open note deleted on the other profile.** Open a note in profile 2. Delete it in profile 1. Within a few seconds profile 2's tab closes and the snackbar says "“name” was deleted on another device", with Undo. Undo brings the note back and reopens its tab, and profile 1's tree shows it again shortly after.
- [x] **F-M3b-7 Deleted forever, kept elsewhere.** Profile 2 offline. Profile 1: delete a note, then in the Trash "Delete forever". Profile 2 online. The note is in profile 2's Trash, not gone, with its text (nothing the database says deletes a note that was outside a device's Trash), and shortly after profile 1's Trash shows it again too.
- [x] **F-M3b-8 A rename and a move together.** Both offline. Profile 1: rename a note. Profile 2: move the same note into a folder. Both online, click into both: in both profiles the note has the new name and is inside the folder.

## M3c: sync, part 3 (whole-vault flows)

The rules have not changed. Use test notes and the test vault only.

### Fedora

- [x] **F-M3c-1 Connect a profile that already has notes.** In profile 2: Settings → Sync → Disconnect this device (confirm). Make two notes there of its own. Settings → Sync → "Connect to my vault instead", with the test key, the passphrase and a device name. A progress line shows, then the key panel. Profile 2 now has the vault's notes and its own two; within 30 s (or when you click into it) profile 1 has those two as well. Nothing is gone from either.
- [x] **F-M3c-2 Check passphrase.** Settings → Sync → Check passphrase: a wrong one says "The passphrase does not open this vault."; the right one says "The passphrase is right."
- [x] **F-M3c-3 Forget and resume.** "Forget the passphrase on this device": the chip says "Paused · passphrase needed" and the notes stay readable and editable. Type the passphrase in the panel → Resume: the chip goes back to "Synced", and the edits made while paused reach the other profile. Reload: still "Synced".
- [x] **F-M3c-4 Repair sync.** Settings → Sync → Repair sync: a progress line, then "Repair finished."; nothing changes in the tree and no conflict copy appears.
- [x] **F-M3c-5 Rename this device.** Settings → Sync → This device → rename and press Rename. Delete a note: the Trash shows the new device name for it, in both profiles.
- [x] **F-M3c-6 Remove all data and come back.** Export the vault first (Settings → Data). In profile 2: Settings → Data → "Remove all data from this device" → Remove. The welcome screen shows. "Connect to my vault" again: every note comes back, and profile 1 lost nothing.
- [x] **F-M3c-7 A folder deleted while a note in it is being edited, everywhere.** Repeat F-M3b-4 and F-M3b-5 once more on this version: nothing lost, the folder back where it had a change.

### Windows (with the Fedora profile 1)

On the Windows PC, in Brave, at NEXT_URL. These are the checks of the M3c gate (PLAN 7).

- [x] **W-M3c-1 Connect.** Welcome screen → "Connect to my vault" with the test key: the tree fills in, images included.
- [x] **W-M3c-2 Edits both ways.** Open the same note on Fedora and Windows. Type on one: within about 5 s it shows on the other without a reload; and the other way round.
- [x] **W-M3c-3 An offline edit.** Windows offline (airplane mode): edit a note; the chip says "Offline · 1 waiting". Back online: "Synced", and Fedora shows the edit.
- [x] **W-M3c-4 A deliberate conflict.** Both offline, change the same line differently on each, both online: one side shows the conflict banner and a copy named with the other device's name; both texts exist on both machines.
- [x] **W-M3c-5 A deletion against an edit.** Windows offline: edit a note inside a folder. Fedora: delete that folder. Windows online: the folder and the note come back on both, with the edit.
- [x] **W-M3c-6 Settings → Sync on Windows.** The key panel, Check passphrase, and Repair sync work as on Fedora.

## Release v0.1.0 (stable, your real notes)

These run on the **stable** app at STABLE_URL against the **production** database, with a **real** key and passphrase, not the test ones. The next app and the test vault are not affected.

### Before deploying

- [x] **R-0.1-1 Rules to production.** Firebase console → the **production** project → Build → Realtime Database → Rules. Replace everything with the contents of `database.rules.json` (unchanged since M3a) and press **Publish**. The Publish button is greyed afterwards, and the editor starts with `"tamandua": { "$key": {` and contains `data.child('rev').val() + 1`.

### Deploy

- [x] **R-0.1-2 Deploy stable.** The stable repository → Actions → "Deploy stable" → Run workflow → tag `v0.1.0`. The run is green.
- [x] **R-0.1-3 Update prompt.** Open the installed stable app (or STABLE_URL): "A new version is ready" → Reload. The window title reads "Tamanduá" (not "(next)").

### First use with real notes (Fedora)

- [x] **R-0.1-4 Start the real vault.** The welcome screen shows (the stable app held no notes). Choose "Start a new synced vault", name the device, and type a **new** passphrase of four or more random words, twice. Store the key and the passphrase in your password manager as a separate entry from the test ones, then "I stored them". The chip reaches "Synced".
- [x] **R-0.1-5 Only ciphertext.** Firebase console → production → Data → `tamandua` → the new key → `items`: names and texts are unreadable.
- [x] **R-0.1-6 Offline.** Turn the network off and reopen the stable app: everything is there and editable; back online, the chip returns to "Synced".
- [x] **R-0.1-7 First export.** Settings → Data → Export vault: keep the `.zip` as your first backup.

### Windows

- [x] **R-0.1-8 Second device.** On Windows, open the stable app, take the update, and "Connect to my vault" with the real key and passphrase: the notes arrive, and an edit on either machine reaches the other.

## M4: live preview, inline

At NEXT_URL in Brave on Fedora, with the test vault. Paste the kitchen-sink note (`tests/fixtures/kitchen-sink/Kitchen sink.md` in the repository) into a new note for the first checks. Images, tables, block and inline math, front matter and coloured text still show as text; they arrive in M5 and M10.

### Fedora

- [x] **F-M4-1 It renders.** With the cursor at the end of the kitchen-sink note: headings are larger and bold with no `#`; bold, italic, struck, highlighted and code text show without their markers; links show only their text, underlined in gold; bullets are dots, tasks are checkboxes, quotes have a gold bar, the `---` is a thin line, the code block is a box without its fences.
- [x] **F-M4-2 Touching reveals, and nothing jumps.** Walk the cursor through the note with the arrow keys and click into a few elements: an element's markers appear only while the cursor touches it (`#` and `>` while it is on that line); no line grows or shrinks and the text below never jumps up or down. Only the touched text itself may shift sideways.
- [x] **F-M4-3 Accented input beside hidden syntax.** With the Portuguese keyboard, type `á ã ç ê õ` with the dead keys (and Compose, if you use it): inside a heading, inside a bold word, at the start of a list item right after its hidden bullet, and right after `**bold**`. The characters come out right, the cursor stays where it was, and nothing flickers while a dead key is pending.
- [x] **F-M4-4 A dead-key backtick and quotes.** Type a backtick with its dead key followed by a space: exactly one backtick appears, or a pair with the cursor between them (auto-pairing is skipped when Brave delivers the dead key as a composition; note which one you see). Type `d'água` and `"aspas"`: the apostrophe stays single, the quotes pair.
- [x] **F-M4-5 Lists.** In a list, Enter makes the next item (the next number for `1.`, an open box for a task); Enter on an empty item ends the list. Tab and Shift+Tab move an item in and out a level. Make an item long enough to wrap: the second line starts under the text, not under the bullet.
- [x] **F-M4-6 Checkbox.** Click a task's box: it ticks and the text dims; the cursor does not move and the note saves ("Saved"). Click again to untick. Ctrl+Z undoes the tick.
- [x] **F-M4-7 Shortcuts in the editor.** Select a word: Ctrl+B bolds it and Ctrl+B again unbolds it; Ctrl+I the same for italic; Ctrl+K makes `[word]()` with the cursor in the parentheses. Select a word, type `=` twice: it is highlighted. Select a word and paste a copied `https://` address: it becomes a link.
- [x] **F-M4-8 Source mode.** Ctrl+E shows the plain Markdown of this tab with the same text and cursor; Ctrl+Z still undoes what was typed before. Ctrl+E again returns to live preview. Switch one tab to source, reload: it is still in source mode.
- [x] **F-M4-9 Sharpness at 150 %.** On the 4K screen at 150 % scaling, bullets, checkboxes and the quote bar are crisp and line up with the text.

## M5: live preview, blocks and images

At NEXT_URL in Brave on Fedora, with the test vault. For the first checks, import the kitchen-sink folder (Settings → Data → Import Markdown → Choose a folder…, and pick `tests/fixtures/kitchen-sink/` in the repository) and open "Kitchen sink". Block math and coloured text still show as text; they arrive in M10.

For F-M5-8, make the two long notes in a terminal in the repository, then import both files with Choose files or a .zip…:

```sh
node --input-type=module -e "import { largeNote } from './tests/support/largeNote.ts'; process.stdout.write(largeNote(10000))" > /tmp/long-10000.md
node --input-type=module -e "import { largeNote } from './tests/support/largeNote.ts'; process.stdout.write(largeNote(25000))" > /tmp/long-25000.md
```

### Fedora

- [x] **F-M5-1 Blocks render.** With the cursor at the top of the kitchen-sink note: the banner and the small square image are drawn; the missing image is a dashed box naming its path; the table has borders, a shaded header and the right column aligned right; the JavaScript block has coloured keywords and strings and a small `js` label at its top right; the front matter at the top is dim monospace.
- [x] **F-M5-2 Touching a block.** Click a table cell: the table turns into its Markdown source in monospace, with the cursor in the cell you clicked. Move the cursor away: the table is drawn again. Click an image: its `![](…)` line appears above it and the image stays; nothing below jumps. Scroll the whole note up and down: images do not make the page jump.
- [x] **F-M5-3 Paste a screenshot.** Take a screenshot to the clipboard (Print Screen, then copy) and press Ctrl+V on an empty line of a note: `![](pasted-….png)` is inserted and drawn, and the file appears beside the note in the tree (with "Show all files" on). Ctrl+Z removes the link; the file stays.
- [x] **F-M5-4 Drop an image.** Drag a PNG or JPEG from the Files app onto the middle of a line: its link is inserted where you dropped it and the image is drawn. Drag a PDF: a message says only images can be dropped, and the note does not change.
- [x] **F-M5-5 The image reaches the other profile.** With the test vault also open in a second Brave profile on the same note, paste an image in the first: within a few seconds the second shows the link and then the image, without reloading.
- [x] **F-M5-6 Attachments folder.** In Settings → Files, choose "A subfolder named "attachments" in the note's folder", and paste an image into a note in a folder without one: an `attachments` folder appears in that folder with the image inside, and the link starts `attachments/`.
- [x] **F-M5-7 Code highlighting offline.** Load the app once, then turn the network off (unplug, or Wi-Fi off) and reload. In a note, type a code block in a language not used yet, such as ` ```rust ` with `fn main() { let x = 1; }`: it is highlighted, and the label says `rust`.
- [x] **F-M5-8 Long notes.** Open `long-10000`: live preview is on and typing anywhere, also among the tables and images, keeps up with you. Open `long-25000`: a line above it says it is shown as plain text; typing at its end keeps up; Ctrl+E shows a message and changes nothing.
- [x] **F-M5-9 Sharpness at 150 %.** On the 4K screen at 150 % scaling, table borders, the dashed box and the code label are crisp; the images are not blurred more than their own resolution allows.

## M6: tabs, split view and navigation

At NEXT_URL with the test vault: first in a Brave tab, then in the installed window (Brave menu → Install, or the install icon in the address bar, if it is not installed yet). Make five or six notes first, two of them in a folder, one named with an accent ("Plano de ação").

### Fedora

- [x] **F-M6-1 Tabs.** Click a note, then Ctrl+click two others: three tabs. Click a note that is already open: its tab is focused, no second tab. Drag a tab to another place in the bar: a gold line shows where it lands. Middle-click a tab: it closes.
- [x] **F-M6-2 Split view.** Press the split button at the right of the tab bar: a second pane. Type in each pane; the status bar follows the pane you are in. Drag the divider: neither pane gets narrower than about a third of a laptop screen; double-click it: back to half. Drag a tab from one pane to the other, and drag the last tab out of a pane: that pane closes.
- [x] **F-M6-3 Restore.** With two panes, several tabs and the divider off-centre, close the window and open it again: the same panes, tabs, divider, active tabs and cursor positions.
- [x] **F-M6-4 Undo per tab.** Type something in a note, switch to another tab and back, and press Ctrl+Z: your typing is undone. Close the tab, reopen the note, Ctrl+Z: nothing happens.
- [x] **F-M6-5 Quick switcher.** Ctrl+O, type `acao`: "Plano de ação" is listed with "ação" in bold; Enter opens it with the cursor in the note. Ctrl+O, type part of the folder's name and part of a note's name in it: the note is found. Ctrl+O, type a name that matches nothing, Enter: a new note with that name, outside any folder.
- [x] **F-M6-6 Shortcuts in a Brave tab.** Each of these does its job and Brave does nothing of its own: Alt+N (new note), Ctrl+O (switcher), Alt+W (close tab), Alt+PageDown and Alt+PageUp (next, previous tab), Ctrl+Shift+\ (split, again to join), Alt+1 and Alt+2 (left, right pane), Ctrl+S (the chip says Synced), Ctrl+E (source mode and back), Ctrl+, (Settings), Ctrl+\
      (sidebar), Ctrl+B, Ctrl+I, Ctrl+K in a note, Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z, and F2 and Delete on a tree row.
- [x] **F-M6-7 Shortcuts in the installed window.** The same list as F-M6-6, in the installed window.
- [x] **F-M6-8 Links.** In a note, write `[site](https://example.org)`, `www.example.org`, `<mailto:you@example.org>` and `[other](Other.md)`, and a table with a link in a cell. Ctrl+click each: the web links open in a new Brave tab (from the installed window too, in Brave), the mail link opens the mail app, and the link to a note does nothing. A plain click puts the cursor in the link.
- [x] **F-M6-9 Two profiles.** With the test vault in a second profile, open a note there and keep it in the right pane here, not focused: an edit in the second profile shows in it within a few seconds.

### Windows (with a Portuguese keyboard layout)

- [x] **W-M6-1 Shortcuts in a Brave tab.** The list of F-M6-6, in a Brave tab on Windows.
- [x] **W-M6-2 Shortcuts in the installed window.** The same list, in the installed window.
- [x] **W-M6-3 AltGr types.** In a note, type the characters your layout puts on AltGr: on a Portugal layout AltGr+7, 8, 9, 0 and E give `{ [ ] }` and `€`; on a Brazilian ABNT2 layout AltGr+Q, W and E give `/ ? °`. Each types its character and nothing else happens: no new note (AltGr+N is Ctrl+Alt+N to the page), no closed tab.
- [x] **W-M6-4 Links from the installed window.** Ctrl+click a web link in the installed window: it opens in Brave.

## M7: search

At NEXT_URL with the test vault, in a Brave tab and then in the installed window. Have a few notes with Portuguese text, one of them long, and one note in a folder.

### Fedora

- [x] **F-M7-1 Find.** In a long note press Ctrl+F: a bar at the top of the note, the cursor in its field. Type a word: every match is tinted, and the field says how many ("12 matches"). Enter selects the next one ("1 of 12") and scrolls to it, Shift+Enter the previous one; past the last it wraps to the first. Escape closes the bar and you can type in the note at once.
- [x] **F-M7-2 Options.** In the bar, try "Aa" (match case), "ab" (whole word) and ".*" (regular expression, for example `^#`): the count changes each time. A broken expression such as `a(` says "Not a valid regular expression".
- [x] **F-M7-3 Replace.** Ctrl+H: a second row. Type a replacement: Enter in that row replaces the selected match and moves on; "Replace all" replaces the rest. Ctrl+Z undoes "Replace all" in one step.
- [x] **F-M7-4 Search all notes.** Press Ctrl+Shift+F from anywhere: the sidebar shows a search field in place of the tree, the cursor in it. Type a word: results appear as you type, under each note's name, with the word in bold. Click a line: the note opens with that word selected, in the middle of the window. Ctrl+click a line: it opens in a new tab.
- [x] **F-M7-5 The search sees changes.** With results showing, type the word into another note: it joins the results within about a second. Delete a note that had results: it leaves them. Escape goes back to the tree.
- [x] **F-M7-6 A change from another device.** With the test vault in a second profile, add a word there that no note here has. Back here, search for it: the note is found.
- [x] **F-M7-7 Speed and the cap.** Search for a rare word: the results come without a wait you can notice. Then search for the single letter `a`: if the vault holds more than 1,000 of them, a notice says only the first 1,000 matches are shown, and the list still appears at once.
- [x] **F-M7-8 Brave stays out of the way.** Ctrl+F, Ctrl+H and Ctrl+Shift+F, in a Brave tab and in the installed window, with the cursor in a note and with a tree row selected: Brave's own find bar, history page or other window never appears.

### Windows (run at the M11 gate, with the other checks added since M6)

- [x] **W-M7-1 Search keys.** Ctrl+F, Ctrl+H and Ctrl+Shift+F do as in F-M7-1, F-M7-3 and F-M7-4, in a Brave tab and in the installed window, and Brave does nothing of its own.

## M8: appearance and settings

At NEXT_URL with the test vault, synced with a second Brave profile: first in a Brave tab, then in the installed window. Open a long note with headings, lists, a table and a code block.

### Fedora

- [x] **F-M8-1 Both themes on screen.** Ctrl+, opens Settings on Appearance. Pick Solarized Light: the whole window changes at once, the sidebar, tabs, status bar, menus, dialogs and the code block's colours included, and the installed window's title bar too. Look around the app in each theme: approve both, or say what to change.
- [x] **F-M8-2 Fonts for notes.** Each font in the list shows its name and sample line in that font. Pick each in turn: the note changes at once; the sidebar, tabs and code keep their fonts. Accents (ação, coração) look right in every one, italics too.
- [x] **F-M8-3 Size, line height and width.** Drag the font size and the line height: the note follows as you drag. Turn "Readable line width" off: the text fills the pane; on again: a centred column.
- [x] **F-M8-4 The font-size keys.** Alt+= twice, Alt+- once, Alt+0: the note's text grows, shrinks and goes back to 16 px; nothing is typed and Brave does not zoom. Ctrl+= still zooms the whole window, as Brave's own zoom.
- [x] **F-M8-5 After a reload and offline.** Reload: every choice stays. Then turn the network off (or the Wi-Fi), reload, and pick a font you have not used yet: it still shows.
- [x] **F-M8-6 On the other device.** Change the theme, the font and the size in one profile: the other profile takes them within a few seconds, without a reload.
- [x] **F-M8-7 Dark mode does nothing.** Switch Fedora to its dark style (Settings → Appearance → Dark): Tamanduá stays light everywhere, its scrollbars, fields and menus included.
- [x] **F-M8-8 The other settings.** Editor: "New tabs start in" Source mode, then open a note in a new tab: it opens as source. Files: turn off "Confirm before deleting forever" and delete something forever from the Trash: no question. Set the Trash to 3 days: the field goes back to its value (7 is the least). Data: tick "Never remind me".

### Windows (run at the M11 gate, with the other checks added since M6)

- [x] **W-M8-1 Fonts and keys on Windows.** The font list draws each font as on Fedora ("System font" is Windows' own). Alt+=, Alt+- and Alt+0 change the size with a Portuguese layout, in a Brave tab and in the installed window, and AltGr+0 still types }.

## M9: calendar

At NEXT_URL with the test vault, synced with a second Brave profile: first in a Brave tab, then in the installed window. Keep `docs/reference/whatweekisit.jpg` (your screenshot of the reference) open beside it; `docs/screenshots/m9/` shows the calendar on the reference's day, 11 November 2026.

### Fedora

- [x] **F-M9-1 Against the reference.** Open the calendar with the sidebar's calendar button. Compare it with your screenshot: the summary line, the year links at the right, twelve months four to a row, the dark header row, the week numbers, the muted days of the neighbouring months, the current week in gold, and the facts line at the bottom. Approve it, or say what to change. At the gate Felipe asked for larger or bolder days, fainter neighbouring days, striped rows and upright month names, then for the neighbouring days and the stripes lighter still; he accepted M9 with those changes.
- [x] **F-M9-2 Today's week.** The summary names today's week and year, the status bar's chip shows the same week ("WN 49"), and that week's row is gold, in both months when it crosses a month's end (as week 49 does, 30 November to 6 December). Check the week against a calendar you trust.
- [x] **F-M9-3 Three ways in.** Alt+C from the editor, from the tree and from the Calendar itself; a click on the week chip; the sidebar button. Each shows the Calendar tab on the current year, never a second Calendar tab, and Alt+C types nothing.
- [x] **F-M9-4 Other years.** Click 2027: the months redraw, February 2027 has four rows (weeks 05 to 08), January 2027 starts with week 53, and "Today" appears. "Today" brings 2026 back. Show 2025, open a note, then the chip: the calendar is on 2026 again.
- [x] **F-M9-5 The tab.** Open a note from the tree while the Calendar shows: the note opens in a new tab beside it. Move the Calendar to the right pane (right-click its tab, "Split right"), then reload: it comes back there. Make the window narrow: three, two, then one month a row.
- [ ] **F-M9-6 The next day.** Leave the app open over midnight (or suspend the laptop and wake it the next day): the chip and the gold row have moved when you look, without a reload. On a Monday morning the week number has gone up by one. Skipped by Felipe at the gate, to report if a problem shows.
- [x] **F-M9-7 The chip's setting.** Settings → Appearance (the gear opens Appearance now): untick "Week chip in the status bar": the chip goes, on the other profile too. Alt+C still opens the calendar. Tick it again.
- [x] **F-M9-8 Solarized and offline.** In Solarized Light the calendar takes that theme's dark header and gold. With the network off, reload and open the calendar: it shows.

### Windows (run at the M11 gate, with the other checks added since M6)

- [x] **W-M9-1 Alt+C on Windows.** Alt+C opens the calendar with a Portuguese layout, in a Brave tab and in the installed window; AltGr+C still types whatever your layout puts there.

## M10: math, text colour and PDF

At NEXT_URL with the test vault, synced with a second Brave profile: first in a Brave tab, then in the installed window. Import `tests/fixtures/kitchen-sink/` (Settings → Data → "Import a folder") if the vault does not have the kitchen-sink note. `docs/screenshots/m10/` shows what to expect.

### Fedora

- [x] **F-M10-1 Formulas.** In a new note type `The area is $\pi r^2$.` and, on its own lines, `$$`, `\int_0^1 x\,dx`, `$$`. Moving the cursor away draws both; moving it into one shows its source, and the block's source shows with the formula still drawn under it. Type `It costs $5 and $10.`: it stays text. Type `$\frac{1$`: it shows in red, and hovering it shows KaTeX's message.
- [x] **F-M10-2 Formulas offline.** With the network off, reload and open the kitchen-sink note: its formulas draw (KaTeX and its fonts are precached).
- [x] **F-M10-3 Text colour.** Select a few words: the colour button at the right of the tab bar lights up. Pick red: the words turn red and the tags hide; put the cursor in them and the tags show. Select them again and press Alt+T: the palette opens with yellow ringed; the arrows move, Enter applies, Escape closes back into the note. Try the custom field with `268bd2`, then "Remove colour". Ctrl+Z undoes a colour in one step. The colour reaches the other profile.
- [x] **F-M10-4 Colour across lines.** Select from a heading over two list items and colour them: each line is coloured on its own, the `#` and `-` outside the colour.
- [x] **F-M10-5 The PDF.** Open the kitchen-sink note, press Ctrl+P: Brave's print dialog opens with only the note in it, never the app. Pick "Save as PDF": the file is named "Kitchen sink"; it is A4, with the front matter dim at the top, the headings, the coloured code block, the task boxes, the drawn formulas, the table whole, both images, the missing image named, "Red text" in red, `<b>raw HTML</b>` as text, and the footnote. Cancel or save: the app looks as before and the tab's title is back.
- [x] **F-M10-6 Export from the tab menu.** In Solarized Light, right-click a note's tab, "Export to PDF": the same dialog, the page in Tamanduá Light's colours. Type in a note and press Ctrl+P at once: the PDF has what you just typed.
- [x] **F-M10-7 Installed window.** In the installed window: Alt+T opens the palette and Ctrl+P the print dialog with the note, as in the tab.

### Windows (run at the M11 gate, with the other checks added since M6)

- [x] **W-M10-1 The PDF on Windows.** F-M10-5 in Brave on Windows: the PDF matches the Fedora one, fonts and formulas included.
- [x] **W-M10-2 Alt+T on Windows.** Alt+T opens the palette with a Portuguese layout, in a Brave tab and in the installed window; AltGr+T still types whatever your layout puts there.

## M10a: references and spikes (PLAN-ADDENDUM-1)

Nothing in the app changes at M10a, apart from what the next app does when it opens a `.md` file. That is a probe: it shows what arrives in a card at the top right and imports nothing. File names and text are never logged.

### Approvals (Fedora, from the repository; no app needed)

- [x] **F-M10a-A The menus.** Read `docs/reference/addendum-1.md`: every item of your three menu screenshots with its verdict, and seven questions at the end. Approve the lists, or say what to change, and answer the questions.
- [x] **F-M10a-B The colours.** Look at `docs/screenshots/m10a/m10a-swatches.png`: the four callout families and the checked items, in both themes. Approve, or say what to change, and answer the highlight question in DECISIONS (A1, item 3).
- [x] **F-M10a-C The selection.** Compare `docs/screenshots/m10a/m10a-spike-before-tamandua.png` with `…-after-tamandua.png` (and the Solarized pair): after, the selection shows inside the code block, the inline code and the highlight, and nothing else looks different.
- [x] **F-M10a-D Nothing else changed.** At NEXT_URL, in the installed window, use the app for a minute (open notes, type, switch tabs): it behaves as v0.6.0, and no card appears unless a file was opened with the app.

### Opening a .md file with the app (spike A1 5.3)

Prepare once on each system:

- **Get the new manifest.** The installed app reads its manifest only from time to time, so reinstall it. In the installed "Tamanduá (next)" window: the menu (⋮) → "Uninstall Tamanduá (next)…". **Leave "Also clear data" unticked**, so the test vault stays. Then open NEXT_URL in a Brave tab, take "A new version is ready" → Reload if it shows, and install again (the install icon in the address bar, or Brave's menu → "Save and share" → "Install page as app").
- **Two test files.** Make `teste-tamandua.md` holding `# Olá` and a line of text, and a second one, `segundo.md`, in your Documents folder. On Windows, save from Notepad with "Save as type: All files", so the name does not end in `.txt`.

For each check, note what the card says, and the exact wording of any prompt. The card says when the file arrived, whether the window was opened for it or was already open, and for each file its size and "text read", or the reason it could not be read.

#### Fedora (Files, Brave)

- [x] **F-M10a-1 "Open With" lists the app.** Close every Tamanduá (next) window. In Files, right-click `teste-tamandua.md` → "Open With…". Is "Tamanduá (next)" in the list? If it is not, run this in a terminal and paste the output; it shows whether Brave registered the file type: `grep -l "Tamanduá (next)" ~/.local/share/applications/*.desktop | xargs -r grep -H "MimeType"`
- [x] **F-M10a-2 With the app closed.** Choose "Tamanduá (next)". Note the permission prompt: its wording and its choices (allow, block, "remember"). Allow. Note whether a window opens, what the card says, and that the text was read.
- [x] **F-M10a-3 With the app open.** Leave that window open, on your notes (press Back if it shows the probe page). Open `segundo.md` the same way. Does the open window show the card ("This window was already open"), or does a second window open ("This window was opened for the file")? Was there a prompt this time?
- [x] **F-M10a-4 Two files at once.** Select both files in Files and open them together with the app. One card with two files, or two windows?

#### Windows (Explorer, Brave)

- [x] **W-M10a-1 "Open with" lists the app.** Close every Tamanduá (next) window. In Explorer, right-click `teste-tamandua.md` → "Open with" → "Choose another app". Is "Tamanduá (next)" in the list? Do not tick "Always use this app".
- [x] **W-M10a-2 With the app closed.** As F-M10a-2.
- [x] **W-M10a-3 With the app open.** As F-M10a-3.
- [x] **W-M10a-4 Two files at once.** As F-M10a-4.

Results to send back, for each system: listed or not; the prompt (wording, choices); whether the text was read; whether the open window received the file or a second window opened.

**Felipe's results, 5 December 2026:** listed, and the text read, on both systems (`docs/reference/open_md.png`, `open_md_windows.png`; DECISIONS A1 item 2). The probe only shows a card; opening the file as a note is M10f's work.

### After the gate answers (Fedora)

- [x] **F-M10a-E The Note colour.** Look at `docs/screenshots/m10a/m10a-swatches.png` again: three families, no icons, Note in blue in both themes. In Tamanduá Light, choose the first Note (title in `#268bd2`, 3.1:1) or the second ("proposal: darker title", `#1A6699`, 5.2:1). **Felipe chose** the darker title.
- [x] **F-M10a-F The two lines meet.** At NEXT_URL, after the update, the line under the sidebar's buttons and the line under the tab bar are one straight line, as in your `docs/reference/misalignment.png` but without the step.
- [x] **F-M10a-G A file while the app is open on a note.** Open the installed app on any note. Then, in Files, right-click any `.md` file (for example the `teste-tamandua.md` you used before) → "Open With…" → "Tamanduá (next)". Does a card "Files opened with Tamanduá (next)" appear at the top right, over the note, or does nothing seem to happen? Was there a permission prompt at any point, and what did it say? (Fedora is enough.)
- [x] **F-M10a-H The highlight colours.** In `docs/screenshots/m10a/m10a-swatches.png`, the four highlights at the bottom: gold (the plain `==text==`), green, yellow and red. Approve, or say what to change.
- [x] **F-M10a-I The tab bar's colour.** At NEXT_URL, after the update, the tab bar has the sidebar's colour, and the active tab still stands out (lighter, with its gold line).

## M10b: the editor's look (PLAN-ADDENDUM-1)

At NEXT_URL in the installed "Tamanduá (next)" window, after "A new version is ready" → Reload. Screenshots of what to expect are in `docs/screenshots/m10b/`.

### Fedora

- [x] **F-M10b-1 Selection in code.** Open a note with a code block (or the "Kitchen sink" note). With the mouse, select from the paragraph above into the middle of the code block, as in `docs/reference/highlighted_block_code.png`. The selected lines inside the block are darker gold; unselected parts of the block look as before. Select across some `inline code` and a `==highlight==`: the selection shows on them too. Repeat in Solarized Light (Settings → Appearance).
- [x] **F-M10b-2 Lists.** Bullets, numbers and tasks start a little further right than paragraphs (about one letter width more than before), at every nesting level and inside quotes. The text of a task starts close to its checkbox. A long item still wraps under its own text. Check at your usual size and after Alt+= a few times (Alt+0 resets).
- [x] **F-M10b-3 Checked items.** Tick a task: its text turns lighter green, bold and links included; an unticked item nested under it stays dark.
- [x] **F-M10b-4 Strike through.** Settings → Editor → "Strike through checked items": checked tasks are also struck through, at once. Ctrl+P → "Save as PDF": the PDF shows them lighter and struck through, nested unticked items not. Turn it off again: the line goes.
- [x] **F-M10b-5 On the other device.** With sync on, the setting changed on one device applies on the other.
- [x] **F-M10b-6 Nothing else changed.** Tab bar, sidebar, dialogs and the status bar look as at M10a. Typing in a long note feels as before.

### Windows (at the addendum's last gate)

- [x] **W-M10b-1** F-M10b-1 to F-M10b-4 in the installed window on Windows.

## M10c: new things inside notes (PLAN-ADDENDUM-1)

At NEXT_URL in the installed "Tamanduá (next)" window, after "A new version is ready" → Reload. Paste `docs/samples/M10c sample.md` (in the repository) into a new note. Screenshots of what to expect are in `docs/screenshots/m10c/`.

### Fedora

- [x] **F-M10c-1 Selection.** Select several lines with the mouse, including a short line, a long wrapped paragraph and an empty line. The gold covers each line's text and stops where the text stops, with a thin strip at each line's end; an empty line shows only the strip. Rows meet with no gap. Check in both themes (Settings → Appearance), and in a code block and a list.
- [x] **F-M10c-2 Callouts.** The Note callout is a blue box with a 4 px bar, its bold blue title, and inside it a list, a task, a code block and a formula. Warning is yellow with the title "Warning"; Quote is beige. The `[!tip]-` callout is a Note titled "A tip from Obsidian". The inner Warning sits inside the outer Note. The plain quote at the end keeps its bar.
- [x] **F-M10c-3 Editing a callout.** Click into a title: `> [!NOTE]` shows in grey before it, and the box does not move. Edit the title. Press Enter at the end of a body line: the new line starts with `> ` inside the box. Select inside a callout: the selection shows on the tint.
- [x] **F-M10c-4 Chemistry.** In the Chemistry section: H₂O, SO₄²⁻ and the reaction are drawn with subscripts, charges and arrows, and kJ/mol upright; `A <=> B` has the two half arrows. The broken `$\ce{H2O$` shows its source in red. Turn off the network, reload, and open the note again: the formulas are still drawn.
- [x] **F-M10c-5 Wide table and formula.** The table keeps readable columns and ends with a soft shadow on the right. Shift+wheel over it, or swipe sideways on the touchpad: it scrolls, and a shadow appears on the left. The note itself never scrolls sideways. Click elsewhere in the note: the table stays where you scrolled it. Click into the table: its source shows, wrapped in the column. Click out: the table is back where it was. The wide formula scrolls the same way.
- [x] **F-M10c-6 PDF.** Ctrl+P → "Save as PDF". The callouts are boxes with their bars, tints and titles, nested in the same way; the chemistry is drawn; every column of the wide table is on the page, the text wrapped in its cells.
- [x] **F-M10c-7 In Obsidian.** Open the same note in Obsidian (export the vault, or copy the Markdown): the callouts are callouts there too. (Whether Obsidian draws `\ce` depends on its own math setup; that part is for information only.)
- [x] **F-M10c-8 A formula in a callout (the gate's fix, checked at the M10d gate).** In the sample note's first callout, the reaction is drawn once, with no `$$\ce{…}$$` line above it. Click into it: the source shows, the formula stays drawn below it, and the box does not move. A formula in a plain quote still shows its source above the formula, as since M10.

### Windows (at the addendum's last gate)

- [x] **W-M10c-1** F-M10c-1, F-M10c-2, F-M10c-5 and F-M10c-6 in the installed window on Windows.

## M10d: sidebar, tree, tabs and the note title (PLAN-ADDENDUM-1)

At NEXT_URL in the installed "Tamanduá (next)" window, after "A new version is ready" → Reload. Screenshots of what to expect are in `docs/screenshots/m10d/`. F-M10c-8 above is checked at this gate too.

### Fedora

- [x] **F-M10d-1 Delete checked items.** In a note, write a few tasks: some ticked, one ticked with an unticked task under it, and a numbered list of tasks 1, 2, 3 with the middle one ticked. The first button at the right end of the tab bar (a box with a tick and a cross) says "Delete checked items (n)" when you hover over it. Click it: the ticked tasks go, the one with an unticked task under it stays, the numbered list reads 1, 2, and no new blank lines appear. The snackbar says how many went and how many were kept. Click Undo: everything is back. Do it again and press Ctrl+Z instead: everything is back in one step. Right-click the tab → History: the newest entry is the text from before. In a note with no ticked tasks, the button is grey.
- [x] **F-M10d-2 The sidebar collapses.** The button at the right end of the sidebar's row of buttons collapses it to a narrow bar with one button. Hover over that button: "Show sidebar (`Ctrl+\`)". Click it: the sidebar comes back at the width it had. `Ctrl+\` both ways. Collapse it and reload: it stays collapsed. With it collapsed, Ctrl+Shift+F opens it on the search; New note, Calendar (Alt+C) and Settings work without opening it.
- [x] **F-M10d-3 The tree.** The names in the tree are a little smaller than before. In a folder two levels deep, hover over a note and select it: the background starts just left of the item's icon, not at the sidebar's edge, and the gold bar of the selected note sits at that edge. Notes at the top level look as before. Drag a note over a folder: the outline follows the same rule.
- [x] **F-M10d-4 Many tabs.** Open about 25 notes in one pane. Tabs shrink, then the row scrolls sideways; the wheel over the row scrolls it. The active tab is always fully visible: step through all of them with Alt+PageDown, and resize the window or split the pane. The ⌄ button ("All tabs") at the right lists every tab with the active one ticked; Up, Down and Enter pick one. Close tabs until all fit: the ⌄ button goes. The + and the three buttons at the right never cover a tab.
- [x] **F-M10d-5 The note's title.** Every note shows its name above the text, as large as a level-1 heading, in live preview and in source mode (Ctrl+E). Click it, change the name and press Enter: the tree, the tab and the window's title follow, and the cursor goes to the start of the text. Try a name with `/`: the reason shows under the title in red and the field stays open; press Escape: the old name is back. Select part of the title: the selection is gold. Ctrl+A in the text does not select the title; the word count and Ctrl+F do not see it.
- [x] **F-M10d-6 New notes and the setting.** Alt+N, or the new-note button: the new note opens with "Untitled" selected in its title; type a name and press Enter, then type the text. Settings → Editor → turn off "Show note title": the titles go, and a new note is named in the tree as before. Turn it back on.
- [x] **F-M10d-7 The PDF.** Ctrl+P → "Save as PDF": the page starts with the note's name as a large heading. With "Show note title" off, it does not.
- [x] **F-M10d-8 On your other device.** Rename an open note on one device: on the other, with the same note open, the title changes too. Turn "Show note title" off on one device: it goes off on the other.

### Windows (at the addendum's last gate)

- [x] **W-M10d-1** F-M10d-2, F-M10d-4 and F-M10d-5 in the installed window on Windows.

## M10e: the right-click menu and tables (PLAN-ADDENDUM-1)

At NEXT_URL in the installed "Tamanduá (next)" window, after "A new version is ready" → Reload. Screenshots of what to expect are in `docs/screenshots/m10e/`; compare them with your own `Right_click_menu.png`, `Table_menu_1.png` and `Table_menu_2.png`.

### Fedora

- [x] **F-M10e-1 The menu.** Right-click in a note's text: Tamanduá's menu opens (Format, Paragraph, Insert, Delete checked items), not Brave's. Hover over Format: its submenu opens beside it, with icons and the shortcuts Ctrl+B, Ctrl+I and Alt+T. Right-click near the window's right and bottom edges: the menu and its submenus stay inside the window. Scroll the note or click elsewhere: the menu closes.
- [ ] **F-M10e-2 Spelling.** Type a misspelt word and hold Shift while you right-click it: Brave's own menu appears, with its spelling suggestions.
- [x] **F-M10e-3 The keyboard.** Put the cursor in a word and press Shift+F10 (and the Menu key, if your keyboard has one): the menu opens at the cursor. Down, Right, Left, Enter and Escape move through it; Escape closes it and the cursor is where it was.
- [x] **F-M10e-4 Format.** Select a word and right-click it: the selection stays. Try Bold, Strikethrough, Inline code, Inline math, then Clear formatting on a sentence that has several: the markers go. Format ▸ Highlight ▸ Green, Yellow and Red: the word gets a soft background, the same in light and dark themes; Gold is the usual `==` highlight; Remove highlight takes it off. Ctrl+P: the PDF shows the same colours. Each change is undone by one Ctrl+Z.
- [x] **F-M10e-5 Paragraph.** Right-click a heading: Paragraph ▸ has a tick on its level. Turn a few selected lines into a bullet list, a numbered list, tasks, a quote and back to body text.
- [x] **F-M10e-6 Insert.** Insert a link, a footnote, a table, a Note callout, a rule, a code block and a math block, each in the middle of a paragraph and on an empty line: each goes on its own lines and nothing runs into the text around it.
- [x] **F-M10e-7 Tables.** Right-click a cell of a drawn table: the table stays drawn and the menu shows Row, Column, the two sorts and Delete table. Try every Row and Column item; the column's alignment has a tick; items that cannot apply (moving the header, moving the last column right) are grey. Put the cursor in the table's source and do the same with Shift+F10.
- [x] **F-M10e-8 Sorting.** Sort a column of names with accents (Água, ação, casa) and one of numbers with commas (10, 2, -1,5): the order is the one you would expect, with empty cells last. Ctrl+Z restores the order in one step, and History (right-click the tab) has the text from before the sort.

### Fedora, the fixes from the first gate (6 December 2026)

Screenshots in `docs/screenshots/m10e/` (`m10e-gate-*.png`).

- [x] **F-M10e-9 Reload.** This version is installed by the old Reload, so Ctrl+F5 may be needed once. At the next "A new version is ready", press Reload with a note open and just edited: the window reloads within about 3 seconds, and the note has your last change. If it does not: before pressing Reload, open the console (Ctrl+Shift+I, Console, tick "Preserve log"), then press Reload and send me the lines starting with `Tamanduá update-`; they say where it stopped.
- [ ] **F-M10e-2 Spelling, again.** First, in Brave, open `brave://settings/languages`: is "Check for spelling errors" on, and are your languages (Portuguese, English) ticked under it? Then type a new misspelt word, such as `cassa recieve`, in a note: is it underlined in red? Is the same word underlined in another site's text box (any web form)? Tell me the three answers. Then hold Shift and right-click the word: Brave's menu, with its suggestions. Skipped by Felipe at the gate on 6 December 2026: still no underline, probably Brave itself; he checks later.
- [x] **F-M10e-10 Footnotes.** Write `Text[^1]` and, below, `[^1]: Explanation`. With the cursor elsewhere: a raised `[1]` and, below, `[1] Explanation`, with no `^` and no `:`. Click on each: its full source shows. Ctrl+E: the source everywhere.
- [x] **F-M10e-11 Tables stay drawn.** Click a cell: the table stays drawn and you type in the cell. Add words with spaces, a `|` and accents; Ctrl+Z undoes; Ctrl+B makes a selected word bold. Tab, Shift+Tab, Enter and the arrows move between cells; Tab in the last cell and Enter in the last row add a row; Up from the top row, Down from the last and Escape leave the table. From the line above, Down enters the first cell. Ctrl+E shows the table's text, and Ctrl+E again draws it.
- [x] **F-M10e-12 Add a row or a column.** Hover the table's bottom edge: a strip with `+`, "Add row below"; click it: a new row, the cursor in it. The right edge does the same for a column. A new empty row is as tall as the others.
- [x] **F-M10e-13 Without a header.** Right-click a cell ▸ Remove header: the header's text becomes the first ordinary row and no header is drawn. Ctrl+P: the PDF shows no header either. Right-click ▸ Use first row as header: it is back.

### Windows (at the addendum's last gate)

- [x] **W-M10e-1** F-M10e-1, F-M10e-2 and F-M10e-7 in the installed window on Windows.

## M10f: opening `.md` files from the computer (PLAN-ADDENDUM-1)

At NEXT_URL in the installed "Tamanduá (next)" window, after "A new version is ready" → Reload. Brave may ask for permission again, because the file handler changed. What M10f first did (a copy in "Opened files") was replaced at its gate; see the gate fixes below. Use any `.md` files, such as the `teste-tamandua.md` and `segundo.md` of M10a.

### Fedora (Files, Brave)

- [x] **F-M10f-1 With the app closed.** Close every Tamanduá (next) window. In Files, right-click `teste-tamandua.md` → "Open With…" → "Tamanduá (next)". If Brave asks for permission, note its exact wording and its choices, then allow. The app opens on the note: a tab named `teste-tamandua`, the folder "Opened files" in the tree, and a banner "Imported from your computer…" with "Download .md" and "Dismiss".
- [x] **F-M10f-2 With the app open.** Leave the window open, on another note. Open `segundo.md` the same way: it opens in a new tab of the same window, with no second window. Was there a permission prompt this time? Felipe says: No.
- [x] **F-M10f-3 The same file again.** Open `teste-tamandua.md` again: its tab comes to the front, and "Opened files" still has one `teste-tamandua`. Change the file in a text editor, save, and open it again: a second note `teste-tamandua (2)` with the new text.
- [x] **F-M10f-4 Several files.** Select two `.md` files in Files and open them together: two tabs. Type in one; the original file on the computer is unchanged. "Download .md" on the banner saves the note's text as a file.
- [x] **F-M10f-5 The icon.** Does Files show the Tamanduá page icon on `.md` files, or the default icon? (Either is fine; this is to record it.) Felipe says: default icon, not tamandua's. On Windows the icon is a blank page.
- [x] **F-M10f-6 Making it the default.** Follow the README's "Opening `.md` files with Tamanduá" for Fedora: a double-click on a `.md` file then opens it in Tamanduá. Undo it afterwards if you prefer another editor.

### Windows (Explorer, Brave)

- [x] **W-M10f-1** F-M10f-1 to F-M10f-5 in Explorer ("Open with" → "Choose another app"), with the README's Windows steps for F-M10f-6. Note the permission prompt's wording.

### Gate fixes: files outside the vault and the table of contents (Fedora)

After "A new version is ready" → Reload. Screenshots of what to expect: `docs/screenshots/m10f/m10f-outside-vault.png` and `m10f-outline.png`. Use a copy of a `.md` file you don't mind changing, such as `teste-tamandua.md`.

- [x] **F-M10f-7 The file itself.** Open `teste-tamandua.md` with Tamanduá (next). Its tab opens with the banner "This file is outside the vault. Changes are saved to the file on your computer.", and the sidebar shows "OUTSIDE THE VAULT" above "NOTES" with `teste-tamandua` under it; nothing new in "Opened files". Type a line, wait a second, and open the file in a text editor: the line is there. If Brave asks for permission to save, or the banner says "Allow saving", note the exact wording and choices, then allow. Felipe says: see /docs/reference/Brave_permission.png
- [x] **F-M10f-8 Another program's change.** With the tab still open, change the file in the text editor and save. Type in Tamanduá: the banner turns red, "Another program changed this file…", and the file keeps the text editor's version. "Overwrite the file" writes Tamanduá's text over it. Felipe says: The banner didn't show. However, when moving to another note and back, the changes done externally were incorporated in the opened file. Leave like that.
- [x] **F-M10f-9 Make a copy.** "Make a copy in the vault": the tab now shows the note `teste-tamandua` in "Opened files", the snackbar says so, and "OUTSIDE THE VAULT" disappears. Type more: the file on the computer no longer changes.
- [x] **F-M10f-10 Closing.** Open two files, then close one tab: its entry leaves the sidebar. Close the other: the heading "OUTSIDE THE VAULT" disappears too.
- [x] **F-M10f-11 Table of contents.** Open a note with headings of several levels. The button left of the Trash ("Table of contents") shows "CONTENTS" with the headings, no `#`, each level indented under the one above. A click on one puts the cursor on that heading. Add a heading: it appears a moment after you stop typing. Switch tabs: the list follows. The button again shows the tree.
- [x] **F-M10f-12 One row of buttons.** The sidebar's eight buttons still sit on one row, its line lined up with the tab bar's.

### Gate fixes on Windows (Explorer, Brave)

- [x] **W-M10f-2** F-M10f-7, F-M10f-9 and F-M10f-11 on Windows. Note any permission prompt's wording. A file with Windows line endings keeps them when saved (open it in Notepad afterwards; it should look the same).

### Second round: the new Tamanduá Light and the table of contents (Fedora)

After "A new version is ready" → Reload. Screenshots of what to expect: `docs/screenshots/m10f/m10f-theme-note.png`, `m10f-theme-calendar.png`, `m10f-theme-settings.png` and `m10f-outline.png`.

- [x] **F-M10f-13 Your theme stays.** After the update the app looks as before. In Settings → Appearance, the cream theme you use is now called "Solarized Light" and is chosen.
- [x] **F-M10f-14 The new Tamanduá Light.** Choose "Tamanduá Light": the page is close to white, the sidebar and tab bar light grey, links and ticked boxes blue, the active tab and selected note marked in blue. Look at a note with callouts, a table, code and highlights, then the calendar (current week in blue, navy header rows) and a right-click menu. Say what you would change.
- [x] **F-M10f-15 It syncs and stays.** Reload: Tamanduá Light stays. On another device synced with this one, the theme follows. Switch back to Solarized Light if you prefer it for now.
- [x] **F-M10f-16 Table of contents spacing.** In a note with several levels of headings, the table of contents leaves more room above each top-level heading, a little above each second-level one, and none above deeper ones.

## M11: polish, guides and release

At NEXT_URL, first in the installed "Tamanduá (next)" window after "A new version is ready" → Reload, with the test vault synced with a second Brave profile (profile B). Screenshots of what to expect are in `docs/screenshots/m11/`. Every check from M0 to M10f that is ticked stays as it is; these are the new ones, and the last pass before `v1.0.0`.

### Fedora

- [x] **F-M11-1 Move to a new key.** In the window, Settings → Sync → "Move to a new key". Type a new passphrase of four or more random words, twice, and press the button. Progress shows while everything uploads; then the new key shows once, with Copy. Store the new key and passphrase in your password manager (the test entry), replacing the old ones. The chip returns to "Synced".
- [x] **F-M11-2 The other device is told.** In profile B, make a small edit to a note before it notices. Within a few seconds its chip says "Moved · new key needed", and Settings → Sync asks for the new key and passphrase, with B's device name filled in. Enter them: B connects, keeps its edit, and the edit reaches the window. Nothing was lost on either side, and no note is doubled.
- [x] **F-M11-3 About.** Settings → About shows the version (0.x, "test version (next)"), the commit and the build date, whether Brave keeps the storage ("Storage is persistent" is what you want), how much it uses, and the Brave advice. In a Brave tab, "Install as an app" opens Brave's own install prompt (or names the menu item); in the installed window it says the app is installed.
- [x] **F-M11-4 Copy diagnostics.** "Copy diagnostics", then paste it into a text editor: the version, Brave, the storage state, the sync state and the recent log. No note name, no note text, no key (keys show as `<key>`), no passphrase.
- [x] **F-M11-5 Licences offline.** With the network off, the "Third-party licences" link in About opens the list of every package that ships, with its licence. Turn the network on.
- [x] **F-M11-6 Reset app files.** "Reset app files", then confirm: the window reloads within a few seconds, every note and setting is there, and the chip returns to "Synced". With the network off the button is grey.
- [x] **F-M11-7 The guides in a new vault.** In a new, empty Brave profile, open NEXT_URL and choose "Use only on this device for now": the tree shows "Tamanduá manual" and "Writing in Markdown". Read the manual: is it right, clear and about two pages (Ctrl+P shows how many)? Read "Writing in Markdown": does every example look as the text says, in both themes? Say what to change.
- [x] **F-M11-8 Add the guide notes.** In that profile, edit the manual, then delete "Writing in Markdown" and empty it from the Trash (delete forever). Settings → About → "Add the guide notes": both open in tabs, the manual first, with your edit kept; "Writing in Markdown" is back as it was.
- [x] **F-M11-9 Guides and connecting.** In that same profile, Settings → Sync → "Connect to my vault" with the test key (the new one from F-M11-1). When it is done, the test vault has one "Writing in Markdown" (not two), and the edited manual is either merged or shown beside a conflict copy: neither text is lost. Do the same check in reverse in your mind: your real vault never gets guide notes by itself, because it already exists.
- [x] **F-M11-10 Every shortcut.** With the manual's "Every shortcut" table open beside it, press each shortcut once in the installed window: each does what the table says, and Brave does nothing of its own.
- [x] **F-M11-11 Speed.** With the test vault, close and reopen the installed window: the last note is editable in about a second. Open a long note, type fast in its middle, scroll it: nothing lags or jumps. Leave the window idle for a minute: the laptop's fan and Brave's task manager (Shift+Esc) show it doing nothing.
- [x] **F-M11-12 The README.** On GitHub, read the README as a newcomer: first use, the key and passphrase, adding a device, backups, Brave settings, recovery, updates, shortcuts. Say what is unclear or missing.

### Windows (with profile B moved to the new key in F-M11-2, or connected afresh)

- [x] **W-M11-1 Moved on Windows.** If the Windows device was on the test vault before F-M11-1, it shows "Moved · new key needed"; connect it with the new key: its notes merge and nothing is lost.
- [x] **W-M11-2 About and reset on Windows.** F-M11-3, F-M11-4 and F-M11-6 in the installed window on Windows.
- [x] **W-M11-3 Guides and shortcuts on Windows.** In a new Brave profile on Windows, F-M11-7's two notes are there. Ctrl+P on "Writing in Markdown": the PDF matches the screen, formulas and callouts included. F-M11-10 with the Portuguese layout: every shortcut in the table works, and AltGr still types its characters.

### Gate fixes (Fedora, after "A new version is ready" → Reload)

- [x] **F-M11-13 About.** Settings → About: the logo and the name on top, the channel as a badge; the version, channel, commit and build date each on its own row; the storage state in a card (a green tick when persistent, amber when not yet), the space used, the Brave advice in a blue tip box; installed or not; the three tools as rows with their buttons at the right. In both themes. Say what you would change.
- [x] **F-M11-14 Click outside Settings.** Open Settings and click the dimmed window beside it: it closes. Drag the font-size slider past the dialog's edge and let go outside: it stays open.
- [x] **F-M11-15 The menu's highlight.** Right-click in a note: no entry is highlighted. Move the pointer over Format, Paragraph and Insert: the highlight follows the pointer at once, only one entry at a time, and the submenu follows a moment later. In a submenu, its entry in the menu stays highlighted. Shift+F10 still starts on Format, with the gold line.
- [x] **F-M11-16 Back to the same place.** In "Writing in Markdown", scroll to the middle (Callouts, say), click another tab, then come back: the same lines are at the top. Do it a few times, at different places and with the split view.
- [x] **F-M11-17 The manual's pictures.** In a new Brave profile, "Use only on this device for now": the tree has `attachments` beside the two guides. In the manual, "The window" shows the numbered picture, then the sidebar, tab bar and status bar pictures, each part named. Ctrl+P: the pictures are in the PDF. With Settings → Files → "Show all files", the four `.png` files show in `attachments`.
- [x] **F-M11-18 Pictures and "Add the guide notes".** In that profile, delete the manual and `attachments`, empty the Trash, then Settings → About → "Add the guide notes": the manual opens with its pictures. Connect that profile to the test vault (as F-M11-9): the test vault has one `attachments` folder with four pictures, not two of each. Your test vault made before this change gets them only from "Add the guide notes" after deleting the old manual.
- [x] **F-M11-19 Settings in the About style.** Open each section of Settings: Appearance, Editor, Files, Data and Sync each start with a heading and one line on what they hold, then small-capital group titles over cards of rows (name and hint at the left, control at the right, or a tick box at the left). Data: the export warning in an amber box; "Remove all data…" in a red-edged card. Sync, not synced: "Sync is off" as a status card, then the start form, then "Connect…". Sync, synced (the test vault): the key in a card, last sync and space as rows, then This device, Passphrase, Tools and "Stop syncing here". Every setting still works as before. In both themes. Say what you would change.

## Release v1.0.0 (stable, your real notes)

Only after Felipe accepts M11 and asks for the release. The stable app runs against the **production** database with your **real** key and passphrase.

### Before deploying

- [ ] **R-1.0-1 Export first.** In the stable app, Settings → Data → Export vault, and keep the `.zip`.
- [ ] **R-1.0-2 The rules.** `database.rules.json` is unchanged since `v0.8.0`; nothing to publish. (If the release notes say otherwise, publish them to the test database first, then production, as in R-0.1-1.)

### Deploy

- [ ] **R-1.0-3 Deploy stable.** The stable repository → Actions → "Deploy stable" → Run workflow → tag `v1.0.0`. The run is green.
- [ ] **R-1.0-4 Update prompt.** Open the installed stable app: "A new version is ready" → Reload. Settings → About shows 1.0.0, and the window title reads "Tamanduá".

### After deploying (Fedora, then Windows)

- [ ] **R-1.0-5 Your notes are untouched.** Your notes, folders and settings are as before; the chip reaches "Synced". The real vault has no guide notes (it already existed); "Add the guide notes" in About adds them if you want them.
- [ ] **R-1.0-6 Windows.** On Windows, take the update in the installed stable app: the same notes, synced both ways.
