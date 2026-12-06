/**
 * The look of live preview (PLAN 4.9, "Inside notes"; PLAN 6.1, "Styling"): the one theme module
 * for the classes `buildInline.ts` and the widgets put on the text. Every colour, font and size
 * comes from a CSS variable set by `settings/apply.ts`, so Tamanduá Light and Solarized Light are
 * only two sets of values.
 *
 * Heading sizes follow Obsidian's default theme (a ratio of about 1.125 between levels).
 *
 * Talks to: `@codemirror/view`, `settings/fonts.ts` (the code font's advance).
 */

import { HighlightStyle } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { MONO_ADVANCE_EM } from '../../settings/fonts.ts';
import { TABLE_ADD_STRIP_PX } from '../../config.ts';

/** Heading sizes in em, h1 to h6, as Obsidian's default theme draws them. */
export const HEADING_SIZES = [1.802, 1.602, 1.424, 1.266, 1.125, 1] as const;

/** Line height of headings, unitless: large text needs less leading than body text. */
export const HEADING_LINE_HEIGHT = 1.3;

/** Left padding of a line, in px; CodeMirror's own `.cm-line` padding. */
const LINE_PADDING_PX = 6;

/** Left padding of a quote line, in px: room for the 3 px bar and a gap (PLAN 4.9). */
const QUOTE_PADDING_PX = 18;

/** Size of the code font against the text, in em; the code font looks larger than the default text font. */
const CODE_SIZE_EM = 0.9;

/**
 * How much further right every list item starts than its source's columns put it, in em of the
 * text: Felipe asked for lists set in a little (PLAN-ADDENDUM-1 6.2, request C2). The step between
 * nesting levels and the hanging indent of wrapped lines are unchanged.
 */
const LIST_OFFSET_EM = 1;

/**
 * The gap between a drawn checkbox's right edge and its text, in em of the text, at every size
 * (PLAN-ADDENDUM-1 6.2, request C6). `buildInline.ts` gives the space after `]` this width.
 */
const TASK_GAP_EM = 0.35;

/** The width of the shadow at the edge of a box that scrolls sideways, in px (addendum 7.3). */
const SCROLL_SHADOW_PX = 14;

/** A callout's bar, in px (PLAN-ADDENDUM-1 7.1). */
const CALLOUT_BAR_PX = 4;

/** The space between a callout's bar and its text, in em. */
const CALLOUT_INSET_EM = 0.75;

/** The space above a callout's first line and below its last, in em. */
const CALLOUT_PADDING_EM = 0.5;

/** Each family's bar, tint and title colour, from the theme variables (`settings/themes.ts`). */
const calloutFamilies: Record<string, Record<string, string>> = Object.fromEntries(
  (['note', 'warning', 'quote'] as const).flatMap((family): [string, Record<string, string>][] => [
    [
      `.cm-lp-callout-${family}`,
      {
        '--callout-bar': `var(--callout-${family}-bar)`,
        '--callout-bg': `var(--callout-${family}-bg)`,
      },
    ],
    [`.cm-lp-callout-title-${family}`, { color: `var(--callout-${family}-title)` }],
  ]),
);

/** One character of the code font, in em, for widths that match a marker's characters. */
const COLUMN = `${String(MONO_ADVANCE_EM)}em`;

/** Heading classes, h1 to h6. */
const headings = Object.fromEntries(
  HEADING_SIZES.map((size, i) => [
    `.cm-lp-h${String(i + 1)}`,
    {
      fontSize: `${String(size)}em`,
      fontWeight: '700',
      lineHeight: String(HEADING_LINE_HEIGHT),
      color: 'var(--heading)',
    },
  ]),
);

/**
 * Syntax colours under live preview: only revealed markers and other syntax are muted. Headings,
 * emphasis, links and code are drawn by the decorations of `buildInline.ts`, which know what is a
 * real link and what is only text in brackets; the source-mode style would underline `[[x]]`.
 */
export const previewHighlight = HighlightStyle.define([
  {
    tag: [tags.processingInstruction, tags.meta, tags.contentSeparator, tags.labelName],
    color: 'var(--text-muted)',
  },
]);

/** The live preview theme. */
export const livePreviewTheme = EditorView.theme({
  '.cm-line': {
    '--lp-base': `${String(LINE_PADDING_PX)}px`,
    '--list-offset': `${String(LIST_OFFSET_EM)}em`,
    '--task-gap': `${String(TASK_GAP_EM)}em`,
  },
  ...headings,
  '.cm-lp-strong': { fontWeight: '700', color: 'var(--heading)' },
  '.cm-lp-em': { fontStyle: 'italic' },
  '.cm-lp-strike': { textDecoration: 'line-through' },
  // Backgrounds inside notes are translucent (`--panel-note`, `--highlight-note`), so a selection
  // drawn behind the text shows through them (PLAN-ADDENDUM-1 6.1).
  '.cm-lp-highlight': { backgroundColor: 'var(--highlight-note)' },
  '.cm-lp-code': {
    fontFamily: 'var(--font-mono)',
    fontSize: `${String(CODE_SIZE_EM)}em`,
    backgroundColor: 'var(--panel-note)',
    borderRadius: '3px',
  },
  '.cm-lp-link': {
    color: 'var(--link)',
    textDecoration: 'underline 2px var(--accent)',
    textUnderlineOffset: '3px',
  },
  '.cm-lp-html': { color: 'var(--text-muted)' },
  // Coloured text (PLAN 4.14): its colour comes from the mark's own style; whatever is drawn
  // inside it (bold, a link, revealed markers, a formula) takes that colour too.
  '.cm-lp-color *': { color: 'inherit' },
  '.cm-lp-footnote': {
    fontSize: '0.75em',
    position: 'relative',
    top: '-0.5em',
    color: 'var(--accent-text)',
  },
  '.cm-lp-footnote-label': { color: 'var(--text-muted)' },
  // Quotes: a gold bar, with the text set in by the bar's room.
  '.cm-lp-quote': {
    '--lp-base': `${String(QUOTE_PADDING_PX)}px`,
    paddingInlineStart: 'var(--lp-base)',
    borderInlineStart: '3px solid var(--accent)',
    marginInlineStart: `${String(LINE_PADDING_PX)}px`,
  },
  // Callouts (PLAN-ADDENDUM-1 7.1): a box around the callout's lines (`calloutBoxes.ts`), the
  // width of the text column, with a 4 px bar, a translucent tint (so a selection shows through,
  // 6.1), rounded corners, and 0.5em above and below. The text of every line starts 0.75em right
  // of the bar: the box's padding plus the line's own.
  '.cm-lp-callout': {
    marginInline: `${String(LINE_PADDING_PX)}px 2px`,
    padding: `${String(CALLOUT_PADDING_EM)}em ${String(CALLOUT_INSET_EM)}em ${String(CALLOUT_PADDING_EM)}em calc(${String(CALLOUT_INSET_EM)}em - ${String(LINE_PADDING_PX)}px)`,
    borderInlineStart: `${String(CALLOUT_BAR_PX)}px solid var(--callout-bar)`,
    borderRadius: '4px',
    backgroundColor: 'var(--callout-bg)',
  },
  ...calloutFamilies,
  '.cm-lp-callout-title': { fontWeight: '700' },
  '.cm-lp-callout-marker': { color: 'var(--text-muted)' },
  // Lists: the indentation, the marker and the space after it are set in the code font, each in a
  // box of a computed width, and the line hangs by the prefix's width (`--lp-hang`), so wrapped
  // lines start under the text (PLAN 4.2). The whole item is set in by `--list-offset`.
  '.cm-lp-list-line': {
    paddingInlineStart: 'calc(var(--lp-base) + var(--list-offset) + var(--lp-hang))',
    textIndent: 'calc(-1 * var(--lp-hang))',
  },
  '.cm-lp-list-gap, .cm-lp-list-mark, .cm-lp-list-number': {
    display: 'inline-block',
    fontFamily: 'var(--font-mono)',
    whiteSpace: 'pre',
    textIndent: '0',
  },
  '.cm-lp-list-mark, .cm-lp-list-number': { color: 'var(--text-muted)' },
  '.cm-lp-bullet': {
    display: 'inline-block',
    width: COLUMN,
    textIndent: '0',
    textAlign: 'center',
    '&::before': {
      content: '""',
      display: 'inline-block',
      width: '0.36em',
      height: '0.36em',
      borderRadius: '50%',
      backgroundColor: 'var(--text)',
      verticalAlign: 'middle',
    },
  },
  // The checkbox stands where a bullet's box would; the space after `]` is `--task-gap` wide.
  '.cm-lp-checkbox-wrap': {
    display: 'inline-block',
    textIndent: '0',
    width: '1em',
    cursor: 'pointer',
  },
  '.cm-lp-checkbox': {
    display: 'inline-block',
    boxSizing: 'border-box',
    width: '1em',
    height: '1em',
    verticalAlign: '-0.15em',
    border: '1.5px solid var(--text-muted)',
    borderRadius: '3px',
    backgroundColor: 'var(--paper)',
    position: 'relative',
  },
  '.cm-lp-checkbox.cm-lp-checked': {
    backgroundColor: 'var(--check)',
    borderColor: 'var(--check)',
    '&::after': {
      content: '""',
      position: 'absolute',
      left: '0.3em',
      top: '0.1em',
      width: '0.22em',
      height: '0.45em',
      border: 'solid var(--on-dark)',
      borderWidth: '0 0.12em 0.12em 0',
      transform: 'rotate(45deg)',
    },
  },
  // Checked tasks (PLAN-ADDENDUM-1 6.3): their own text in `--text-done`, struck through when the
  // setting is on (`--done-decoration`, from `settings/apply.ts`). Bold and links take that colour;
  // user colours keep theirs, through their own inline style.
  '.cm-lp-task-done': {
    color: 'var(--text-done)',
    textDecoration: 'var(--done-decoration, none)',
  },
  '.cm-lp-task-done .cm-lp-strong, .cm-lp-task-done .cm-lp-link': { color: 'inherit' },
  // Code blocks: a panel box; the hidden fences keep their lines as the box's padding (PLAN 6.1).
  '.cm-lp-codeblock': {
    fontFamily: 'var(--font-mono)',
    fontSize: `${String(CODE_SIZE_EM)}em`,
    backgroundColor: 'var(--panel-note)',
    paddingInline: '12px',
  },
  '.cm-lp-codeblock-first': {
    borderTopLeftRadius: '4px',
    borderTopRightRadius: '4px',
    position: 'relative',
  },
  // The language label floats at the top right of the block's first line (PLAN 4.2).
  '.cm-lp-code-label': {
    position: 'absolute',
    insetBlockStart: '2px',
    insetInlineEnd: '10px',
    fontFamily: 'var(--font-text)',
    fontSize: '0.8em',
    color: 'var(--text-muted)',
    pointerEvents: 'none',
    userSelect: 'none',
  },
  '.cm-lp-codeblock-last': { borderBottomLeftRadius: '4px', borderBottomRightRadius: '4px' },
  // Front matter: a dim monospace block, never hidden (PLAN 4.2).
  '.cm-lp-frontmatter': {
    fontFamily: 'var(--font-mono)',
    fontSize: `${String(CODE_SIZE_EM)}em`,
    color: 'var(--text-muted)',
  },
  // Images (PLAN 4.2): scaled to the column's width, never wider than they are.
  '.cm-lp-images': { paddingBlock: '4px' },
  '.cm-lp-image': { display: 'block' },
  '.cm-lp-image img': { display: 'block', maxWidth: '100%', height: 'auto' },
  '.cm-lp-image-missing, .cm-lp-image-pending': {
    padding: '10px 12px',
    border: '1px dashed var(--border)',
    borderRadius: '4px',
    color: 'var(--text-muted)',
    fontSize: '0.9em',
    overflowWrap: 'anywhere',
  },
  '.cm-lp-image-pending': { minHeight: 'inherit', boxSizing: 'border-box' },
  // Rendered tables (PLAN 4.2): header, rows and alignment, in the text's font.
  '.cm-lp-table-wrap': { overflowX: 'auto', paddingBlock: '4px' },
  '.cm-lp-table': { borderCollapse: 'collapse', lineHeight: 'var(--line-height)' },
  // Cells wrap between words only (the editor's own wrapping would break words anywhere and
  // squeeze a wide table into narrow columns); a table wider than the column scrolls instead
  // (PLAN-ADDENDUM-1 7.3).
  '.cm-lp-table th, .cm-lp-table td': {
    border: '1px solid var(--border)',
    padding: '4px 10px',
    textAlign: 'left',
    verticalAlign: 'top',
    overflowWrap: 'normal',
    wordBreak: 'normal',
  },
  // A box that scrolls sideways (`widgets/sideScroll.ts`): a soft shadow at an edge where columns
  // are hidden.
  '.cm-lp-scroll-frame': { position: 'relative' },
  '.cm-lp-scroll-frame::before, .cm-lp-scroll-frame::after': {
    content: '""',
    position: 'absolute',
    insetBlock: '0',
    width: `${String(SCROLL_SHADOW_PX)}px`,
    pointerEvents: 'none',
    opacity: '0',
    transition: 'opacity 0.15s',
  },
  '.cm-lp-scroll-frame::before': {
    insetInlineStart: '0',
    background:
      'linear-gradient(to right, color-mix(in srgb, var(--dark) 16%, transparent), transparent)',
  },
  '.cm-lp-scroll-frame::after': {
    insetInlineEnd: '0',
    background:
      'linear-gradient(to left, color-mix(in srgb, var(--dark) 16%, transparent), transparent)',
  },
  '.cm-lp-more-left::before, .cm-lp-more-right::after': { opacity: '1' },
  // The table with room on its right and below for the strips that add a column or a row (M10e
  // gate, Felipe's `Table.png`); a strip shows while the pointer is over it.
  '.cm-lp-table-box': {
    display: 'inline-block',
    position: 'relative',
    verticalAlign: 'top',
    paddingRight: `${String(TABLE_ADD_STRIP_PX)}px`,
    paddingBottom: `${String(TABLE_ADD_STRIP_PX)}px`,
  },
  '.cm-lp-table-add': {
    position: 'absolute',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    opacity: '0',
    color: 'var(--text-muted)',
    backgroundColor: 'var(--panel-note)',
    border: '1px solid var(--border)',
    borderRadius: '3px',
    fontFamily: 'var(--font-ui)',
    fontSize: '12px',
    lineHeight: '1',
    userSelect: 'none',
  },
  '.cm-lp-table-add::before': { content: '"+"' },
  '.cm-lp-table-add:hover': { opacity: '1' },
  '.cm-lp-table-add-row': {
    left: '0',
    right: `${String(TABLE_ADD_STRIP_PX)}px`,
    bottom: '1px',
    height: `${String(TABLE_ADD_STRIP_PX - 2)}px`,
  },
  '.cm-lp-table-add-column': {
    top: '0',
    bottom: `${String(TABLE_ADD_STRIP_PX)}px`,
    right: '1px',
    width: `${String(TABLE_ADD_STRIP_PX - 2)}px`,
  },
  // The cell being edited (`tableEditing.ts`): a gold line inside its border.
  '.cm-lp-table .cm-lp-cell-editing': { boxShadow: 'inset 0 0 0 1px var(--accent)' },
  // An empty cell holds a line of text too, so an empty row is as tall as one with text (M10e gate).
  '.cm-lp-table :is(th, td):empty::before': { content: '"\\200b"' },
  '.cm-lp-table th': {
    fontWeight: '700',
    color: 'var(--heading)',
    backgroundColor: 'var(--panel-note)',
  },
  // Math (PLAN 4.10): KaTeX's own sizes; the source while KaTeX loads, red when it cannot be read.
  '.cm-lp-math': { color: 'var(--text)' },
  '.cm-lp-math-block': {
    display: 'block',
    textAlign: 'center',
    paddingBlock: '6px',
    overflowX: 'auto',
    overflowY: 'hidden',
  },
  '.cm-lp-math-pending': { color: 'var(--text-muted)' },
  '.cm-lp-math-error': { color: 'var(--danger)', cursor: 'help' },
  '.cm-lp-math-block.cm-lp-math-pending, .cm-lp-math-block.cm-lp-math-error': {
    fontFamily: 'var(--font-mono)',
    fontSize: `${String(CODE_SIZE_EM)}em`,
    whiteSpace: 'pre-wrap',
  },
  // A formula's source while the cursor is in it.
  '.cm-lp-math-source-line': {
    fontFamily: 'var(--font-mono)',
    fontSize: `${String(CODE_SIZE_EM)}em`,
  },
  // A horizontal rule: a 1 px line across the empty line its hidden source leaves.
  '.cm-lp-hr': {
    backgroundImage: 'linear-gradient(var(--border), var(--border))',
    backgroundSize: '100% 1px',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  },
});
