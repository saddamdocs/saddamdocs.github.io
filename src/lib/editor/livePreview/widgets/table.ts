/**
 * A rendered GFM table (PLAN 4.2 "Table", 6.1 "Widgets"), drawn in place of the table's lines
 * while the cursor is outside it: a header row (none when it holds no text), the body rows, and
 * each column's alignment.
 *
 * Cells come from the syntax tree as runs of text with classes (`tableModel`), so their bold,
 * italic, strikethrough, highlights, code, links and coloured text look as they do in the text, and
 * inline math is drawn by KaTeX (`MathWidget`). Nothing of the note is ever parsed as HTML: every other run
 * becomes a text node.
 *
 * A click on a cell puts the cursor in that cell's source (`blocks.ts` handles the click), which
 * reveals the table's source. A Ctrl+click on a link in a cell opens it instead
 * (`editor/linkOpening.ts`): each link's text carries its address in `data-href`.
 *
 * Talks to: `@codemirror/view`, `@codemirror/state`, `@lezer/common`, `widgets/math.ts`. Styled by
 * `livePreview/theme.ts` (`.cm-lp-table`).
 */

import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import { WidgetType } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import { externalHref, linkDestination } from '../../linkOpening.ts';
import { releaseSideScroll, sideScroll } from './sideScroll.ts';
import { MathWidget } from './math.ts';
import { colorOfTag } from '../parser/colorSpan.ts';
import { backgroundOfTag } from '../parser/markSpan.ts';
import { highlightDrawColor } from '../../../settings/themes.ts';

/** A piece of a cell's text and the classes it is drawn with. */
export interface Run {
  readonly text: string;
  readonly classes: readonly string[];
  /**
   * On a link's text only: the address a Ctrl+click opens (PLAN 4.6), or '' for a link that is
   * never followed (to a note or a file).
   */
  readonly link?: string;
  /** On inline math only: the TeX between the delimiters; `text` is the whole source. */
  readonly math?: string;
  /** Inside a colour span (PLAN 4.14): its validated `#rrggbb` colour. */
  readonly color?: string;
  /** Inside a coloured highlight (PLAN-ADDENDUM-1 9.1): its validated `#rrggbb` background. */
  readonly background?: string;
}

/** One cell: its runs, and where its content starts in the document. */
export interface Cell {
  readonly runs: readonly Run[];
  /** Offset of the cell's first character (or of where it would be, for an empty cell). */
  readonly from: number;
}

/** A column's alignment from the delimiter row. */
export type Align = 'left' | 'center' | 'right' | null;

/** What a table draws. */
export interface TableModel {
  readonly align: readonly Align[];
  readonly header: readonly Cell[];
  readonly rows: readonly (readonly Cell[])[];
}

/** Classes of the inline styles a cell can hold, by node name. */
const CELL_STYLES: Readonly<Record<string, string>> = {
  Emphasis: 'cm-lp-em',
  StrongEmphasis: 'cm-lp-strong',
  Strikethrough: 'cm-lp-strike',
  Highlight: 'cm-lp-highlight',
  InlineCode: 'cm-lp-code',
  HTMLTag: 'cm-lp-html',
  Comment: 'cm-lp-html',
};

/** Syntax that is dropped from a cell's text: the markers of the styles above. */
const CELL_MARKS = new Set([
  'EmphasisMark',
  'CodeMark',
  'StrikethroughMark',
  'HighlightMark',
  'ColorTag',
  'MarkTag',
]);

/** Nodes drawn as their source text, unstyled: images are not drawn inside a table. */
const CELL_SOURCE = new Set(['Image']);

/**
 * Appends the runs of `from..to` inside `node`, children styled by their kind. `link` and `color`
 * are those of an enclosing link and colour span.
 */
function collectRuns(
  state: EditorState,
  node: SyntaxNode,
  from: number,
  to: number,
  classes: readonly string[],
  out: Run[],
  link?: string,
  color?: string,
  background?: string,
): void {
  const push = (a: number, b: number, cls: readonly string[], href = link): void => {
    if (b <= a) return;
    out.push({
      text: state.sliceDoc(a, b),
      classes: cls,
      ...(href === undefined ? {} : { link: href }),
      ...(color === undefined ? {} : { color }),
      ...(background === undefined ? {} : { background }),
    });
  };
  /** The address a link node opens, or '' when it is never followed. */
  const hrefOf = (node: SyntaxNode): string => {
    const destination = linkDestination(state, syntaxTree(state), node);
    return destination === null ? '' : (externalHref(destination) ?? '');
  };
  let at = from;
  for (let child = node.firstChild; child !== null; child = child.nextSibling) {
    if (child.to <= from || child.from >= to) continue;
    push(at, child.from, classes);
    at = Math.max(at, child.to);
    const name = child.name;
    if (CELL_MARKS.has(name)) continue;
    if (name === 'Escape') {
      push(child.from + 1, child.to, classes);
      continue;
    }
    if (name === 'FootnoteReference') {
      // Drawn `[1]`, as in the text (`buildInline.ts`).
      const cls = [...classes, 'cm-lp-footnote'];
      push(child.from, child.from + 1, cls);
      push(child.from + 2, child.to, cls);
      continue;
    }
    if (CELL_SOURCE.has(name)) {
      push(child.from, child.to, classes);
      continue;
    }
    if (name === 'InlineMath') {
      const tex = child.getChild('MathText');
      out.push({
        text: state.sliceDoc(child.from, child.to),
        classes,
        math: tex === null ? '' : state.sliceDoc(tex.from, tex.to),
        ...(color === undefined ? {} : { color }),
        ...(background === undefined ? {} : { background }),
      });
      continue;
    }
    if (name === 'ColorSpan') {
      const tag = child.getChild('ColorTag');
      const spanColor = tag === null ? null : colorOfTag(state.sliceDoc(tag.from, tag.to));
      const inner = spanColor ?? color;
      collectRuns(state, child, child.from, child.to, classes, out, link, inner, background);
      continue;
    }
    if (name === 'MarkSpan') {
      const tag = child.getChild('MarkTag');
      const mark = tag === null ? null : backgroundOfTag(state.sliceDoc(tag.from, tag.to));
      const inner = mark ?? background;
      collectRuns(state, child, child.from, child.to, classes, out, link, color, inner);
      continue;
    }
    if (name === 'Link') {
      // Only the link's text: `[`, `](url "title")` and reference labels are hidden.
      const marks = child.getChildren('LinkMark');
      const open = marks[0];
      const close = marks[1];
      const linkClasses = [...classes, 'cm-lp-link'];
      const href = hrefOf(child);
      if (open !== undefined && close !== undefined) {
        collectRuns(state, child, open.to, close.from, linkClasses, out, href, color, background);
      } else {
        push(child.from, child.to, linkClasses, href);
      }
      continue;
    }
    if (name === 'Autolink') {
      const url = child.getChild('URL');
      const href = hrefOf(child);
      push(url?.from ?? child.from, url?.to ?? child.to, [...classes, 'cm-lp-link'], href);
      continue;
    }
    if (name === 'URL') {
      // A bare address (GFM extended autolink).
      push(child.from, child.to, [...classes, 'cm-lp-link'], hrefOf(child));
      continue;
    }
    const style = CELL_STYLES[name];
    collectRuns(
      state,
      child,
      child.from,
      child.to,
      style === undefined ? classes : [...classes, style],
      out,
      link,
      color,
      background,
    );
  }
  push(at, to, classes);
}

/** The cells of a header or body row, split at its `|` delimiters. */
function rowCells(state: EditorState, row: SyntaxNode): Cell[] {
  const delimiters = row.getChildren('TableDelimiter');
  const cuts: { from: number; to: number }[] = [];
  let start = row.from;
  for (const d of delimiters) {
    cuts.push({ from: start, to: d.from });
    start = d.to;
  }
  cuts.push({ from: start, to: row.to });
  // A leading or trailing `|` leaves an empty piece outside the table: drop it.
  if (cuts.length > 1 && state.sliceDoc(cuts[0]?.from ?? 0, cuts[0]?.to ?? 0).trim() === '') {
    cuts.shift();
  }
  const last = cuts[cuts.length - 1];
  if (cuts.length > 1 && last !== undefined && state.sliceDoc(last.from, last.to).trim() === '') {
    cuts.pop();
  }
  const cellNodes = row.getChildren('TableCell');
  return cuts.map((cut) => {
    const node = cellNodes.find((n) => n.from >= cut.from && n.to <= cut.to);
    const runs: Run[] = [];
    if (node !== undefined) collectRuns(state, node, node.from, node.to, [], runs);
    const from = node?.from ?? Math.min(cut.to, cut.from + 1);
    return { runs, from };
  });
}

/** Column alignments from the delimiter row (`:--`, `:-:`, `--:`). */
function alignments(text: string): Align[] {
  const trimmed = text.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((part) => {
    const p = part.trim();
    const left = p.startsWith(':');
    const right = p.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    if (left) return 'left';
    return null;
  });
}

/**
 * Reads a `Table` node into what the widget draws. Rows with fewer cells than the header are
 * padded; extra cells are dropped, as GFM does.
 *
 * @param state - The editor state.
 * @param table - The `Table` node.
 * @returns The model.
 */
export function tableModel(state: EditorState, table: SyntaxNode): TableModel {
  const headerNode = table.getChild('TableHeader');
  const header = headerNode === null ? [] : rowCells(state, headerNode);
  const columns = header.length;
  // The delimiter row is a lone TableDelimiter child of the table itself.
  const delimiterRow = table.getChildren('TableDelimiter')[0];
  const align =
    delimiterRow === undefined
      ? []
      : alignments(state.sliceDoc(delimiterRow.from, delimiterRow.to)).slice(0, columns);
  const rows = table.getChildren('TableRow').map((row) => {
    const cells = rowCells(state, row).slice(0, columns);
    while (cells.length < columns) cells.push({ runs: [], from: row.to });
    return cells;
  });
  return { align, header, rows };
}

/**
 * Whether a table's header holds no text, so it is drawn without one (M10e gate).
 *
 * @param model - The table.
 * @returns True when every header cell is empty.
 */
export function headerless(model: TableModel): boolean {
  return model.header.every((cell) => cell.runs.every((run) => run.text.trim() === ''));
}

/** The drawn text of a model, without positions: two tables with equal keys draw the same. */
function modelKey(model: TableModel): string {
  const cell = (c: Cell): unknown =>
    c.runs.map((r) => [r.text, r.classes, r.link, r.color, r.background]);
  return JSON.stringify([model.align, model.header.map(cell), model.rows.map((r) => r.map(cell))]);
}

/** Line height of a table row, in px, for the estimate before it is drawn. */
const ROW_HEIGHT_PX = 33;

/** A rendered table, replacing the table's lines. */
export class TableWidget extends WidgetType {
  /** Name used by the golden tests. */
  readonly kind = 'table';
  /** For the golden tests: the size of the table. */
  readonly detail: string;
  private readonly key: string;

  /**
   * @param model - What to draw.
   * @param ready - Whether KaTeX had loaded when the widget was made, for formulas in cells.
   */
  constructor(
    readonly model: TableModel,
    readonly ready = false,
  ) {
    super();
    this.key = `${ready ? '1' : '0'}${modelKey(model)}`;
    this.detail = `${String(model.header.length)}x${String(model.rows.length)}`;
  }

  /** Tables that draw the same text reuse their DOM, wherever they moved. */
  override eq(other: WidgetType): boolean {
    return other instanceof TableWidget && other.key === this.key;
  }

  /** The estimate CodeMirror uses before the table is drawn. */
  override get estimatedHeight(): number {
    return (this.model.rows.length + 1) * ROW_HEIGHT_PX + 16;
  }

  /** A `table` element; every cell's text is a text node. */
  toDOM(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'cm-lp-table-wrap';
    const table = document.createElement('table');
    table.className = 'cm-lp-table';
    const fill = (el: HTMLElement, cell: Cell, column: number): void => {
      const align = this.model.align[column];
      if (align !== null && align !== undefined) el.style.textAlign = align;
      for (const run of cell.runs) {
        if (run.math !== undefined) {
          const math = new MathWidget(run.math, false, run.text, this.ready).toDOM();
          if (run.color !== undefined) math.style.color = run.color;
          if (run.background !== undefined) {
            math.style.backgroundColor = highlightDrawColor(run.background);
          }
          el.append(math);
        } else if (
          run.classes.length === 0 &&
          run.link === undefined &&
          run.color === undefined &&
          run.background === undefined
        ) {
          el.append(document.createTextNode(run.text));
        } else {
          const span = document.createElement('span');
          span.className = run.classes.join(' ');
          span.textContent = run.text;
          // A validated `#rrggbb` from the parser (PLAN 4.14), set as a style property.
          if (run.color !== undefined) span.style.color = run.color;
          // The same for a coloured highlight, drawn translucent (PLAN-ADDENDUM-1 9.1, 6.1).
          if (run.background !== undefined) {
            span.style.backgroundColor = highlightDrawColor(run.background);
          }
          if (run.link !== undefined) {
            span.dataset.link = '';
            span.dataset.href = run.link;
          }
          el.append(span);
        }
      }
    };
    // A header with no text is not drawn: the table has none (M10e gate, `editor/tables.ts`).
    if (!headerless(this.model)) {
      const head = table.createTHead().insertRow();
      this.model.header.forEach((cell, i) => {
        const th = document.createElement('th');
        fill(th, cell, i);
        head.append(th);
      });
    }
    const body = table.createTBody();
    for (const row of this.model.rows) {
      const tr = body.insertRow();
      row.forEach((cell, i) => fill(tr.insertCell(), cell, i));
    }
    wrap.append(table);
    // PLAN-ADDENDUM-1 7.3: a table wider than the column scrolls in its own box.
    return sideScroll(wrap, this.key);
  }

  /** Stops watching the box's size. */
  override destroy(dom: HTMLElement): void {
    releaseSideScroll(dom);
  }

  /** Clicks reach the editor, which puts the cursor in the clicked cell (`blocks.ts`). */
  override ignoreEvent(): boolean {
    return false;
  }
}
