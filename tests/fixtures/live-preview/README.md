# Live preview golden fixtures (PLAN 6.1, "How to check it")

Each `<row>-<variant>.md` is a note for one row of the table in PLAN 4.2, with the cursor marked:
`‸` is a cursor, `«` and `»` enclose a selection. A note may hold several of either (several
cursors). Beside it, `<row>-<variant>.golden` lists every decoration `buildInline` returns for the
whole note, one per line, then those `buildBlocks` returns:

- `line L .class [style]`: a class on line L;
- `mark L:C-L:C .class "text" [style]`: a styled range;
- `hide L:C-L:C "text"`: hidden syntax;
- `widget(kind) L:C-L:C "text"`: syntax drawn as a widget (bullet, checkbox, code label);
- `block-widget(kind:detail) L:C-L:C "text"`: a block widget (image, table) that replaces the
  text, or, with an empty range, stands below its line.

Block decorations (`buildBlocks`) follow a `-- blocks --` line when there are any. The golden
tests look images up with a fake: a path starting with `missing` names nothing, a path with a
scheme is from the internet, and any other path is a file whose id is the path.

Lines and columns count from 1 and 0. `tests/unit/live-preview.test.ts` compares the two. After a
deliberate change, `UPDATE_GOLDEN=1 npx vitest run --project unit live-preview` rewrites the
`.golden` files; read every changed line before committing it.
