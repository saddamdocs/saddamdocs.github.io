/**
 * The inline decorations of live preview (PLAN 4.2, 6.1), as a pure function of the editor state,
 * the visible ranges and the selection that reveals syntax. `inline.ts` is the thin view plugin
 * around it; the golden tests call it directly, without a DOM.
 *
 * Handles: headings, bold, italic, strikethrough, highlight, inline code, links and bare URLs,
 * bullet and numbered lists with their hanging indent, tasks, quotes, callout titles (their boxes
 * come from `calloutBoxes.ts`), code-block lines and fences,
 * horizontal rules, escapes, footnotes (drawn `[1]`, the caret hidden), raw HTML, the colour span (PLAN 4.14), the coloured
 * highlight (PLAN-ADDENDUM-1 9.1), front matter,
 * code-block labels, inline math
 * (a KaTeX widget, PLAN 4.10) and the source lines of a table or a block formula being edited.
 * Images, rendered tables and drawn block formulas come from `blocks.ts`.
 *
 * Every hidden marker is a replace decoration without a widget, never atomic, so the cursor can
 * always reach it (PLAN 6.1). Whether a marker shows is decided only by `reveal.ts`.
 *
 * Layout stability (PLAN 4.2 rule 3, PLAN 6.1): heading sizes come from line classes, so a heading
 * is as tall touched as untouched; list markers and their indentation are set in the code font in a
 * box of a computed width, so wrapped lines align with the item's text and a revealed marker takes
 * the bullet's place exactly; hidden code fences keep their (empty) lines.
 *
 * Talks to: `@codemirror/language` (the syntax tree), `@codemirror/view` (decorations),
 * `reveal.ts`, `widgets/`, `settings/fonts.ts` (the code font's advance).
 */

import { syntaxTree } from '@codemirror/language';
import { countColumn, type EditorSelection, type EditorState, type Range } from '@codemirror/state';
import { Decoration, type DecorationSet } from '@codemirror/view';
import type { SyntaxNode, SyntaxNodeRef, Tree } from '@lezer/common';
import { MONO_ADVANCE_EM } from '../../settings/fonts.ts';
import { isTouched, type Scope } from './reveal.ts';
import { BULLET } from './widgets/bullet.ts';
import { CheckboxWidget } from './widgets/checkbox.ts';
import { CodeLabelWidget } from './widgets/codeLabel.ts';
import { MathWidget, mathReady } from './widgets/math.ts';
import { colorOfTag } from './parser/colorSpan.ts';
import { backgroundOfTag } from './parser/markSpan.ts';
import { highlightDrawColor } from '../../settings/themes.ts';
import { blockMathReplaced } from './blocks.ts';
import { detectCallout, type Callout } from './callouts.ts';
import { CalloutTitleWidget } from './widgets/calloutTitle.ts';
import { codeLabel } from '../codeLanguages.ts';
import { linkDefinitions, normalizeLabel } from '../linkOpening.ts';

/** What the builder needs besides the state. */
export interface InlineOptions {
  /** The ranges that reveal syntax: the selection, or the one frozen during a mouse drag. */
  readonly selection: EditorSelection;
}

/** A range of the document. */
export interface DocRange {
  readonly from: number;
  readonly to: number;
}

/** Hides a marker; a replace decoration with no widget. */
const HIDE = Decoration.replace({ lp: 'hide' });

/** Mark classes of the inline styles, by node name. */
const STYLE_CLASS: Readonly<Record<string, string>> = {
  Emphasis: 'cm-lp-em',
  StrongEmphasis: 'cm-lp-strong',
  Strikethrough: 'cm-lp-strike',
  Highlight: 'cm-lp-highlight',
  InlineCode: 'cm-lp-code',
};

/** The marker node inside each inline style. */
const STYLE_MARK: Readonly<Record<string, string>> = {
  Emphasis: 'EmphasisMark',
  StrongEmphasis: 'EmphasisMark',
  Strikethrough: 'StrikethroughMark',
  Highlight: 'HighlightMark',
  InlineCode: 'CodeMark',
};

/** Raw HTML: shown as dim source, never rendered (PLAN 4.2). */
const HTML_NODES = new Set([
  'HTMLTag',
  'HTMLBlock',
  'Comment',
  'CommentBlock',
  'ProcessingInstruction',
  'ProcessingInstructionBlock',
]);

/** Syntax this builder leaves alone, children included: images are drawn by `blocks.ts`. */
const LATER_NODES = new Set(['Image']);

/** Nodes whose URL child is part of their own syntax, not a bare URL. */
const URL_OWNERS = new Set(['Link', 'Image', 'Autolink', 'LinkReference']);

/** Collects decorations for one build, without duplicates. */
class Collector {
  readonly out: Range<Decoration>[] = [];
  private readonly seen = new Set<string>();

  constructor(
    readonly state: EditorState,
    readonly selection: EditorSelection,
    readonly tree: Tree,
    readonly ranges: readonly DocRange[],
  ) {}

  /** Whether the selection touches `from..to` in the given scope (`reveal.ts`). */
  touched(from: number, to: number, scope: Scope): boolean {
    return isTouched(this.state.doc, this.selection, from, to, scope);
  }

  /** Whether a position lies in a visible range. */
  visible(pos: number): boolean {
    return this.ranges.some((r) => pos >= r.from && pos <= r.to);
  }

  /** Adds a decoration once; visible ranges can visit the same node twice. */
  private add(key: string, range: Range<Decoration>): void {
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.out.push(range);
  }

  /** Hides `from..to`. */
  hide(from: number, to: number): void {
    if (to > from) this.add(`h${String(from)}:${String(to)}`, HIDE.range(from, to));
  }

  /** Puts a widget in place of `from..to`. */
  widget(from: number, to: number, decoration: Decoration): void {
    this.add(`w${String(from)}:${String(to)}`, decoration.range(from, to));
  }

  /** Marks `from..to` with a class and optional inline style. */
  mark(from: number, to: number, cls: string, style?: string): void {
    if (to <= from) return;
    const spec = style === undefined ? { class: cls } : { class: cls, attributes: { style } };
    this.add(`m${cls}${String(from)}:${String(to)}`, Decoration.mark(spec).range(from, to));
  }

  /** Adds a class (and optional inline style) to the line that starts at `lineFrom`. */
  line(lineFrom: number, cls: string, style?: string): void {
    const spec = style === undefined ? { class: cls } : { class: cls, attributes: { style } };
    this.add(`l${cls}${String(lineFrom)}`, Decoration.line(spec).range(lineFrom));
  }

  /** Every line of `from..to` that lies in a visible range, by start position. */
  *linesOf(from: number, to: number): Generator<{ from: number; to: number; number: number }> {
    const doc = this.state.doc;
    for (const r of this.ranges) {
      const start = Math.max(from, r.from);
      const end = Math.min(to, r.to);
      if (start > end) continue;
      for (let n = doc.lineAt(start).number; n <= doc.lineAt(end).number; n += 1) {
        const line = doc.line(n);
        yield { from: line.from, to: line.to, number: n };
      }
    }
  }
}

/** The position after `pos` past spaces and tabs, not beyond `limit`. */
function skipSpaces(state: EditorState, pos: number, limit: number): number {
  let at = pos;
  while (at < limit) {
    const ch = state.sliceDoc(at, at + 1);
    if (ch !== ' ' && ch !== '\t') break;
    at += 1;
  }
  return at;
}

/** Headings: a size class on the line; `#` markers hidden unless the line is touched. */
function heading(c: Collector, node: SyntaxNode, level: number): void {
  const line = c.state.doc.lineAt(node.from);
  c.line(line.from, `cm-lp-h${String(level)}`);
  if (c.touched(node.from, node.to, 'line')) return;
  for (const mark of node.getChildren('HeaderMark')) {
    if (mark.from === node.from || c.state.sliceDoc(node.from, mark.from).trim() === '') {
      // The opening `#`s and the space after them.
      c.hide(mark.from, skipSpaces(c.state, mark.to, line.to));
    } else {
      // A closing sequence (`# Title ##`) and the space before it.
      let start = mark.from;
      while (start > node.from && /[ \t]/.test(c.state.sliceDoc(start - 1, start))) start -= 1;
      c.hide(start, mark.to);
    }
  }
}

/** Setext headings (`Title` over `===`): size classes on the text lines; the underline hidden. */
function setextHeading(c: Collector, node: SyntaxNode, level: number): void {
  const underline = node.getChild('HeaderMark');
  const textTo = underline === null ? node.to : underline.from - 1;
  for (const line of c.linesOf(node.from, textTo)) c.line(line.from, `cm-lp-h${String(level)}`);
  if (underline !== null && !c.touched(node.from, node.to, 'block'))
    c.hide(underline.from, underline.to);
}

/** Bold, italic, strikethrough, highlight and inline code: a style mark; markers hidden. */
function inlineStyle(c: Collector, node: SyntaxNode): void {
  const cls = STYLE_CLASS[node.name];
  const markName = STYLE_MARK[node.name];
  if (cls === undefined || markName === undefined) return;
  c.mark(node.from, node.to, cls);
  if (c.touched(node.from, node.to, 'inline')) return;
  for (const mark of node.getChildren(markName)) c.hide(mark.from, mark.to);
}

/** Links: `[text](url)` and reference links whose label is defined; only the text shows. */
function link(c: Collector, node: SyntaxNode): void {
  const marks = node.getChildren('LinkMark');
  const open = marks[0];
  const close = marks[1];
  if (open === undefined || close === undefined) return;
  const url = node.getChild('URL');
  const label = node.getChild('LinkLabel');
  if (url === null) {
    // Reference links count only when defined; `[text]` alone, `[[wikilinks]]` included, stays
    // text (PLAN 2, non-goals).
    const name =
      label === null
        ? c.state.sliceDoc(open.to, close.from)
        : c.state.sliceDoc(label.from + 1, label.to - 1) || c.state.sliceDoc(open.to, close.from);
    if (!linkDefinitions(c.state, c.tree).has(normalizeLabel(name))) return;
  }
  c.mark(open.to, close.from, 'cm-lp-link');
  if (c.touched(node.from, node.to, 'inline')) return;
  c.hide(open.from, open.to);
  c.hide(close.from, node.to);
}

/** `<https://…>` autolinks: the address styled as a link; the angle brackets hidden. */
function autolink(c: Collector, node: SyntaxNode): void {
  const url = node.getChild('URL');
  if (url !== null) c.mark(url.from, url.to, 'cm-lp-link');
  if (c.touched(node.from, node.to, 'inline')) return;
  for (const mark of node.getChildren('LinkMark')) c.hide(mark.from, mark.to);
}

/**
 * Where a line's own content starts after quote markers (`> `), which the quote hides: the list
 * prefix starts there.
 */
function afterQuoteMarks(c: Collector, lineFrom: number, limit: number): number {
  const before = c.state.sliceDoc(lineFrom, limit);
  const last = before.lastIndexOf('>');
  if (last < 0) return lineFrom;
  const at = lineFrom + last + 1;
  return c.state.sliceDoc(at, at + 1) === ' ' ? at + 1 : at;
}

/** The width of `columns` characters of the code font, as CSS. */
function emWidth(columns: number): string {
  return `${String(Math.round(columns * MONO_ADVANCE_EM * 1000) / 1000)}em`;
}

/** Column width of a piece of a line, tabs expanded from the piece's own start. */
function columnsOf(c: Collector, from: number, to: number): number {
  const text = c.state.sliceDoc(from, to);
  return countColumn(text, c.state.tabSize, text.length);
}

/**
 * One piece of a list prefix (white space, a marker or a number) in a box of the code font
 * exactly as wide as its columns. Fixed boxes keep the prefix's width exact where the browser
 * rounds each glyph's advance to whole pixels (Chromium on Linux), and a tab measured inside its
 * own box cannot be thrown off by the line's hanging indent.
 *
 * @returns The columns it takes.
 */
function piece(c: Collector, from: number, to: number, cls: string): number {
  if (to <= from) return 0;
  const columns = columnsOf(c, from, to);
  c.mark(from, to, cls, `width: ${emWidth(columns)}`);
  return columns;
}

/** White space before or after a list marker, as a piece. */
function gap(c: Collector, from: number, to: number): number {
  return piece(c, from, to, 'cm-lp-list-gap');
}

/**
 * Gives a list line a hanging indent as wide as its prefix (indentation, marker and the space
 * after it), so wrapped lines start under the item's text (PLAN 4.2). Every piece of the prefix is
 * set in the code font, so its width in columns is its width on screen; a drawn checkbox and the
 * gap after it are added as CSS lengths.
 */
function hang(c: Collector, lineFrom: number, columns: number, extra = ''): void {
  const lengths = [...(columns > 0 || extra === '' ? [emWidth(columns)] : []), extra].filter(
    (l) => l !== '',
  );
  const width =
    lengths.length === 1 && extra === '' ? (lengths[0] ?? '') : `calc(${lengths.join(' + ')})`;
  c.line(lineFrom, 'cm-lp-list-line', `--lp-hang: ${width}`);
}

/** A list marker: the bullet or number, the task checkbox, and the hanging indent of its line. */
function listMark(c: Collector, mark: SyntaxNode): void {
  const item = mark.parent;
  const list = item?.parent;
  if (item === null || item === undefined || list === null || list === undefined) return;
  const line = c.state.doc.lineAt(mark.from);
  const prefixFrom = afterQuoteMarks(c, line.from, mark.from);
  const indent = gap(c, prefixFrom, mark.from);
  const task = item.getChild('Task');
  const taskMarker = task?.getChild('TaskMarker') ?? null;
  if (task !== null && taskMarker !== null && taskMarker.from >= mark.to) {
    const textFrom = skipSpaces(c.state, taskMarker.to, line.to);
    const checked = c.state.sliceDoc(taskMarker.from + 1, taskMarker.from + 2) !== ' ';
    if (checked) c.mark(textFrom, task.to, 'cm-lp-task-done');
    if (c.touched(mark.from, taskMarker.to, 'inline')) {
      let columns = indent;
      columns += piece(c, mark.from, mark.to, 'cm-lp-list-mark');
      columns += gap(c, mark.to, taskMarker.from);
      piece(c, taskMarker.from, taskMarker.to, 'cm-lp-list-mark');
      columns += taskMarker.to - taskMarker.from + gap(c, taskMarker.to, textFrom);
      hang(c, line.from, columns);
      return;
    }
    // The bullet of a task is hidden; the checkbox (1em) takes its place, and the space after it
    // is `--task-gap` wide whatever its columns (PLAN-ADDENDUM-1 6.2).
    c.hide(mark.from, taskMarker.from);
    c.widget(
      taskMarker.from,
      taskMarker.to,
      Decoration.replace({ widget: new CheckboxWidget(checked) }),
    );
    if (textFrom > taskMarker.to)
      c.mark(taskMarker.to, textFrom, 'cm-lp-list-gap', 'width: var(--task-gap)');
    hang(c, line.from, indent, textFrom > taskMarker.to ? '1em + var(--task-gap)' : '1em');
    return;
  }
  let markColumns = 1;
  if (list.name === 'OrderedList') {
    // Numbers are kept as typed (PLAN 4.2), only styled.
    markColumns = piece(c, mark.from, mark.to, 'cm-lp-list-number');
  } else if (c.touched(mark.from, mark.to, 'inline')) {
    piece(c, mark.from, mark.to, 'cm-lp-list-mark');
  } else {
    c.widget(mark.from, mark.to, Decoration.replace({ widget: BULLET }));
  }
  const textFrom = skipSpaces(c.state, mark.to, line.to);
  hang(c, line.from, indent + markColumns + gap(c, mark.to, textFrom));
}

/** The innermost list item that holds a position, or null. */
function itemAt(tree: Tree, pos: number): SyntaxNode | null {
  for (let node: SyntaxNode | null = tree.resolveInner(pos, 1); node; node = node.parent) {
    if (node.name === 'ListItem') return node;
  }
  return null;
}

/** The lines of a list item after its first: aligned under the item's text by their indentation. */
function listContinuation(c: Collector, item: SyntaxNode): void {
  const first = c.state.doc.lineAt(item.from);
  for (const line of c.linesOf(first.to + 1, item.to)) {
    const prefixFrom = afterQuoteMarks(c, line.from, line.to);
    const textFrom = skipSpaces(c.state, prefixFrom, line.to);
    if (textFrom === line.to) continue;
    // Lines that belong to a nested item are drawn by that item.
    if (itemAt(c.tree, textFrom)?.from !== item.from) continue;
    hang(c, line.from, gap(c, prefixFrom, textFrom));
  }
}

/** Nodes that can hold a quote, for the search of callouts inside a quote. */
const QUOTE_HOLDERS = new Set(['Blockquote', 'BulletList', 'OrderedList', 'ListItem']);

/** The line numbers of the callouts inside a node, its own descendants only. */
function calloutLinesInside(c: Collector, node: SyntaxNode): [number, number][] {
  const out: [number, number][] = [];
  const walk = (parent: SyntaxNode): void => {
    for (let child = parent.firstChild; child !== null; child = child.nextSibling) {
      if (!QUOTE_HOLDERS.has(child.name)) continue;
      const callout = detectCallout(child, c.state.doc);
      if (callout === null) walk(child);
      else
        out.push([c.state.doc.lineAt(callout.from).number, c.state.doc.lineAt(callout.to).number]);
    }
  };
  walk(node);
  return out;
}

/**
 * Quotes: a bar on every line; `>` hidden unless the cursor is on that line. A callout is drawn as
 * a box (`calloutBoxes.ts`) with its title line from `calloutTitle`; a quote's bar leaves out the
 * lines of a callout inside it, and a quote inside a callout draws its own bar in the box.
 */
function blockquote(c: Collector, node: SyntaxNode): void {
  const callout = detectCallout(node, c.state.doc);
  if (callout !== null) {
    calloutTitle(c, callout);
    return;
  }
  // A nested quote's lines carry the class from the outer one too; the collector keeps one.
  const inner = calloutLinesInside(c, node);
  for (const line of c.linesOf(node.from, node.to)) {
    if (inner.some(([first, last]) => line.number >= first && line.number <= last)) continue;
    c.line(line.from, 'cm-lp-quote');
  }
}

/**
 * A callout's first line (PLAN-ADDENDUM-1 7.1): the title in bold, in its family's colour. Off
 * the cursor's line `[!type]` and its fold sign are hidden, and with no title written the type's
 * name stands in their place; on it, the raw `> [!type]` shows, muted.
 */
function calloutTitle(c: Collector, callout: Callout): void {
  const line = c.state.doc.lineAt(callout.markerFrom);
  const family = callout.header.family;
  const titleClass = `cm-lp-callout-title cm-lp-callout-title-${family}`;
  if (c.touched(line.from, line.to, 'line')) {
    c.mark(line.from, callout.markerTo, 'cm-lp-callout-marker');
  } else if (callout.titleFrom === callout.titleTo) {
    const widget = new CalloutTitleWidget(callout.header.shownTitle, titleClass);
    c.widget(callout.markerFrom, line.to, Decoration.replace({ widget }));
  } else {
    c.hide(callout.markerFrom, callout.titleFrom);
  }
  c.mark(callout.titleFrom, callout.titleTo, titleClass);
}

/** A `>` marker and the space after it. */
function quoteMark(c: Collector, mark: SyntaxNodeRef): void {
  if (c.touched(mark.from, mark.to, 'line')) return;
  const after = c.state.sliceDoc(mark.to, mark.to + 1) === ' ' ? mark.to + 1 : mark.to;
  c.hide(mark.from, after);
}

/** Code blocks: monospace lines on a panel; fences and the language hidden when untouched. */
function codeBlock(c: Collector, node: SyntaxNode): void {
  const doc = c.state.doc;
  const firstLine = doc.lineAt(node.from).number;
  const lastLine = doc.lineAt(node.to).number;
  for (const line of c.linesOf(node.from, node.to)) {
    let cls = 'cm-lp-codeblock';
    if (line.number === firstLine) cls += ' cm-lp-codeblock-first';
    if (line.number === lastLine) cls += ' cm-lp-codeblock-last';
    c.line(line.from, cls);
  }
  // Inside a quote or a callout, each line's `>` hides as on any quoted line.
  for (const mark of node.getChildren('QuoteMark')) quoteMark(c, mark);
  if (node.name !== 'FencedCode' || c.touched(node.from, node.to, 'block')) return;
  const marks = node.getChildren('CodeMark');
  const open = marks[0];
  if (open !== undefined) {
    const openLine = doc.lineAt(open.from);
    c.hide(open.from, openLine.to);
    const info = node.getChild('CodeInfo');
    const label = info === null ? '' : codeLabel(c.state.sliceDoc(info.from, info.to));
    if (label !== '' && c.visible(openLine.from)) {
      c.widget(
        openLine.from,
        openLine.from,
        Decoration.widget({ widget: new CodeLabelWidget(label), side: -1 }),
      );
    }
  }
  const close = marks[1];
  if (close !== undefined) c.hide(close.from, close.to);
}

/** Front matter: a dim monospace block, never hidden (PLAN 4.2). */
function frontMatter(c: Collector, node: SyntaxNode): void {
  const doc = c.state.doc;
  const lastLine = doc.lineAt(node.to).number;
  for (const line of c.linesOf(node.from, node.to)) {
    let cls = 'cm-lp-frontmatter';
    if (line.number === 1) cls += ' cm-lp-frontmatter-first';
    if (line.number === lastLine) cls += ' cm-lp-frontmatter-last';
    c.line(line.from, cls);
  }
}

/**
 * A table: while the cursor is inside it, its raw source in monospace (PLAN 4.2); otherwise
 * `blocks.ts` draws it in place of these lines.
 */
function tableSource(c: Collector, node: SyntaxNode): void {
  if (!c.touched(node.from, node.to, 'block')) return;
  for (const line of c.linesOf(node.from, node.to)) c.line(line.from, 'cm-lp-table-source');
}

/**
 * The colour span (PLAN 4.14): the text in its colour, the tags hidden while untouched. The colour
 * comes only from the parser's validated six-digit hex value, so nothing else of the tag can
 * reach the page's styles. The children (bold, links and the rest) are drawn as usual inside it.
 */
function colorSpan(c: Collector, node: SyntaxNode): void {
  const tags = node.getChildren('ColorTag');
  const open = tags[0];
  const close = tags[1];
  if (open === undefined || close === undefined) return;
  const color = colorOfTag(c.state.sliceDoc(open.from, open.to));
  if (color === null) return;
  c.mark(open.to, close.from, 'cm-lp-color', `color: ${color}`);
  if (c.touched(node.from, node.to, 'inline')) return;
  c.hide(open.from, open.to);
  c.hide(close.from, close.to);
}

/**
 * The coloured highlight (PLAN-ADDENDUM-1 9.1, DECISIONS A1 item 6): the text on its background,
 * drawn translucent so a selection shows through (6.1), the tags hidden while untouched. The colour
 * comes only from the parser's validated six-digit hex value.
 */
function markSpan(c: Collector, node: SyntaxNode): void {
  const tags = node.getChildren('MarkTag');
  const open = tags[0];
  const close = tags[1];
  if (open === undefined || close === undefined) return;
  const color = backgroundOfTag(c.state.sliceDoc(open.from, open.to));
  if (color === null) return;
  c.mark(open.to, close.from, 'cm-lp-mark', `background-color: ${highlightDrawColor(color)}`);
  if (c.touched(node.from, node.to, 'inline')) return;
  c.hide(open.from, open.to);
  c.hide(close.from, close.to);
}

/**
 * Inline math (PLAN 4.2, 4.10): drawn by KaTeX in place of its source while untouched. A formula
 * that runs over a line break stays source: a view plugin may not replace a line break
 * (CodeMirror), and only block math may change the layout (PLAN 4.2 rule 3).
 */
function inlineMath(c: Collector, node: SyntaxNode): void {
  const text = node.getChild('MathText');
  const delimited = c.state.sliceDoc(node.from, node.to);
  if (c.touched(node.from, node.to, 'inline') || delimited.includes('\n')) {
    c.mark(node.from, node.to, 'cm-lp-math-source');
    return;
  }
  const source = text === null ? '' : c.state.sliceDoc(text.from, text.to);
  c.widget(
    node.from,
    node.to,
    Decoration.replace({ widget: new MathWidget(source, false, delimited, mathReady()) }),
  );
}

/**
 * Block math (PLAN 4.2): while touched, or when `blocks.ts` draws the formula below rather than in
 * place of the source, the source lines are shown in the code font; the formula itself comes from
 * `blocks.ts`.
 */
function blockMathSource(c: Collector, node: SyntaxNode): void {
  if (blockMathReplaced(c.state, node) && !c.touched(node.from, node.to, 'block')) return;
  for (const line of c.linesOf(node.from, node.to)) c.line(line.from, 'cm-lp-math-source-line');
}

/** Horizontal rules: drawn as a line by the theme; the source shows when the line is touched. */
function horizontalRule(c: Collector, node: SyntaxNode): void {
  if (c.touched(node.from, node.to, 'line')) return;
  c.line(c.state.doc.lineAt(node.from).from, 'cm-lp-hr');
  c.hide(node.from, node.to);
}

/** Visits one syntax node; returns false to skip its children. */
function visit(c: Collector, ref: SyntaxNodeRef): boolean | undefined {
  const name = ref.name;
  if (LATER_NODES.has(name)) return false;
  const heading6 = /^ATXHeading([1-6])$/.exec(name);
  if (heading6 !== null) {
    heading(c, ref.node, Number(heading6[1]));
    return undefined;
  }
  const setext = /^SetextHeading([12])$/.exec(name);
  if (setext !== null) {
    setextHeading(c, ref.node, Number(setext[1]));
    return undefined;
  }
  if (name in STYLE_CLASS) {
    inlineStyle(c, ref.node);
    return undefined;
  }
  if (HTML_NODES.has(name)) {
    c.mark(ref.from, ref.to, 'cm-lp-html');
    return false;
  }
  switch (name) {
    case 'Link':
      link(c, ref.node);
      break;
    case 'Autolink':
      autolink(c, ref.node);
      return false;
    case 'URL':
      // A bare URL (GFM autolink); URLs inside links and definitions belong to them.
      if (!URL_OWNERS.has(ref.node.parent?.name ?? '')) c.mark(ref.from, ref.to, 'cm-lp-link');
      break;
    case 'LinkReference':
      return false;
    case 'ListMark':
      listMark(c, ref.node);
      break;
    case 'ListItem':
      listContinuation(c, ref.node);
      break;
    case 'Blockquote':
      blockquote(c, ref.node);
      break;
    case 'QuoteMark':
      quoteMark(c, ref);
      break;
    case 'FencedCode':
    case 'CodeBlock':
      codeBlock(c, ref.node);
      return false;
    case 'HorizontalRule':
      horizontalRule(c, ref.node);
      break;
    case 'FrontMatter':
      frontMatter(c, ref.node);
      return false;
    case 'Table':
      tableSource(c, ref.node);
      return false;
    case 'ColorSpan':
      colorSpan(c, ref.node);
      break;
    case 'MarkSpan':
      markSpan(c, ref.node);
      break;
    case 'InlineMath':
      inlineMath(c, ref.node);
      return false;
    case 'BlockMath':
      blockMathSource(c, ref.node);
      return false;
    case 'Escape':
      if (!c.touched(ref.from, ref.to, 'inline')) c.hide(ref.from, ref.from + 1);
      break;
    case 'FootnoteReference':
      // Drawn `[1]`: the caret shows only while the cursor touches it (M10e gate).
      c.mark(ref.from, ref.to, 'cm-lp-footnote');
      if (!c.touched(ref.from, ref.to, 'inline')) c.hide(ref.from + 1, ref.from + 2);
      break;
    case 'FootnoteLabel':
      // `[^1]:` drawn `[1]`, level with the text; caret and colon show while touched.
      c.mark(ref.from, ref.to, 'cm-lp-footnote-label');
      if (!c.touched(ref.from, ref.to, 'inline')) {
        c.hide(ref.from + 1, ref.from + 2);
        c.hide(ref.to - 1, ref.to);
      }
      break;
    default:
      break;
  }
  return undefined;
}

/**
 * Builds the inline decorations for the given ranges.
 *
 * @param state - The editor state; its syntax tree is used as far as it is parsed.
 * @param ranges - The ranges to decorate: the visible ranges in the editor, the whole document in
 *   tests.
 * @param options - The selection that reveals syntax.
 * @returns A sorted decoration set. It never throws on any text.
 */
export function buildInline(
  state: EditorState,
  ranges: readonly DocRange[],
  options: InlineOptions,
): DecorationSet {
  const tree = syntaxTree(state);
  const c = new Collector(state, options.selection, tree, ranges);
  for (const range of ranges) {
    tree.iterate({ from: range.from, to: range.to, enter: (node) => visit(c, node) });
  }
  return Decoration.set(c.out, true);
}
