# Reference images of plan addendum 1

M10a, PLAN-ADDENDUM-1 section 5.1. Read on 5 December 2026. The lists below become the
specification of the addendum's 9.1 (the right-click menu) and 9.2 (table operations) once Felipe
approves them at the M10a gate. Where an image leaves something open, the addendum's default list
applies, and the questions at the end say where that is.

Verdicts:

- **build**: becomes a command of the registry of addendum 8.1, with the name given;
- **exists**: the app already does it (the command reuses that code);
- **not possible in a web page**: with the reason;
- **outside the plan**: with the reason.

All four images are Obsidian's light theme on Windows (Segoe-like interface font), except
`highlighted_block_code.png`, which is Tamanduá.

## Right_click_menu.png

Four crops of Obsidian's editor menu, put side by side on white:

- top left: three items of the main menu, each opening a submenu (`>`), each with a 16 px icon:
  Format, Paragraph, Insert. A separator line shows under Insert, and the crop cuts off whatever
  is above Format and below the separator;
- "Format", "Paragraph" and "Insert": each submenu on its own, under a bold caption that Felipe
  added. Format and Paragraph show their rounded bottom edge, so they are complete; the Insert crop
  ends at "Math block" without an edge, so items below it may be cut off.

Every item has a line icon at its left (Lucide icons, which Obsidian uses). No item shows a
shortcut. Separators split each submenu into groups.

### Main menu (only these three are visible)

| # | Item | Group | Submenu | Shortcut shown | Verdict |
|---|---|---|---|---|---|
| 1 | Format | 1 | yes | none | **build**: opens the Format submenu |
| 2 | Paragraph | 1 | yes | none | **build**: opens the Paragraph submenu |
| 3 | Insert | 1 | yes | none | **build**: opens the Insert submenu |

What comes above and below them is cut off, so the addendum's default fills in: Cut, Copy, Paste,
Paste as plain text and Select all above, then a separator; Delete checked items, and Table (only
inside a table), below. See question 1.

### Format

| # | Item | Group | Submenu | Shortcut shown | Verdict |
|---|---|---|---|---|---|
| 1 | Bold | 1 | no | none | **exists** (Ctrl+B, `toggleEmphasis` in `editor/typing.ts`, already a toggle): `format.bold` |
| 2 | Italic | 1 | no | none | **exists** (Ctrl+I, the same function): `format.italic` |
| 3 | Strikethrough | 1 | no | none | **build**: `format.strikethrough`, toggles `~~` |
| 4 | Highlight | 1 | **yes** (`>`) | none | **build**: `format.highlight`, toggles `==`. The image shows a submenu whose content is not visible; see question 2 |
| 5 | Code | 2 | no | none | **build**: `format.inlineCode`, toggles backticks |
| 6 | Math | 2 | no | none | **build**: `format.inlineMath`, toggles `$` |
| 7 | Comment | 2 | no | none | **outside the plan**: `%%comment%%` is in PLAN 4.2's "Not supported" row and stays plain text, so the app would write syntax it does not understand |
| 8 | Clear formatting | 3 | no | none | **build**: `format.clear`, removes `**`, `*`, `_`, `~~`, `==`, backticks, `$` and colour spans inside the selection |

The addendum's default also has "Text colour…" in Format. The image does not show it; the app has
it (Alt+T and the tab-bar button). See question 2.

### Paragraph

| #   | Item          | Group | Submenu | Shortcut shown | Verdict                                                                                                                                                                                        |
| --- | ------------- | ----- | ------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Bullet list   | 1     | no      | none           | **build**: `paragraph.bulletList`                                                                                                                                                              |
| 2   | Numbered list | 1     | no      | none           | **build**: `paragraph.numberedList`                                                                                                                                                            |
| 3   | Task list     | 1     | no      | none           | **build**: `paragraph.taskList`                                                                                                                                                                |
| 4   | Heading 1     | 2     | no      | none           | **build**: `paragraph.heading1`                                                                                                                                                                |
| 5   | Heading 2     | 2     | no      | none           | **build**: `paragraph.heading2`                                                                                                                                                                |
| 6   | Heading 3     | 2     | no      | none           | **build**: `paragraph.heading3`                                                                                                                                                                |
| 7   | Heading 4     | 2     | no      | none           | **build**: `paragraph.heading4`                                                                                                                                                                |
| 8   | Heading 5     | 2     | no      | none           | **build**: `paragraph.heading5`                                                                                                                                                                |
| 9   | Heading 6     | 2     | no      | none           | **build**: `paragraph.heading6`                                                                                                                                                                |
| 10  | Body          | 2     | no      | none           | **build**: `paragraph.body`. It carries a tick at the right in the image: the menu marks the type of the cursor's line, so menu items need a "checked" state, which the app's menu lacks today |
| 11  | Quote         | 3     | no      | none           | **build**: `paragraph.quote`                                                                                                                                                                   |

The order is the image's, which differs from the addendum's default (Body first there). The image
wins. The tick (item 10) applies to whichever of items 1 to 11 the cursor's line already is.

### Insert

| # | Item | Group | Submenu | Shortcut shown | Verdict |
|---|---|---|---|---|---|
| 1 | Footnote | 1 | no | none | **build**: `insert.footnote`, `[^n]` at the cursor and `[^n]: ` at the end with the next free number |
| 2 | Table | 1 | no | none | **build**: `insert.table`, three columns, a header and one empty row |
| 3 | Callout | 1 | **no** | none | **build**: `insert.callout`, `insertCallout('NOTE')` (addendum 7.1). The image has no submenu here, where the addendum's default has one; see question 3 |
| 4 | Horizontal rule | 1 | no | none | **build**: `insert.rule`, `---` on its own line |
| 5 | Code block | 2 | no | none | **build**: `insert.codeBlock`, fences around the selection or an empty block |
| 6 | Math block | 2 | no | none | **build**: `insert.mathBlock`, `$$` lines around the selection or an empty block |

The addendum's default also has "Link" in Insert. The image does not show it, and its crop may hide
items below "Math block". See question 4.

## Table_menu_1.png and Table_menu_2.png

The same menu twice: Obsidian's menu for a table, with the "Row" submenu open in the first image
and the "Column" submenu open in the second. The table is behind (text "…ng pipes." and "…d
unequal columns:" shows). The top and left edges of the main menu are cut off, so items above
"Row" may be hidden. Icons on every item, no shortcuts shown.

### Table menu (the part visible in both images)

| # | Item | Group | Submenu | Shortcut shown | Verdict |
|---|---|---|---|---|---|
| 1 | Row | 1 | yes | none | **build**: opens the Row submenu |
| 2 | Column | 1 | yes | none | **build**: opens the Column submenu |
| 3 | Sort by column (A to Z) | 2 | no | none | **build**: `table.sortAscending`, by the cell's column (addendum 9.2: numbers by value, otherwise `Intl.Collator(['pt', 'en'], {numeric: true, sensitivity: 'base'})`, empty cells last) |
| 4 | Sort by column (Z to A) | 2 | no | none | **build**: `table.sortDescending`, the same, reversed; empty cells still last |

### Row (Table_menu_1.png)

| # | Item | Group | Submenu | Shortcut shown | Verdict |
|---|---|---|---|---|---|
| 1 | Add row before | 1 | no | none | **build**: `table.addRowBefore`; disabled on the header row |
| 2 | Add row after | 1 | no | none | **build**: `table.addRowAfter`; on the header row it adds the first body row |
| 3 | Move row up | 2 | no | none | **build**: `table.moveRowUp`; disabled on the header and on the first body row |
| 4 | Move row down | 2 | no | none | **build**: `table.moveRowDown`; disabled on the header and on the last row |
| 5 | Duplicate row | 3 | no | none | **build**: `table.duplicateRow`, a copy below. Not in the addendum's default; disabled on the header row (a second header row is not Markdown) |
| 6 | Delete row | 3 | no | none | **build**: `table.deleteRow`; disabled on the header row |

### Column (Table_menu_2.png)

| # | Item | Group | Submenu | Shortcut shown | Verdict |
|---|---|---|---|---|---|
| 1 | Add column before | 1 | no | none | **build**: `table.addColumnBefore` |
| 2 | Add column after | 1 | no | none | **build**: `table.addColumnAfter` |
| 3 | Move column left | 2 | no | none | **build**: `table.moveColumnLeft`; disabled on the first column |
| 4 | Move column right | 2 | no | none | **build**: `table.moveColumnRight`; disabled on the last column |
| 5 | Align left | 3 | no | none | **build**: `table.alignLeft`, `:---` |
| 6 | Align centre | 3 | no | none | **build**: `table.alignCentre`, `:---:` |
| 7 | Align right | 3 | no | none | **build**: `table.alignRight`, `---:` |
| 8 | Duplicate column | 4 | no | none | **build**: `table.duplicateColumn`, a copy to the right. Not in the addendum's default |
| 9 | Delete column | 4 | no | none | **build**: `table.deleteColumn`; disabled when one column is left |

Against the addendum's default list, the images differ in four ways: the items sit in Row and
Column submenus instead of one list; Duplicate row and Duplicate column are added; "Align column ▸
None" is absent; "Delete table" is absent. The submenus and the duplicates follow the images. For
"None" and "Delete table" see question 5, and for where the table items sit, question 6.

## highlighted_block_code.png

Tamanduá in Tamanduá Light, with the note in Merriweather. Above, the line "Python:"; below it, a
code block whose cursor is inside, so its fences (`` ```python `` and `` ``` ``) show. A selection
runs from the empty line above the block down to the line `def word_count(self) -> int:`.

The selection's gold shows only outside the code block's box: across the empty line above it, in
the margin left of the box (from the text column's left edge to the box) and in a thin strip at its
right. Inside the box the selection cannot be seen at all, although the text there is selected.

**Cause: as addendum 6.1 says.** CodeMirror's `drawSelection` draws the selection in a layer
behind the text (`layer({above: false, class: 'cm-selectionLayer'})` in `@codemirror/view` 6.43.15,
`dist/index.js`). The code block's lines carry `.cm-lp-codeblock` with an opaque
`background-color: var(--panel)` (`livePreview/theme.ts`), which is painted above that layer and so
covers it. The same holds for inline code (`.cm-lp-code`, `--panel`), `==highlights==`
(`.cm-lp-highlight`, `--highlight`) and a rendered table's header cells (`--panel`). Nothing else
shows in the image.

## Questions for Felipe

1. **The main menu.** Only Format, Paragraph and Insert are visible. Is the rest of the
   addendum's default right? Proposed order: Cut, Copy, Paste, Paste as plain text, Select all |
   Format ▸, Paragraph ▸, Insert ▸ | Delete checked items | the table items (only inside a table).
2. **Highlight has a submenu in the image.** Its content is not visible. Proposal: make Highlight
   a plain item that toggles `==`, and add "Text colour…" (the app's palette) after it in group 1.
   Or did you mean Highlight ▸ with colours?
3. **Callout has no submenu in the image**, so it inserts a Note callout. The addendum's default
   offers Note, Tip, Warning, Danger and Quote. Proposal: follow the image (one item; the type is
   edited in the text).
4. **Link** is not in the image's Insert. Proposal: leave it out, since Ctrl+K exists.
5. **"Align ▸ None" and "Delete table"** are not in the images. Proposal: leave "None" out; keep
   "Delete table" as the last item of the table group, since there is no other way to remove a
   rendered table in one step.
6. **Where the table items sit.** The images show Row ▸, Column ▸ and the two sorts in a menu whose
   top is cut off. Proposal: inside a table they appear in the main menu itself, as a group after
   Insert ▸, as in Obsidian, instead of under one more "Table ▸" level.
7. **Icons.** Every item in the images has an icon; the app's menus have none today, and its
   icons are drawn by hand in `Icon.svelte` (no icon library). Proposal: give menu items icons,
   copying the needed Lucide shapes (ISC licence) into `Icon.svelte`, listed in
   `THIRD_PARTY_LICENSES.md`. No new dependency.

### Felipe's answers
1. No, only Format ▸, Paragraph ▸, Insert ▸ | Delete checked items | the table items (only inside a table).
2. The submenu should be the colour of the highlight
3. Limit the menu to Note, Warning, and Quote. Remove from the code Tip and Danger. Also, remove the icon on the callout title's line
4. Add Link.
5. I agree with the suggestions
6. I agree with the suggestions
7. I agree with the suggestions

#### Felipe's other comments
- Indeed, leave Comment out (from #7 in Format)
- Stop the Heading levels at 3 in Paragraph
- From Manual Tests F-M10a-B: Remove Danger and Tip from the code. I will not use them. Make the Note background and colours (except the body text colour) in Tamandua Light the same scheme as in Solarized Light. Remenber to remove the icons from the Callouts.
- Question in DECISIONS (A1, item 3): It's okay. I plan to modify Solarized Light in the near future.
- Why are you talking about translucency? Can we go without it as it would make the software slightly slower?
- F-M10a items 2, 3, and 4 Doesn't matter what .md file I click, Tamandua just shows the last used note or for some reason 'Shortcut and database probe' (see /docs/reference/open_md.png and open_md_windows.png). The same behaviour on Windows (W-M10a from 1 until 4). 
- Fix the misalignment between the horizontal line in the sidebar and the tab bar (see /docs/reference/misalignment.png) 