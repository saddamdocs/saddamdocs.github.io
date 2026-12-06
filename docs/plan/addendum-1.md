Folded into `PLAN.md` on 6 December 2026 (revision 3, see its section 1.12). `PLAN.md` is again the single source of truth; this file is kept for the record, and for the citations in `docs/DECISIONS.md`, `docs/PROGRESS.md`, `docs/MANUAL_TESTS.md` and `tests/BASELINES.md`, which refer to its sections. Where they now live in `PLAN.md`:

| Addendum | PLAN.md |
|---|---|
| 1.3 Decisions | 12, "Confirmed for addendum 1" |
| 6.1 Selection and translucent backgrounds | 4.2 (Selection), 4.9 |
| 6.2 Lists and checkboxes, 6.3 Checked items | 4.2, 4.9, 4.13 |
| 7.1 Callouts | 4.17 |
| 7.2 Chemistry | 4.10 |
| 7.3 Wide tables and formulas | 4.19, 4.10 |
| 8.1 Commands | 4.18 |
| 8.2 Delete checked items | 4.20 |
| 8.3 Sidebar bar, 8.4 Tree | 4.22 |
| 8.5 Tabs | 4.6 |
| 8.6 Note title | 4.21 |
| 9.1 Right-click menu | 4.18, 4.14 (coloured highlights) |
| 9.2 Table operations | 4.19 |
| 10 Opening `.md` files | 4.23, 4.16 |
| 11 Additions to M11 | 7, the M11 row |
| 4.4 Baselines | 8, "Baselines" |

# Tamanduá: plan addendum 1, changes between M10 and M11

5 December 2026 · Felipe Pavan

This addendum adds seventeen changes that Felipe asked for after he accepted M10. It is an **addition to `PLAN.md`**, not a replacement: everything it does not mention stays exactly as `PLAN.md` says.

Do the six milestones below, M10a to M10f, after M10 and before M11. When the last of them is accepted, fold the changes into `PLAN.md` (section 12). Then **resume `PLAN.md` at M11**, with the additions of section 11.

Section 1 is for Felipe. Everything after it is for the implementing agent.

## 1. For Felipe

### 1.1 Before you hand it over

1. Save this file as `PLAN-ADDENDUM-1.md` at the top of the repository, next to `PLAN.md`.
2. Check that these four screenshots are in `docs/reference/` with exactly these names: `Right_click_menu.png`, `Table_menu_1.png`, `Table_menu_2.png` and `highlighted_block_code.png`. They are part of the specification: the agent builds the menus from them.
3. Tick the decisions in 1.3, or change them.
4. Paste the first prompt of section 14 into Claude Code, in the project folder.

### 1.2 What to expect

- Six short milestones, each with its own gate. M10a changes nothing you would notice. The agent studies your screenshots, answers two technical questions, and asks you to approve the menu lists, the new colours, and the result of a test of opening `.md` files from your file manager.
- You check on Fedora at every gate, as before. You check on Windows once, at the last gate of the addendum, because the right-click menu, the clipboard and opening files behave a little differently there.
- Then the agent folds everything into `PLAN.md` and continues with M11.

### 1.3 Decisions to confirm

- [x] Callouts use four colour families from the logo's palette: green for notes and tips, gold for warnings and questions, red for danger and errors, neutral for quotes and examples. An icon shows the exact type. Folding a callout open and shut (`> [!NOTE]-`) is not supported: the `-` or `+` is accepted and ignored.
- [x] Checked items use a lighter green, `#778680` in Tamanduá Light. It reaches 3.6:1 contrast on the page, below the 4.5:1 that all other text meets. This exception is deliberate.
- [x] Ctrl+\ collapses the sidebar to a thin bar instead of hiding it completely.
- [x] The note title shown at the top of a note can be edited, and editing it renames the note. A new note opens with its title selected, ready to type. A setting turns the title off.
- [x] In notes, the right-click menu is Tamanduá's own. Shift+right-click still opens the browser's menu, which is the only place where spelling suggestions appear.
- [x] "Delete checked items" keeps a checked item that still has unchecked items under it, so nothing unfinished is lost. It can be undone, and History keeps the text from before.
- [x] Opening a `.md` file with Tamanduá imports a copy into a folder named "Opened files". The original file on your computer is never changed.
- [x] Every new vault starts with two guide notes, "Tamanduá manual" and "Writing in Markdown". Existing vaults get them from Settings → About.

## 2. The requests

Felipe's list of 5 December 2026, with the id this addendum uses for each request and where it is specified.

| Id | Request | Specified in | Milestone |
|---|---|---|---|
| C1 | A button on the right of the tab bar, next to the Text colour button, that deletes all ticked items of the active note | 8.2 | M10d |
| C2 | Indent bullet points, numbered lists and checkboxes a bit | 6.2 | M10b |
| C3 | Callouts, like a code block but in another colour, for important text: `> [!NOTE] The title for the callout box`, then `> Callouts can have custom titles and formatting.` on the following lines | 7.1 | M10c |
| C4 | Is it possible to choose to open `.md` files with the installed Tamanduá, on both Windows and Linux? | 10 | M10a (spike), M10f |
| C5 | Lighter text for checked items, and a checkbox in Settings → Editor to strike them through as well | 6.3 | M10b |
| C6 | Less space between a checkbox and its text | 6.2 | M10b |
| C7 | A collapsible left sidebar, like Ctrl+\ but leaving a thin bar with an icon that brings it back to its previous size | 8.3 | M10d |
| C8 | A slightly smaller font in the vault tree | 8.4 | M10d |
| C9 | Every open note's title at the top of the note, in the style of Heading 1 | 8.6 | M10d |
| C10 | In the vault tree, the hover highlight indented on the left for items inside folders | 8.4 | M10d |
| C11 | The active tab always visible in the tab bar, also with many tabs or little space | 8.5 | M10d |
| C12 | Chemistry notation in LaTeX (mhchem) | 7.2 | M10c |
| C13 | In M11: a short manual for Tamanduá and for writing Markdown, added to every new vault; comments in the code and a high-level overview of the code and its file structure | 11 | M11 |
| C14 | A custom right-click menu in notes (`docs/reference/Right_click_menu.png`) | 9.1 | M10e |
| C15 | Adding rows and columns and sorting a table from the right-click menu (`Table_menu_1.png`, `Table_menu_2.png`) | 9.2 | M10e |
| C16 | Wide tables scroll sideways | 7.3 | M10c |
| C17 | Text selected with the mouse in a code block is invisible: the highlight is drawn behind the block's background (`highlighted_block_code.png`) | 6.1 | M10b |

## 3. How this addendum relates to PLAN.md

**What still holds.** Every rule of `PLAN.md` applies unchanged: the working and safety rules of section 10, the gate of section 7, the test layers of section 8, the comment rules, `config.ts` and `strings.ts`, and the table "Deciding versus asking". Nothing in this addendum touches the data format, the encryption, the database rules or the sync engine. If a task seems to need such a change, stop and ask.

**What changes.** Where this addendum and `PLAN.md` disagree, the addendum wins. These are the parts of `PLAN.md` it changes:

| PLAN.md | Change |
|---|---|
| 2, Non-goals, first bullet | "callouts" is removed. Folding callouts stays out. |
| 4.1, Sidebar | Ctrl+\ collapses the sidebar to a bar and expands it again (8.3). It is never hidden completely. |
| 4.1, Editor area | The right end of the tab bar holds Delete checked items, Text colour and Split, in that order (8.2). |
| 4.2, the element table | A new row for callouts (7.1). In the Task row, "Done items dim" becomes 6.3. `> [!note]` leaves the "Not supported" row. |
| 4.2, last bullet of Typing behaviour, and 5.10, Context menus | Notes get Tamanduá's own right-click menu. Shift+right-click opens the browser's (9.1). |
| 4.3, Local snapshots | A bulk edit (Delete checked items, sorting a table) always takes a snapshot first, as a merge does. |
| 4.3, a new note | While the note title is shown, a new note is named in its title (8.6), not in the tree. |
| 4.6 | Tab overflow and the "All tabs" list (8.5). |
| 4.9 | New theme variables, translucent backgrounds inside notes, and new contrast rules (6.1, 6.3, 7.1). |
| 4.10 | Chemistry (7.2). |
| 4.11 | The parity list and the print style gain callouts, chemistry, the style of checked items and the note title. |
| 4.12 | Ctrl+\ becomes "Collapse or expand the sidebar". |
| 4.13 | A new group, Settings → Editor (6.3, 8.6). |
| 4.16 | The manifest's `file_handlers`, if M10f is built (10). |
| 6.1 | Callouts are decorated in `inline.ts`; backgrounds inside notes are translucent (6.1 of this addendum). |
| 7, M11 | Section 11 of this addendum. |

**Names.** The milestones are M10a to M10f, with branches `m10a-<name>` and so on, tags `m10a` to `m10f`, and the usual milestone report, including the release recommendation. Start every `DECISIONS.md` entry made for this addendum with "A1".

## 4. Order of work, and why

### 4.1 The method

Six principles set the order.

1. **Unknowns first.** Three things are not known yet, and each could change the design: exactly what Felipe's screenshots ask for, which way of drawing backgrounds keeps the selection visible, and whether Brave lets an installed app open `.md` files. M10a answers all three, and Felipe approves the answers before any feature is built.
2. **Foundations before features.** The selection fix changes how every background inside a note is drawn, and the new list geometry moves every list. Both change many golden files and screenshot baselines. Doing them together first means those baselines change once, and callouts are built on the final way of drawing.
3. **Content before commands.** The right-click menu inserts callouts and tables and acts on tasks. What it acts on is built first (M10b, M10c), so the menu (M10e) only calls commands that already exist.
4. **One component at a time.** The sidebar, the tree, the tab bar and the note title do not depend on the editor's internals. M10d changes them together, so the tab bar is reworked once, for its overflow and for its new button.
5. **Uncertain and independent last.** Opening files from the computer depends on Brave and on two operating systems, and may be dropped. It comes last (M10f), so nothing waits for it.
6. **Documentation after features.** The guide notes describe the finished app, so they are written in M11.

### 4.2 Dependencies

```text
M10a  read the references, two spikes, swatches, Felipe approves
  |
M10b  selection fix, list and checkbox geometry, checked items, Settings → Editor
  |
M10c  callouts, chemistry, wide tables and formulas
  |
M10d  list of commands, Delete checked items, sidebar bar, tree, tabs, note title
  |
M10e  right-click menu, table operations
  |
M10f  opening .md files from the computer   (only if Felipe approves at M10a)
  |
fold into PLAN.md (section 12), then PLAN.md's M11 with the additions of section 11
```

### 4.3 Milestones

| # | Milestone | What to build | Accepted when |
|---|---|---|---|
| M10a | References and spikes | Section 5: the inventory of the four images, the spike on drawing backgrounds, the spike on opening files, facts about the current code, and colour swatches. | `docs/reference/addendum-1.md` lists every menu item with a verdict. Both spikes are written up in `DECISIONS.md`, with screenshots. Felipe approves the menu lists, the colours of 6.3 and 7.1, and whether M10f is built. Nothing visible changed on `NEXT_URL` except the probe page and the next app's file handler. |
| M10b | The editor's look | Section 6: translucent backgrounds inside notes, list and checkbox geometry, the style of checked items, and Settings → Editor with "Strike through checked items". | The case of `highlighted_block_code.png` is reproduced by a UI test and fixed. Screenshots show a selection clearly in a code block, inline code and a highlight, in both themes. The composite and contrast tests pass. The measurements of 6.2 pass at 16 px and 24 px. The setting works in the editor and in print and reaches the other device. The typing budget is met. Every baseline change is logged. Felipe approves on screen. |
| M10c | New things inside notes | Section 7: callouts, chemistry, and wide tables and formulas. | The golden and parity cases of 7.1 to 7.3 pass. The contrast test covers the callout colours. The typing budget is met with 500 callouts in the long fixture. Felipe approves callouts and chemistry on screen and in a PDF. |
| M10d | Sidebar, tree, tabs, title, Delete checked items | Section 8. | The unit tests of 8.2 and the UI tests of 8.3 to 8.6 pass, and the existing tests still pass, updated where 8.6 changes how new notes are named. Felipe approves. |
| M10e | Right-click menu and tables | Section 9. | The unit tests of `format.ts` and `tables.ts` pass. UI tests cover the menu's flows and keyboard use, Shift+right-click, and every table operation from both the rendered table and its source. Felipe compares the menus with his screenshots. |
| M10f | Opening `.md` files | Section 10, only if Felipe approved it at M10a. | The tests of section 10 pass. Felipe opens `.md` files from Files on Fedora and from Explorer on Windows. The Windows checks of every addendum milestone pass at this gate. If M10f is not built, those Windows checks move to the M10e gate. |

### 4.4 How to do each task

1. Write down the expected result first, as a test: a golden file, a parity case, a unit test of a pure function, or a Playwright measurement of positions and sizes.
2. Put the logic in pure functions wherever possible (`deleteCheckedTasks`, `parseTable`, `detectCallout`, the format transforms), with the CodeMirror and Svelte code as thin shells around them, as `PLAN.md` 6.1 does for live preview.
3. For anything visual, take a screenshot, open it, and compare it with this addendum and with the reference image. Report what you saw.
4. When a golden file or a screenshot baseline changes on purpose, change it in its own commit, and add one line to `tests/BASELINES.md`: what changed, why, and which section of this addendum asked for it. Never accept a baseline change you cannot explain.
5. Measure the typing budget of `PLAN.md` 8 at the M10b and M10c gates, because both add decorations.
6. Run `npm run check`, commit, and update `PROGRESS.md`.

## 5. M10a: references and spikes

Nothing in M10a changes what Felipe sees on `NEXT_URL`, apart from the probe page and the next app's file handler (5.3).

### 5.1 Read the reference images

Open the four images in `docs/reference/` and write `docs/reference/addendum-1.md`:

- For each image, what it shows.
- For the three menu images, every item in order, with its group, its submenu and any shortcut shown, and one verdict per item:
  - **build**, with the command it becomes;
  - **exists**, when the app already does it;
  - **not possible in a web page**, with the reason (for example the browser's spelling suggestions);
  - **outside the plan**, with the reason (for example anything about internal links, which stay a non-goal).
- For `highlighted_block_code.png`, confirm the cause described in 6.1, or describe what else the image shows.

Where an item is unclear, ask in the report instead of guessing. The lists Felipe approves at the gate are the specification of 9.1 and 9.2. The default lists there apply only where the images leave something open.

### 5.2 Spike: drawing backgrounds under a selection

On a scratch branch, give code blocks, inline code and highlights the translucent backgrounds of 6.1, and select text across them in the kitchen-sink note, in both themes. If it looks right, this is the method. If a background must stay opaque, try drawing it in a CodeMirror layer below the selection instead (`layer` in `@codemirror/view`; check the installed version's types). Record the choice and the screenshots in `DECISIONS.md`. Do not merge the scratch branch.

### 5.3 Spike: opening files from the computer

See section 10 for the background. Add a `file_handlers` entry for Markdown to **the next channel's manifest only**, and a consumer of `window.launchQueue` that shows, on screen in the probe page, the name and size of each file received and whether its text could be read. Never write file names or text to the log.

Give Felipe exact steps for Fedora and for Windows: update or reinstall the next app, then use "Open with" on a `.md` file, once with Tamanduá closed and once with it open. Record for each system:

- whether "Tamanduá (next)" appears under "Open with";
- the permission prompt;
- whether the file arrives and its text can be read;
- whether an open window receives the file or a second window opens, and whether the manifest's `launch_handler` is honoured.

M10f either builds on this or removes it.

### 5.4 Facts about the current code

Write down briefly in `PROGRESS.md`:

- how the settings dialog is grouped;
- which icon set the app uses;
- how the tab and tree menus are built, and whether they support submenus and the keyboard;
- how tasks, lists and quotes are decorated;
- how tables and block math are rendered;
- the tree's font size and row height, and the tabs' widths.

Later milestones change all of these, so the starting point is on record.

### 5.5 Colour swatches

Make a static HTML page under `docs/reference/`, outside the app, and screenshot it with Playwright. It shows the four callout families of 7.1 in both themes, each with a title, a line of body text and one selected word, and a checked task in the colour of 6.3 beside an unchecked one. Felipe approves the colours from this screenshot.

## 6. M10b: the editor's look

### 6.1 Selected text is visible everywhere (C17)

**Cause.** CodeMirror draws the selection in a layer behind the text. A background with no transparency on a line or a span (a code block, inline code, a highlight) is painted over that layer and hides the selection. CodeMirror's forum gives the fix: use partly transparent backgrounds inside the editor's content.

**Rule.** Every background drawn inside a note is translucent, so the selection shows through it. That covers code blocks, inline code, `==highlights==`, front matter, a table's source, callouts (7.1), and anything added later. Over the page it looks exactly like today's opaque colour.

- In `themes.ts`, give each such background a translucent form: a colour with an alpha whose composite over `--paper` equals the opaque value of `PLAN.md` 4.9 within one unit per channel. A unit test checks every one.
- For Tamanduá Light that means: `--panel` inside notes becomes `#D4AD63` at 25%, which gives `#F2E6CF` over the page, and `--highlight` becomes the gold `#E0A43A` at 40%. Compute Solarized's values the same way over `#fdf6e3`.
- Outside notes (tab bar, status bar, dialogs) the opaque values stay.
- If M10a chose a layer for some background (5.2), that background is drawn below the selection and keeps its opaque value.
- Widgets (rendered tables, block math, the note title) follow the same rule for any background they draw.

**Contrast while selected.** In Tamanduá Light, body text and headings keep at least 4.5:1 on every selected background. Muted, gold and red text keep at least 3:1 while selected; with the values in this addendum they stay at 3.8:1 or better, and body text at 7.5:1 or better. The contrast test of `PLAN.md` 4.9 gains these pairs: every text colour on each translucent background composited over `--paper` (4.5:1), and over `--selection` (the limits of this paragraph).

### 6.2 Lists and checkboxes (C2, C6)

- Every list item (bullets, numbers and tasks), at every level of nesting, starts **1em further right** than now. The step between nesting levels and the hanging indent of wrapped lines stay as they are. The offset is a theme variable, `--list-offset`, with a comment.
- The gap between a checkbox's right edge and the first letter of its text is **0.35em** at every font size (`--task-gap`). The checkbox stays where a bullet's dot would be.
- The same holds inside quotes and callouts, measured from the quote's text, and in print. Source mode is unchanged.
- Golden files change only where hidden ranges change. Screenshot baselines change wherever a list appears; log them (4.4).
- **Tests.** Playwright measures, at 16 px and at 24 px: the left edge of a first-level item's text minus the left edge of a paragraph (the old value plus 1em, ±1 px), and the gap from checkbox to text (0.35em, ±1 px).

### 6.3 Checked items (C5)

- The text of a checked task takes a new colour, `--text-done`: **`#778680`** in Tamanduá Light (the icon's dark green with 40% paper) and `#93a1a1` in Solarized Light. This applies to the item's own line or lines, not to items nested under it, which follow their own state.
- Bold, italic, links and other inline styles inside it keep their style and take that colour. User colours (`PLAN.md` 4.14) keep their colour. Inline code and highlights keep their backgrounds.
- **Contrast.** `#778680` reaches 3.6:1 on the page and at least 3.1:1 on code and callout backgrounds. It is a deliberate exception to the 4.5:1 rule (1.3). The contrast test checks it at 3:1 or more on `--paper` and on every translucent background composited over the page, and does not check it while selected.
- **Setting.** Settings → Editor → "Strike through checked items": off by default, synced. When it is on, the text of checked items is also struck through, in the same colour. It applies in live preview and in print. Source mode shows the raw text, as always.
- **Settings → Editor.** If the dialog has no Editor group yet, create it with this setting, and move "New tabs start in" and "Pasted images go to" into it. If an Editor group already exists, add the setting there and move nothing.
- The setting is a new key in the synced settings item. Add a test that an app which does not know a key keeps it unchanged when it rewrites the settings, because older installed versions will meet these keys too.
- Add parity cases for the colour of checked items and for the strikethrough setting.

## 7. M10c: new things inside notes

### 7.1 Callouts (C3)

**Syntax**, as Obsidian writes it:

```markdown
> [!NOTE] The title for the callout box
> Callouts can have custom titles and **formatting**.
> - and lists, code, math and tables
```

- A blockquote is a callout when its first line, after `>` and spaces, starts with `[!type]`. The type is letters, digits and hyphens, in any case. A `+` or `-` right after the `]` is accepted and ignored, because folding is not supported. The rest of the line, trimmed, is the title.
- With no title, the title is the type's name ("Note", "Warning"). An unknown type is drawn in the Note family, as Obsidian does, with its name as written, first letter capitalised, as the title.
- The body is the rest of the blockquote as the syntax tree has it, lazy continuation lines included. It may hold anything a quote may hold. A callout with no body is only its title row.
- A callout inside a callout is drawn nested.
- Detection is a pure function over the syntax tree, `detectCallout(node, state)`, in `editor/livePreview/callouts.ts`. The parser needs no change.

**Types and families**

| Family | Types | Bar | Title and icon | Background in Tamanduá Light, composite over the page | Solarized Light |
|---|---|---|---|---|---|
| Note | note, info, todo, abstract, summary, tldr, tip, hint, important, success, check, done | `--dark` | `--heading` | `#1F3A34` at 7%, giving `#EDECE6` | blue `#268bd2` |
| Warning | warning, caution, attention, question, help, faq | `--accent` | `--accent-text` | `#E0A43A` at 16%, giving `#F8EBD5` | yellow `#b58900` |
| Danger | danger, error, failure, fail, missing, bug | `--danger` | `--danger` | `#A23B2A` at 8%, giving `#F5EAE3` | red `#dc322f` |
| Quote | quote, cite, example | `--border` | `--text-muted` | `#CFC0A3` at 30%, giving `#EEE8DB` | `#93a1a1` |

- Body text is `--text` in every family.
- Each type has its own icon from the app's icon set; record the mapping in `DECISIONS.md`. If the app uses Lucide, these fit: note `pencil`, info `info`, todo `circle-check`, abstract `clipboard-list`, tip `flame`, success `check`, question `circle-help`, warning `triangle-alert`, failure `x`, danger `zap`, bug `bug`, example `list`, quote `quote`.
- The backgrounds are translucent (6.1). In Tamanduá Light, with these values, body text reaches at least 10:1 and every title at least 5.3:1 on its background. The contrast test checks body, muted and title colours on each background composited over the page and over the selection.
- Solarized Light uses its accent for the bar, the icon and the title, and that accent at 10% over `#fdf6e3` for the background. Like the rest of Solarized, it is not part of the contrast test.

**Look.** A box the width of the text column, with a 4 px bar on the left in the family's colour, rounded corners of 4 px, and the background tint. The title row shows the icon at 1em, then the title in bold in the family's title colour, at the size of body text. Padding: 0.5em above the first line and below the last, and 0.75em between the bar and the text of every line. The padding is the same whether or not the cursor is inside, so the box never jumps (rule 3 of `PLAN.md` 4.2).

**Live preview** works line by line, as quotes already do:

- Every line of the callout carries the box, through line decorations from `inline.ts`. The first line has the top padding and the rounded top, the last line the bottom padding and the rounded bottom.
- The `>` markers are hidden except on the cursor's line, as for quotes.
- On the first line, `[!type]` (with any `+` or `-`) is replaced by the icon, except when the cursor is on that line: there the raw `> [!NOTE]` shows, in muted text. The title is the line's own text, edited in place.
- Body lines render as in any quote: emphasis, lists, tasks, code, math and tables.
- Enter continues the callout with `> `, as it does in quotes.

**Print.** A markdown-it rule draws the same structure (`<div class="callout callout-note">` with the icon, title and body), in Tamanduá Light like the rest of the print. The parity cases below are added to `tests/fixtures/parity/`.

**Inserting.** A command, `insertCallout(type)`, used by the menu in M10e. With no selection, it inserts `> [!NOTE] Title` and an empty `> ` line below it, at the start of the cursor's line, with "Title" selected. With whole lines selected, it puts `> ` before each and adds the header line above them. It adds a blank line first when the line above is a paragraph.

**Export** is unchanged: the Markdown stays as Obsidian writes it, and other apps show it as an ordinary quote.

**Fixtures, golden and parity:**

- with a title and without one;
- one of each family, an unknown type, and `[!note]` in lower case;
- `+` and `-` after the type;
- an empty body;
- a list, a task, a code block, math and a table inside;
- a lazy continuation line;
- a callout straight after a paragraph, and two callouts separated by a blank line;
- a nested callout;
- `[!NOTE]` that does not start a quote, and `> \[!NOTE]` with an escaped bracket: both stay plain text.

**Performance.** Add a variant of the 10,000-line fixture with 500 callouts, and meet the typing budget on it.

### 7.2 Chemistry (C12)

- Load KaTeX's mhchem extension (`katex/contrib/mhchem`; check the path in the installed package) in the same lazily loaded chunk as KaTeX, after it. Then `\ce{...}` and `\pu{...}` work in inline and block math, in the editor and in print, and offline, because the chunk is precached.
- The extension registers itself on the `katex` module that it imports. Check that this is the same instance the app renders with, in both the editor and the print renderer.
- Keep KaTeX's options as they are. `trust` stays off.
- **Golden and parity cases:** `$\ce{H2O}$`, `$\ce{2H2 + O2 -> 2H2O}$`, `$\ce{SO4^2-}$`, `$$\ce{A <=> B}$$`, `$\pu{123 kJ/mol}$`, and `$\ce{H2O$`, which is broken and must show its source in red without throwing (`PLAN.md` 4.10).
- Record the added size in `DECISIONS.md`. The first-screen budget is not affected, because mhchem loads with KaTeX.

### 7.3 Wide tables and formulas (C16)

- A rendered table wider than the text column scrolls sideways inside its own box. The note never scrolls sideways.
- Shift+wheel and a touchpad's sideways swipe scroll the table. A soft shadow at its left or right edge shows that columns are hidden there. The scroll position is kept while the table is unchanged.
- Block math wider than the column does the same. It uses the same mechanism and is added for consistency.
- A table's source, shown while the cursor is inside it, wraps as before.
- **Print:** a wide table is fitted to the page width. Cells wrap their text, and long unbreakable words may break. Nothing is cut off.
- **Tests:** with a 12-column table and a 400-character formula in a 700 px column, the editor's scroller has no sideways overflow and each box has. Scrolling the table's box reveals its last column, and the printed page shows every column.

## 8. M10d: sidebar, tree, tabs and the note title

### 8.1 One list of commands

- Add `src/lib/commands/`: a small registry in which every user action is one entry, with an id, its label from `strings.ts`, its shortcut if it has one, `isEnabled(context)` and `run(context)`. Tab-bar buttons, shortcuts and, from M10e, menus call commands from it, never copies of their own.
- Move the existing tab-bar buttons, Text colour and Split, onto it.
- This is not a command palette, which stays a non-goal.

### 8.2 Delete checked items (C1)

- **The button** sits at the right end of the tab bar, just left of the Text colour button: the order is Delete checked items, Text colour, Split. Its icon is a checked box with a cross, from the app's icon set. Its tooltip gives the count: "Delete checked items (4)".
- It acts on the active note of the focused pane. It is disabled when the active tab is not a note, or when the note has no checked tasks.
- **What counts:** every task the editor shows as checked, that is, a list item whose marker (`-`, `*`, `+` or a number) is followed by `[x]` or `[X]`, at any depth, including inside quotes and callouts. Find them through the syntax tree, never with a regular expression, so that nothing inside code blocks, front matter or math is touched.
- **What goes:** the item's whole extent, which is its line, its continuation lines and everything nested under it.
- **The exception:** a checked item with any unchecked task anywhere under it is kept, together with everything under it, so that no unfinished task is ever deleted. The checked items under it are still considered one by one, by the same rule.
- **Tidying up:**
  - Whole lines go, line breaks included.
  - No new run of blank lines appears where there was none.
  - A numbered list that was numbered 1, 2, 3 and so on is renumbered from its first number. Any other numbering is left as typed.
- **Safety:**
  - It is one transaction, so Ctrl+Z restores everything at once.
  - A snapshot of the note is taken first (History), whatever the 10-minute limit.
  - The snackbar says "Deleted 4 checked items", with Undo. When the exception applies it adds "1 kept because it has unchecked items under it".
- **Code:** `deleteCheckedTasks(state)` returns `{changes, deleted, kept}`. It is a pure function in `editor/tasks.ts`, with unit tests for:
  - a flat list;
  - checked items under an unchecked parent;
  - an unchecked item under a checked parent, which is kept;
  - tasks in a quote and in a callout;
  - `- [x]` inside a code block, which is untouched;
  - a numbered task list;
  - a checked item with a continuation paragraph;
  - a last line with no line break;
  - a note where everything is checked, and one where nothing is.

### 8.3 The sidebar collapses to a bar (C7)

- **Two states.** Expanded, from 180 to 480 px wide as now. Collapsed: a bar 36 px wide (`--sidebar-bar-width`), on `--sidebar` with a `--border` edge, holding one button at the top, "Expand sidebar", whose tooltip is "Show sidebar (Ctrl+\)". The sidebar can no longer be hidden completely.
- **Collapse** with Ctrl+\ (or its fallback from spike B), or with a "Collapse sidebar" button at the right end of the sidebar's row of buttons. **Expand** with Ctrl+\ or the bar's button. The sidebar comes back at the width it had before.
- The state and the width are kept on this device with the workspace, and survive a reload.
- An action that needs the sidebar, such as all-notes search (Ctrl+Shift+F) or showing a note in the tree, expands it first. New note, Calendar and Settings work without expanding it.
- Any animation lasts at most 150 ms, and there is none with `prefers-reduced-motion`.
- **Tests:** collapse and expand with the button and with the shortcut; the width comes back (for example 312 px); the state survives a reload; Ctrl+Shift+F expands the sidebar; keyboard focus reaches the bar's button.

### 8.4 The tree (C8, C10)

- **Smaller text.** Tree rows (folders, notes and files) are one step smaller, about 1 px less than now (for example 14 px to 13 px), with the row height reduced in proportion (`--tree-font-size`, `--tree-row-height`). The sidebar's buttons and the vault's name keep their size. The search results that replace the tree are unchanged.
- **Indented highlight.** The hover and selection backgrounds start at the item's indentation, not at the sidebar's left edge. For an item at depth d, the background starts 4 px left of its chevron or icon and runs to the right edge. The gold bar of the selected row (`PLAN.md` 4.9) sits at that same left edge. The drop-target highlight while dragging follows the same rule. Items at the root look as they do now.
- **Tests:** for a hovered item and a selected item at depth 2, Playwright checks that the background's left edge is the row's indentation minus 4 px (±1 px). A screenshot shows a three-level tree.

### 8.5 The active tab stays visible (C11)

- Tabs shrink down to a minimum width (`--tab-min-width`, about 96 px). Long names end in "…", with the full name in the tooltip. Below that width, the row of tabs scrolls sideways.
- **The active tab is always fully visible.** After a tab is activated, opened, closed, moved or renamed, and after the pane, the split, the sidebar or the window changes size, the row scrolls just enough to show it.
- The new-tab button and the buttons at the right end (Delete checked items, Text colour, Split) stay fixed outside the scrolling row and never cover a tab.
- The mouse wheel over the row of tabs scrolls it sideways.
- When not all tabs fit, an "All tabs" button (⌄) appears at the right end of the row. It lists the pane's tabs in order, with the active one marked, and choosing one activates it. Up, Down, Enter and Escape work in the list.
- Each pane does all this on its own.
- **Tests:** with 25 notes open in a 900 px pane, the active tab's box lies inside the row's box; stepping through all 25 with Alt+PageDown keeps each one visible; the "All tabs" list activates a hidden tab; closing tabs until all fit removes the "All tabs" button.

### 8.6 The note's title at the top (C9)

- **What it is.** Every note tab shows the note's name above its text, in the style of a level-1 heading: the same font, size, weight, `--heading` colour and space below. It is aligned with the text column and follows "Readable line width". It scrolls with the note, and shows in live preview and in source mode.
- **What it is not.** It is not part of the note. It is not in the Markdown, not exported, not counted in the word count, not searched as note text, not in the text's undo history, and not selected by Ctrl+A.
- **Renaming:**
  - Clicking the title edits it.
  - Enter, or leaving the field, renames the note through the same operation as the tree's rename, with the name rules of `PLAN.md` 4.3. The tree, the tab and the window title follow.
  - An invalid name shows the reason below the title, in `--danger`. After Enter the field stays open for a correction; after leaving the field, the old name comes back and the snackbar gives the reason.
  - Escape restores the old name.
  - After Enter, the cursor goes to the start of the note's text.
- **Renames from another device** update the title at once, unless the user is editing it. Then the user's name wins when it is committed.
- **New notes.** While the title is shown, a new note opens with its title focused and "Untitled" selected, instead of the rename field in the tree.
- **Setting.** Settings → Editor → "Show note title": on by default, synced. When it is off there is no title, and new notes are named in the tree as before.
- **Print.** When the setting is on, the PDF begins with the title as a level-1 heading.
- **Building it.** Use either a block widget at the start of the document, from a state field (block widgets must come from state, `PLAN.md` 6.1), with `ignoreEvent()` returning true so CodeMirror leaves typing in the field alone; or an element above the editor's content in the same scrolling container. Decide after a short trial and record why. Check that:
  - a selection inside the field is visible (the `@codemirror/view` changelog mentions a fix for selections in focused widgets; check the installed version);
  - scroll positions restore;
  - find and replace ignore the title;
  - image height estimates still hold.
- **Tests:** the title shows the name; renaming through it updates the tree, the tab and the window title; an invalid name shows its error; Escape cancels; a new note focuses its title; with the setting off the title is gone; the word count is unchanged; the printed page starts with the title.

## 9. M10e: right-click menus and tables

### 9.1 The right-click menu in notes (C14)

- Right-clicking in a note's text opens Tamanduá's menu at the pointer instead of the browser's. **Shift+right-click** still opens the browser's own menu. A web page cannot read the browser's spelling suggestions, so that is the only way to reach them. Shift+F10 and the keyboard's Menu key open Tamanduá's menu at the cursor.
- **Contents:** the list Felipe approved at the M10a gate, from `Right_click_menu.png`. Where the image leaves something open, use this default, which follows Obsidian:
  - Cut, Copy, Paste, Paste as plain text, Select all
  - Format ▸ Bold, Italic, Strikethrough, Highlight, Inline code, Inline math, Text colour…, Clear formatting
  - Paragraph ▸ Body text, Heading 1 to Heading 6, Bullet list, Numbered list, Task list, Quote
  - Insert ▸ Link, Table, Callout ▸ (Note, Tip, Warning, Danger, Quote), Code block, Math block, Horizontal rule, Footnote
  - Delete checked items
  - Table ▸, only inside a table (9.2)
- Every item runs a command of 8.1. Its label shows the shortcut where there is one. An item that does not apply is disabled, not hidden (Cut and Copy with nothing selected).
- Right-clicking outside the current selection first moves the cursor to the click. Right-clicking inside the selection keeps it.
- **The menu itself.**
  - Up and Down move, Right opens a submenu and Left closes it, Enter runs, Escape closes.
  - It also closes on a click outside, on scrolling, and when the window loses focus.
  - It stays inside the window, opening upwards or to the left when there is no room.
  - It reuses the app's existing menu component, extended with submenus and keyboard use if it lacks them.
- **Clipboard.**
  - Cut and Copy write through `navigator.clipboard`.
  - Paste and Paste as plain text read through `navigator.clipboard.read()`, for which Chromium asks the user's permission the first time. If the permission is refused or the call fails, the snackbar says "Use Ctrl+V to paste".
  - Paste goes through the same handling as Ctrl+V: a URL over selected text becomes a link, and an image becomes a file in the vault.
  - Paste as plain text inserts the text only.
- **Commands that do not exist yet** are pure text transforms in `editor/format.ts`, each with unit tests:
  - Toggling a format marker over a selection. It removes the marker when the selection is already wrapped in it.
  - Clear formatting. It removes `**`, `*`, `_`, `~~`, `==`, backticks, `$` and colour spans inside the selection.
  - Turning lines into body text, a heading level, a list type or a quote, keeping their indentation.
  - The Insert templates. Footnote inserts `[^n]` at the cursor and `[^n]: ` at the end of the note, with the next free number.
- The README and the manual (11.1) mention Shift+right-click.

### 9.2 Table operations (C15)

- When the right-click lands on a rendered table (the cell under the pointer) or in a table's source (the cell under the cursor), the menu shows a Table submenu with the items Felipe approved from `Table_menu_1.png` and `Table_menu_2.png`. Where the images leave something open, use this default:
  - Add row above, Add row below, Move row up, Move row down, Delete row
  - Add column left, Add column right, Move column left, Move column right, Delete column
  - Align column ▸ Left, Centre, Right, None
  - Sort by this column ▸ A to Z, Z to A
  - Delete table
- The header row cannot be moved, deleted or sorted, and on the header "Add row above" is disabled. "Delete column" is disabled when one column is left.
- **Sorting** keeps the header row and is stable. If every non-empty cell of the column reads as a number (digits with an optional sign and at most one decimal point or comma), cells sort by value. Otherwise they sort as text, with `Intl.Collator(['pt', 'en'], {numeric: true, sensitivity: 'base'})`. Empty cells go last either way. A snapshot is taken before sorting (section 3).
- **Rewriting.** Every operation rewrites the table's source in one undoable transaction:
  - The table is written back with outer pipes, one space inside each cell, and the alignment row kept per column.
  - Cell contents are kept byte for byte, apart from the spaces around them. Escaped pipes stay escaped.
  - A short row is padded with empty cells. Cells beyond the header's count are kept, never dropped.
- Afterwards the cursor goes to the cell the operation affected (the new row's first cell, or the moved cell). The table then renders or shows its source by the usual reveal rules.
- **Insert table** (from Insert) adds a header row with three columns and one empty row, with the first header cell selected. It adds a blank line first when the line above is a paragraph.
- **Code:** `editor/tables.ts` has `parseTable`, `serializeTable` and one pure function per operation, with unit tests for:
  - escaped pipes, including one inside inline code;
  - empty cells and every alignment;
  - rows without outer pipes, and short and long rows;
  - sorting with accents (á, ç, ã), with decimal and negative numbers, and with numbers mixed with text;
  - a one-column table, and a table inside a quote and inside a callout.
- Editing cell by cell in the rendered table stays a non-goal. These operations change a table's structure; its text is still typed in the source.

## 10. M10f: opening .md files from the computer (C4)

**Felipe's question:** can he choose to open `.md` files with the installed Tamanduá, on Windows and on Linux?

**Short answer: probably yes.** Chromium lets an installed web app declare the file types it can open, in its manifest's `file_handlers`, on desktop systems, Linux included. The app receives the files through `window.launchQueue`, and Chromium asks the user's permission the first time. Brave is built on Chromium, but whether Brave keeps this feature, and how it appears in GNOME's "Open with" on Fedora, has not been checked. Spike 5.3 checks it, and Felipe decides at the M10a gate whether M10f is built.

**What Tamanduá does with a file, if M10f is built:**

- Notes live in the vault (`PLAN.md` 4.3), and writing back to files on disk is a non-goal because the File System Access API is off in Brave. So opening a `.md` file **imports a copy**. It becomes a new note in a folder named "Opened files", created if missing, named after the file and following the import rules of `PLAN.md` 4.15 (UTF-8 check, line endings, name rules). It opens in a new tab, with a banner: "Imported from your computer. Changes are saved in Tamanduá, not in the original file", and a "Download .md" button.
- Opening the same file again, unchanged, opens the existing copy rather than making a second one: same name and same text in "Opened files". If the text differs, the new copy gets ` (2)`.
- Images next to the file cannot be reached, so they show as missing. The banner adds: "To bring images too, import the folder (Settings → Data)".
- Several files opened at once are each imported and opened.
- **One window.** Set the manifest's `launch_handler` so that Brave hands the files to the open window, if spike 5.3 shows that it honours it. If a second window opens anyway, it reads the files, passes their names and text to the window that holds the lock over the app's `BroadcastChannel`, and then shows the usual "Tamanduá is open in another window" screen.
- **Manifest.** `file_handlers` declares `text/markdown` for `.md` and `.markdown`, in both channels' manifests; the stable app gets it with Felipe's next release. Chromium resets the permission whenever `file_handlers` changes, so do not change it casually.
- **README.** How to pick Tamanduá under "Open with" in Files on Fedora and in Explorer on Windows, and how to make it the default.
- **Tests.** A UI test feeds a fake launch (the consumer called with a `File`) and checks the import, the tab, the banner and the handling of a repeated file. A test with two pages covers the hand-over between windows. Felipe checks the real thing on Fedora and on Windows at the gate.

**If spike 5.3 fails on either system,** M10f is not built. Offer Felipe one alternative instead, for him to approve or not: importing `.md` files by dropping them on the tree, with the same import as Settings → Data. Either way, remove the spike's manifest entry and probe code when they are no longer needed.

## 11. Additions to M11 (C13)

M11 stays as `PLAN.md` describes it, with these additions.

### 11.1 Two guide notes

- **"Tamanduá manual"**, about two printed pages, covering:
  - what Tamanduá is;
  - the window: the sidebar and its bar, tabs, the split view, the status bar and the note title;
  - notes, folders, the Trash and History;
  - saving and working offline;
  - sync: the key, the passphrase, where to keep both, adding a device, and what the sync chip means;
  - export, import and the recovery tool;
  - opening files from the computer, if M10f was built;
  - the settings;
  - every shortcut, including Shift+right-click;
  - what to do when something goes wrong ("Reset app files", diagnostics).
- **"Writing in Markdown"** covers every element the app supports, each with its Markdown and a note on how it looks: headings, emphasis, highlight, lists, tasks, quotes, callouts and their types, code, tables and the table menu, links, images, math, chemistry, footnotes, text colour, horizontal rules and front matter. It ends with what is not supported (internal links, embeds, tags, comments) and why. Short examples, no theory.
- Both are in English, kept in `src/lib/vault/guides/` as `.md` files and imported as text. A test checks the manual's shortcut table against the app's own list of shortcuts, so the two cannot drift apart.
- **Every new vault** gets both, at the root, when it is created by "Start a new synced vault" or "Use only on this device for now". A device that connects to an existing vault adds nothing.
- They have **fixed ids**, `guidetamandua0000001` and `guidemarkdown0000001`, like the settings item. A vault kept only on one device that later joins a synced vault then merges them instead of making copies.
- They are ordinary notes: they can be edited, moved, deleted and synced. A later version of the app never overwrites them.
- **Settings → About → "Add the guide notes"** opens them if they exist, restores them from the Trash if they are there, and otherwise creates them again, with new ids if they were deleted forever. Felipe's existing vaults get them this way.
- "Writing in Markdown" joins the screenshot and parity tests. It must render without errors in both themes and print the same.

### 11.2 Comments and an overview of the code

- Every source file (`.ts`, `.svelte`, `.css`, scripts and workflows) starts with a header comment: what it is for, what it owns, and which modules it talks to. A check in `npm run check` lists any file without one, and there must be none.
- Bring `docs/ARCHITECTURE.md` up to date, and organise it for someone new to the code:
  1. **A one-page overview:** what the app is, its layers, and its main flows (typing to saving to sync; a change from another device to the editor; printing), as text diagrams.
  2. **The folder and file structure as it really is,** one line per folder and per main file. A test fails if a folder under `src/lib` is missing from it.
  3. **The module map:** each module's job and what it depends on.
  4. **The "how to add…" guides** of `PLAN.md` 10, plus new ones for: a callout type, a command with its menu item, a table operation, a setting in Settings → Editor, a change to a guide note, and a file type (if M10f was built).
- The README gets a short "Code tour" that points to `docs/ARCHITECTURE.md`.
- A last pass for stale comments: every comment that cites a section of `PLAN.md` or of this addendum still matches what the code does. After section 12, comments cite `PLAN.md` only.

## 12. Folding the addendum into PLAN.md

After the last addendum milestone is accepted, and before M11 starts, make one commit that:

- applies every change in the table of section 3 to `PLAN.md`'s text, and adds sections for the new features where `PLAN.md` has none (callouts, the table operations, the right-click menu, the note title, the sidebar bar, and opening files);
- adds the decisions of 1.3, as Felipe confirmed them, to `PLAN.md` section 12;
- adds the additions of section 11 to the M11 row of `PLAN.md` section 7;
- updates code comments that cite this addendum so that they cite `PLAN.md`;
- moves this file to `docs/plan/addendum-1.md`, with a first line saying when it was folded into `PLAN.md`.

Show Felipe the diff of `PLAN.md` in the report, so he knows it is again the single source of truth.

## 13. Risks

| Risk | How it shows | What to do |
|---|---|---|
| Translucent backgrounds look different from today's opaque ones | Colours inside notes shift slightly | The composite test of 6.1; a layer for any background that cannot be translucent (5.2) |
| Callout decorations slow typing in long notes | The typing budget is missed | Decorate only visible lines, as for quotes; measure with 500 callouts (7.1) |
| The custom menu hides spelling suggestions | Felipe misses them | Shift+right-click, in the README and the manual |
| Chromium asks permission to read the clipboard | Paste from the menu needs one click on a prompt | Ctrl+V always works, and the snackbar says so when the permission is refused |
| A table rewrite loses text | A cell or a row disappears | Cells are never dropped; a unit test per case; a snapshot before sorting; one undoable transaction |
| Delete checked items removes too much | An unfinished task is lost | Items with unchecked tasks under them are kept; a snapshot first; Undo |
| The note title fights CodeMirror over focus, selection or scrolling | The cursor or the selection behaves oddly | A short trial of both ways in M10d, and the checks and tests of 8.6 |
| Brave does not open files for the app, or GNOME does not list it | Tamanduá is missing from "Open with" | Settled at the M10a gate; the alternative of section 10 |
| Many baselines change in M10b | Real regressions hide among intended changes | One commit per intended change, each logged in `tests/BASELINES.md` |

## 14. Kickoff prompts

To start the addendum:

```text
Read PLAN-ADDENDUM-1.md completely, then the sections of PLAN.md that it names in its section 3. The addendum is an addition to PLAN.md: PLAN.md's working and safety rules (section 10) and its milestone gate (section 7) still apply.

Check that the four images the addendum names are in docs/reference/ and that the decisions in its section 1.3 are ticked. If not, stop and ask me.

Start with milestone M10a only: read the images, run the two spikes, record the facts about the current code, make the colour swatches, and give me the exact steps to test opening a .md file on Fedora and on Windows.

Stop at the M10a gate with the milestone report from PLAN.md section 10. Do not start M10b until I say so. Do not start PLAN.md's M11 until the addendum has been folded into PLAN.md, as its section 12 describes.
```

At the start of every later session:

```text
Read docs/PROGRESS.md and docs/DECISIONS.md, then the sections of PLAN-ADDENDUM-1.md (and of PLAN.md) that cover the next unfinished milestone.
Tell me in three lines where things stand and what you will do next, then continue.
Stop at the milestone gate.
```

After the last addendum milestone has been accepted:

```text
Fold PLAN-ADDENDUM-1.md into PLAN.md as its section 12 describes, and show me the diff of PLAN.md.
Then start PLAN.md's milestone M11, including the additions in section 11 of the addendum.
```

## Sources

Checked on 5 December 2026. Re-check anything version-specific in M10a.

- CodeMirror forum: [decoration and selection](https://discuss.codemirror.net/t/decoration-and-selection/4915) and [line background colour and selection layering](https://discuss.codemirror.net/t/line-background-color-and-selection-layering/5413): the selection is drawn behind the text, so backgrounds inside the content should be partly transparent.
- [`@codemirror/view` changelog](https://classic.yarnpkg.com/en/package/@codemirror/view): 6.34.3 stops hiding the native selection in widgets that have focus.
- [Obsidian Help: Callouts](https://help.obsidian.md/Editing+and+formatting/Callouts): the syntax, the types and their aliases, case-insensitive types, unknown types drawn as "note", nesting.
- [KaTeX's mhchem extension](https://cdn.jsdelivr.net/npm/katex@0.18.1/contrib/mhchem/README.md): `\ce` and `\pu`, loaded after KaTeX.
- [Chrome for Developers: let installed web applications be file handlers](https://developer.chrome.com/docs/capabilities/web-apis/file-handling): `file_handlers`, `launchQueue`, Chrome and Edge 102, the permission prompt, and its reset when `file_handlers` changes.
- [MDN: associate files with your PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Associate_files_with_your_PWA): Chromium-based browsers only, desktop systems only.
- [blink-dev: intent to experiment with File Handling](https://groups.google.com/a/chromium.org/g/blink-dev/c/Fb-NdCvbgmU): all desktop platforms, Linux included.
