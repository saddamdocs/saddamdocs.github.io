# Baseline changes

Every golden file, parity reading or screenshot baseline changed on purpose gets one line here: what
changed, why, and the section of the plan that asked for it (PLAN-ADDENDUM-1 4.4). The change itself
is in its own commit.

| Milestone | Baseline                                                                                             | What changed                                                                                                                                                                                            | Why                                         |
| --------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| M10b      | `tests/fixtures/live-preview/task-inside.golden`, `task-outside.golden`                              | A drawn checkbox's line hangs by `calc(1em + var(--task-gap))` and the space after `]` is `var(--task-gap)` wide, instead of 2.4em and 0.6em of the code font. No range is hidden or shown differently. | Addendum 6.2: 0.35em from checkbox to text. |
| M10b      | `tests/ui/live-preview.spec.ts-snapshots/kitchen-sink-{tamandua,solarized}-light-chromium-linux.png` | Lists set 1em further in; the checkbox's text closer to it; the done task in `--text-done`; code, inline code, table headers and highlights drawn translucent (within one unit of the old colours).     | Addendum 6.1, 6.2 and 6.3.                  |
| M10b      | `tests/fixtures/parity/tasks-done-styles.{md,reading}` (new)                                         | A checked task with bold, a link, code, a highlight and a colour, and nested items: both readings agree that only its own text is done.                                                                 | Addendum 6.3: parity of checked items.      |
