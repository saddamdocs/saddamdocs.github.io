# The parity list (PLAN 4.11)

Each `<case>.md` is a short note; `<case>.reading` is how it must be read, by the editor's parser
(live preview) and by the print renderer (the PDF) alike. `tests/unit/parity.test.ts` reads every
case both ways and compares each with the reading.

A reading lists the note block by block, with a blank line between blocks. Each line is
`<styles> | <text>`: a run of text and its styles joined by `+` (`bold`, `italic`, `strike`,
`highlight`, `code`, `link`, `math`, `footnote`, `image`, `color:#rrggbb`, `mark:#rrggbb` for a
coloured highlight), or `plain`. Blocks drawn
whole are one line: `math-block`, `code-block`, `front-matter`, `rule`. `task`, `task-done` and
`footnote-def` mark a task box and a footnote definition's label. `callout:<family>` (`note`,
`warning`, `quote`) starts a callout, followed by its title as `callout-title` runs
(PLAN-ADDENDUM-1 7.1). Syntax markers are dropped and
white space is collapsed.

To add a case: write the `.md`, run `npx vitest run --project unit parity` (a missing reading is
written from the editor's parser), read the new `.reading` line by line against PLAN 4.2, 4.10 and
4.14, and commit both. `UPDATE_PARITY=1` rewrites every reading from the editor; review the diff.
