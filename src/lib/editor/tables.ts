/**
 * Table operations (PLAN 4.19): the rows and columns of a GFM table added, moved,
 * duplicated, aligned, deleted and sorted from the right-click menu, and Insert ▸ Table.
 *
 * Pure, in two layers:
 * - `parseTable` reads a table's source lines into rows of cell texts, `serializeTable` writes them
 *   back, and one function per operation changes the parsed table (`tableOperation`). These know
 *   nothing of CodeMirror.
 * - `tableAt`, `cellAtPos` and `tableEdit` find a table in an editor state and turn an operation
 *   into one transaction, which the menu's commands dispatch.
 *
 * The rules of PLAN 4.19:
 * - A row is split into cells at every `|` not escaped by a backslash, exactly as
 *   `@lezer/markdown`'s table parser splits it, so the cells are the ones the editor draws. An
 *   escaped pipe stays escaped, inside inline code too.
 * - A cell's text is kept byte for byte apart from the spaces and tabs around it.
 * - The table is written back with outer pipes, one space inside each cell, and the alignment row
 *   kept per column. A short row is padded with empty cells; cells beyond the header's count are
 *   kept, never dropped.
 * - A table inside a quote, a callout or a list keeps each line's container prefix (`> `, the
 *   indentation); a new row takes the prefix of the row it is added next to.
 * - Rows are numbered with the header as row 0; the alignment row is not a row of its own (the
 *   cursor on it counts as the header).
 * - A table without a header (M10e gate) keeps Markdown's header row, empty: "Remove header" puts
 *   an empty row above the header, which becomes the first ordinary row, and "Use first row as
 *   header" takes that empty row away again. A header with no text is not drawn (`headerIsEmpty`).
 *
 * Talks to: `@codemirror/state`, `@codemirror/language` (the syntax tree), `@lezer/common`.
 */

import { syntaxTree } from '@codemirror/language';
import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';

/** A column's alignment, from its cell of the alignment row. */
export type Align = 'left' | 'center' | 'right' | null;

/** One row of a table: its container prefix and its cells' texts. */
export interface TableRow {
  /** What stands before the row on its line: quote markers and indentation. */
  readonly prefix: string;
  /** The cells' texts, trimmed of the spaces and tabs around them. */
  readonly cells: readonly string[];
}

/** A table read from its source. */
export interface ParsedTable {
  /** The header (row 0), then the body rows. */
  readonly rows: readonly TableRow[];
  /** The alignment row's prefix. */
  readonly delimiterPrefix: string;
  /** One alignment per header column. */
  readonly align: readonly Align[];
}

/** A cell, by row (the header is 0) and column. */
export interface CellRef {
  readonly row: number;
  readonly col: number;
}

/** The operations of the menu (PLAN 4.19, as Felipe approved them at the M10a gate). */
export type TableOperation =
  | 'add-row-before'
  | 'add-row-after'
  | 'move-row-up'
  | 'move-row-down'
  | 'duplicate-row'
  | 'delete-row'
  | 'add-column-before'
  | 'add-column-after'
  | 'move-column-left'
  | 'move-column-right'
  | 'align-left'
  | 'align-center'
  | 'align-right'
  | 'duplicate-column'
  | 'delete-column'
  | 'sort-ascending'
  | 'sort-descending'
  | 'remove-header'
  | 'restore-header'
  | 'delete-table';

/** A line's container prefix: quote markers and the indentation around them. */
const PREFIX = /^(?:[ \t]*>[ \t]?)*[ \t]*/;

/** A cell of the alignment row: dashes with an optional colon at either end. */
const DELIMITER_CELL = /^:?-+:?$/;

/**
 * Splits a row's text into its cells, as `@lezer/markdown`'s `parseRow` does: at every `|` not
 * escaped by a backslash; a `|` with nothing before it opens the row and makes no cell, and
 * nothing after the last `|` makes none. Each cell is trimmed of spaces and tabs, but an escaped
 * one is kept.
 *
 * @param text - The row, without its container prefix.
 * @returns The cells' texts.
 */
export function splitRow(text: string): string[] {
  const cells: string[] = [];
  let first = true;
  let cellStart = -1;
  let cellEnd = -1;
  let esc = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    if (ch === 124 && !esc) {
      if (!first || cellStart > -1) {
        cells.push(cellStart < 0 ? '' : text.slice(cellStart, cellEnd));
      }
      first = false;
      cellStart = -1;
      cellEnd = -1;
    } else if (esc || (ch !== 32 && ch !== 9)) {
      if (cellStart < 0) cellStart = i;
      cellEnd = i + 1;
    }
    esc = !esc && ch === 92;
  }
  if (cellStart > -1) {
    cells.push(text.slice(cellStart, cellEnd));
  }
  return cells;
}

/** A stretch of a row's text: offsets from the row's start. */
export interface Stretch {
  readonly from: number;
  readonly to: number;
}

/**
 * Where each cell of a row stands between its pipes, by the rules of `splitRow`: the whole stretch
 * between two pipes, spaces included.
 *
 * @param text - The row, without its container prefix.
 * @returns One stretch per cell.
 */
export function cellStretches(text: string): Stretch[] {
  const out: Stretch[] = [];
  let first = true;
  let start = 0;
  let content = false;
  let esc = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    if (ch === 124 && !esc) {
      if (!first || content) out.push({ from: start, to: i });
      first = false;
      start = i + 1;
      content = false;
    } else if (esc || (ch !== 32 && ch !== 9)) {
      content = true;
    }
    esc = !esc && ch === 92;
  }
  if (content) out.push({ from: start, to: text.length });
  return out;
}

/**
 * The part of a cell's stretch that its editor holds (M10e gate, `tableEditing.ts`): all of it but
 * one space or tab of padding at each end. Any other space is part of the text being typed, so a
 * space typed after a word stays while the next word comes.
 *
 * @param text - The row, without its container prefix.
 * @param stretch - The cell's stretch, from `cellStretches`.
 * @returns The editable stretch; empty, between the paddings, for an empty cell.
 */
export function editableStretch(text: string, stretch: Stretch): Stretch {
  const blank = (i: number): boolean => text[i] === ' ' || text[i] === '\t';
  const from = stretch.from < stretch.to && blank(stretch.from) ? stretch.from + 1 : stretch.from;
  const to = stretch.to - 1 >= from && blank(stretch.to - 1) ? stretch.to - 1 : stretch.to;
  return { from, to: Math.max(from, to) };
}

/**
 * The editable range of every cell of a table in the document, by row (the header 0, the
 * alignment row skipped) and column; only the header's count of columns.
 *
 * @param state - The editor state.
 * @param span - The table, from `tableAt`.
 * @returns Absolute ranges; a row with fewer cells has fewer ranges.
 */
export function sourceCells(state: EditorState, span: TableSpan): Stretch[][] {
  const columns = splitRow(splitPrefix(span.lines[0] ?? '').text).length;
  const rows: Stretch[][] = [];
  span.lines.forEach((lineText, index) => {
    if (index === 1) return;
    const line = state.doc.line(span.firstLine + index);
    const { prefix, text } = splitPrefix(lineText);
    const base = line.from + prefix.length;
    rows.push(
      cellStretches(text)
        .slice(0, columns)
        .map((stretch) => {
          const edit = editableStretch(text, stretch);
          return { from: base + edit.from, to: base + edit.to };
        }),
    );
  });
  return rows;
}

/**
 * The text that completes a short row to `columns` cells: a closing pipe if it has none, then an
 * empty cell per missing one (M10e gate: a drawn but missing cell is made before it is edited).
 *
 * @param lineText - The row's line.
 * @param columns - The header's count of columns.
 * @returns The text to append to the line; '' when the row is complete.
 */
export function rowCompletion(lineText: string, columns: number): string {
  const { text } = splitPrefix(lineText);
  const missing = columns - cellStretches(text).length;
  if (missing <= 0) return '';
  const trimmed = text.trimEnd();
  const closed = cellStretches(`${trimmed}x`).length > cellStretches(trimmed).length;
  return `${closed ? '' : ' |'}${'  |'.repeat(missing)}`;
}

/** A line split into its container prefix and the rest. */
function splitPrefix(line: string): { prefix: string; text: string } {
  const prefix = PREFIX.exec(line)?.[0] ?? '';
  return { prefix, text: line.slice(prefix.length) };
}

/** The alignment of one cell of the alignment row. */
function alignOf(cell: string): Align {
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  if (left && right) return 'center';
  if (right) return 'right';
  if (left) return 'left';
  return null;
}

/**
 * Reads a table from its source lines.
 *
 * @param lines - The table's whole lines: the header, the alignment row, then the body rows.
 * @returns The table, or null when the lines are not one (no alignment row, or one whose cells do
 *   not match the header's count).
 */
export function parseTable(lines: readonly string[]): ParsedTable | null {
  const [headerLine, delimiterLine, ...bodyLines] = lines;
  if (headerLine === undefined || delimiterLine === undefined) return null;
  const header = splitPrefix(headerLine);
  const delimiter = splitPrefix(delimiterLine);
  const headerCells = splitRow(header.text);
  const delimiterCells = splitRow(delimiter.text);
  if (headerCells.length === 0 || delimiterCells.length !== headerCells.length) return null;
  if (!delimiterCells.every((cell) => DELIMITER_CELL.test(cell))) return null;
  const rows: TableRow[] = [{ prefix: header.prefix, cells: headerCells }];
  for (const line of bodyLines) {
    const body = splitPrefix(line);
    rows.push({ prefix: body.prefix, cells: splitRow(body.text) });
  }
  return { rows, delimiterPrefix: delimiter.prefix, align: delimiterCells.map(alignOf) };
}

/** The alignment row's cell for an alignment. */
function delimiterCell(align: Align): string {
  switch (align) {
    case 'left':
      return ':---';
    case 'center':
      return ':---:';
    case 'right':
      return '---:';
    default:
      return '---';
  }
}

/** The number of columns: the header's. */
function columnCount(table: ParsedTable): number {
  return table.rows[0]?.cells.length ?? 0;
}

/** A row's cells padded with empty cells to the header's count; longer rows are kept whole. */
function padded(cells: readonly string[], columns: number): string[] {
  const out = [...cells];
  while (out.length < columns) out.push('');
  return out;
}

/**
 * Writes a table back (PLAN 4.19, "Rewriting"): outer pipes, one space inside each cell, the alignment
 * row per column, short rows padded, long rows kept.
 *
 * @param table - The table.
 * @returns The text, its lines joined by `\n`, and the offset in it of every cell's content (by
 *   row, the header first; the alignment row has none).
 */
export function serializeTable(table: ParsedTable): { text: string; cells: number[][] } {
  const columns = columnCount(table);
  const lines: string[] = [];
  const offsets: number[][] = [];
  let at = 0;
  const write = (prefix: string, cells: readonly string[]): number[] => {
    const starts: number[] = [];
    let line = `${prefix}|`;
    for (const cell of cells) {
      line += ' ';
      starts.push(at + line.length);
      line += `${cell} |`;
    }
    lines.push(line);
    at += line.length + 1;
    return starts;
  };
  table.rows.forEach((row, index) => {
    offsets.push(write(row.prefix, padded(row.cells, columns)));
    if (index === 0) {
      write(
        table.delimiterPrefix,
        Array.from({ length: columns }, (_, i) => delimiterCell(table.align[i] ?? null)),
      );
    }
  });
  return { text: lines.join('\n'), cells: offsets };
}

/** Whether a cell's text reads as a number (PLAN 4.19): digits, a sign, one `.` or `,`. */
const NUMBER = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/;

/** Compares text cells: Portuguese and English rules, digits by value, accents and case alike. */
const COLLATOR = new Intl.Collator(['pt', 'en'], { numeric: true, sensitivity: 'base' });

/**
 * The body rows sorted by a column (PLAN 4.19, "Sorting"): by value when every non-empty cell of the
 * column reads as a number, otherwise as text with `COLLATOR`; empty cells last either way; stable.
 */
function sortedRows(table: ParsedTable, col: number, descending: boolean): TableRow[] {
  const body = table.rows.slice(1);
  const key = (row: TableRow): string => (row.cells[col] ?? '').trim();
  const numeric = body.every((row) => key(row) === '' || NUMBER.test(key(row)));
  const value = (text: string): number => Number(text.replace(',', '.'));
  const indexed = body.map((row, index) => ({ row, index }));
  indexed.sort((a, b) => {
    const x = key(a.row);
    const y = key(b.row);
    if (x === '' || y === '') {
      if (x === y) return a.index - b.index;
      return x === '' ? 1 : -1;
    }
    let order = numeric ? value(x) - value(y) : COLLATOR.compare(x, y);
    if (descending) order = -order;
    return order === 0 ? a.index - b.index : order;
  });
  return indexed.map((entry) => entry.row);
}

/**
 * Whether a table's header row holds no text: such a table is drawn without a header (M10e gate).
 *
 * @param rows - The table's rows, header first, as cell texts.
 * @returns True when every header cell is empty.
 */
export function headerIsEmpty(rows: readonly { readonly cells: readonly string[] }[]): boolean {
  return (rows[0]?.cells ?? []).every((cell) => cell.trim() === '');
}

/**
 * Whether an operation applies to a cell (PLAN 4.19): the header row is never moved, duplicated or
 * deleted, and nothing is added above it; the first row does not move up, nor the last one down;
 * a header with text can be removed, an empty one replaced by the first row;
 * the edge columns do not move outwards; the last column is not deleted; sorting needs body rows.
 *
 * @param table - The table.
 * @param operation - The operation.
 * @param cell - The cell the menu was opened on.
 * @returns True when the menu item is enabled.
 */
export function canApply(table: ParsedTable, operation: TableOperation, cell: CellRef): boolean {
  const last = table.rows.length - 1;
  const columns = columnCount(table);
  switch (operation) {
    case 'add-row-before':
    case 'duplicate-row':
    case 'delete-row':
      return cell.row > 0;
    case 'move-row-up':
      return cell.row > 1;
    case 'move-row-down':
      return cell.row > 0 && cell.row < last;
    case 'move-column-left':
      return cell.col > 0;
    case 'move-column-right':
      return cell.col < columns - 1;
    case 'delete-column':
      return columns > 1;
    case 'sort-ascending':
    case 'sort-descending':
      return last >= 1;
    case 'remove-header':
      return !headerIsEmpty(table.rows);
    case 'restore-header':
      return headerIsEmpty(table.rows) && last >= 1;
    default:
      return true;
  }
}

/** The table with every row padded to the header's count, so a column can be changed in all. */
function normalized(table: ParsedTable): { rows: TableRow[]; columns: number } {
  const columns = columnCount(table);
  return {
    rows: table.rows.map((row) => ({ prefix: row.prefix, cells: padded(row.cells, columns) })),
    columns,
  };
}

/** A row with one cell list replaced. */
function withCells(row: TableRow, cells: readonly string[]): TableRow {
  return { prefix: row.prefix, cells };
}

/** An array with the items at `i` and `j` swapped. */
function swapped<T>(items: readonly T[], i: number, j: number): T[] {
  const out = [...items];
  const a = out[i];
  const b = out[j];
  if (a === undefined || b === undefined) return out;
  out[i] = b;
  out[j] = a;
  return out;
}

/** An array with `item` inserted at `index`. */
function inserted<T>(items: readonly T[], index: number, item: T): T[] {
  return [...items.slice(0, index), item, ...items.slice(index)];
}

/** An array without the item at `index`. */
function removed<T>(items: readonly T[], index: number): T[] {
  return [...items.slice(0, index), ...items.slice(index + 1)];
}

/**
 * Applies an operation (PLAN 4.19) to a parsed table.
 *
 * @param table - The table.
 * @param operation - Any operation but `delete-table`, which `tableEdit` handles.
 * @param cell - The cell the menu was opened on.
 * @returns The new table and the cell the cursor goes to (the new row's first cell, the moved
 *   cell, or the one that took a deleted one's place), or null when the operation does not apply.
 */
export function applyTableOperation(
  table: ParsedTable,
  operation: Exclude<TableOperation, 'delete-table'>,
  cell: CellRef,
): { table: ParsedTable; cell: CellRef } | null {
  if (!canApply(table, operation, cell)) return null;
  const { rows, columns } = normalized(table);
  const { row, col } = cell;
  const at = rows[row];
  if (at === undefined || col < 0) return null;
  const emptyRow = (): TableRow => ({ prefix: at.prefix, cells: Array<string>(columns).fill('') });
  const build = (
    nextRows: TableRow[],
    target: CellRef,
    align: readonly Align[] = table.align,
  ): { table: ParsedTable; cell: CellRef } => ({
    table: { rows: nextRows, delimiterPrefix: table.delimiterPrefix, align },
    cell: target,
  });
  switch (operation) {
    case 'add-row-before':
      return build(inserted(rows, row, emptyRow()), { row, col: 0 });
    case 'add-row-after':
      return build(inserted(rows, row + 1, emptyRow()), { row: row + 1, col: 0 });
    case 'move-row-up':
      return build(swapped(rows, row, row - 1), { row: row - 1, col });
    case 'move-row-down':
      return build(swapped(rows, row, row + 1), { row: row + 1, col });
    case 'duplicate-row':
      return build(inserted(rows, row + 1, { ...at }), { row: row + 1, col });
    case 'delete-row': {
      const next = removed(rows, row);
      return build(next, { row: Math.min(row, next.length - 1), col });
    }
    case 'add-column-before':
    case 'add-column-after': {
      const index = operation === 'add-column-before' ? col : col + 1;
      const next = rows.map((r) => withCells(r, inserted(r.cells, index, '')));
      return build(next, { row, col: index }, inserted(table.align, index, null));
    }
    case 'move-column-left':
    case 'move-column-right': {
      const other = operation === 'move-column-left' ? col - 1 : col + 1;
      const next = rows.map((r) => withCells(r, swapped(r.cells, col, other)));
      return build(next, { row, col: other }, swapped(table.align, col, other));
    }
    case 'align-left':
    case 'align-center':
    case 'align-right': {
      const align = [...table.align];
      align[col] =
        operation === 'align-left' ? 'left' : operation === 'align-center' ? 'center' : 'right';
      return build(rows, cell, align);
    }
    case 'duplicate-column': {
      const next = rows.map((r) => withCells(r, inserted(r.cells, col + 1, r.cells[col] ?? '')));
      return build(
        next,
        { row, col: col + 1 },
        inserted(table.align, col + 1, table.align[col] ?? null),
      );
    }
    case 'delete-column': {
      const next = rows.map((r) => withCells(r, removed(r.cells, col)));
      return build(next, { row, col: Math.min(col, columns - 2) }, removed(table.align, col));
    }
    case 'sort-ascending':
    case 'sort-descending': {
      const header = rows[0];
      if (header === undefined) return null;
      const sorted = sortedRows({ ...table, rows }, col, operation === 'sort-descending');
      return build([header, ...sorted], { row: 0, col });
    }
    case 'remove-header': {
      const header = rows[0];
      if (header === undefined) return null;
      const empty = { prefix: header.prefix, cells: Array<string>(columns).fill('') };
      return build([empty, ...rows], { row: row + 1, col });
    }
    case 'restore-header':
      return build(rows.slice(1), { row: Math.max(0, row - 1), col });
  }
}

/** A table found in an editor state. */
export interface TableSpan {
  /** The start of its first line. */
  readonly from: number;
  /** The end of its last line. */
  readonly to: number;
  /** Its source lines, header first. */
  readonly lines: readonly string[];
  /** The line number of its header. */
  readonly firstLine: number;
}

/**
 * The table that holds a position, if any (the innermost `Table` node of the syntax tree).
 *
 * @param state - The editor state.
 * @param pos - A position in the document.
 * @returns The table's whole lines, or null.
 */
export function tableAt(state: EditorState, pos: number): TableSpan | null {
  const tree = syntaxTree(state);
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = tree.resolveInner(pos, side); node; node = node.parent) {
      if (node.name !== 'Table') continue;
      const first = state.doc.lineAt(node.from);
      const last = state.doc.lineAt(node.to);
      const lines: string[] = [];
      for (let n = first.number; n <= last.number; n += 1) lines.push(state.doc.line(n).text);
      return { from: first.from, to: last.to, lines, firstLine: first.number };
    }
  }
  return null;
}

/**
 * The cell that holds a position in a table's source (PLAN 4.19: "the cell under the cursor"). The
 * alignment row counts as the header; a position past the last cell counts as the last one.
 *
 * @param state - The editor state.
 * @param span - The table, from `tableAt`.
 * @param pos - The position.
 * @returns The cell.
 */
export function cellAtPos(state: EditorState, span: TableSpan, pos: number): CellRef {
  const line = state.doc.lineAt(pos);
  const index = line.number - span.firstLine;
  const row = index <= 1 ? 0 : index - 1;
  const { prefix, text } = splitPrefix(line.text);
  const offset = Math.min(text.length, pos - line.from - prefix.length);
  // Count the cells closed before the position, by the rules of `splitRow`.
  let col = 0;
  let first = true;
  let content = false;
  let esc = false;
  for (let i = 0; i < offset; i += 1) {
    const ch = text.charCodeAt(i);
    if (ch === 124 && !esc) {
      if (!first || content) col += 1;
      first = false;
      content = false;
    } else if (esc || (ch !== 32 && ch !== 9)) {
      content = true;
    }
    esc = !esc && ch === 92;
  }
  const columns = splitRow(splitPrefix(span.lines[0] ?? '').text).length;
  return { row, col: Math.max(0, Math.min(col, columns - 1)) };
}

/**
 * The transaction of a table operation: the table rewritten in one change, the cursor in the cell
 * the operation affected (PLAN 4.19). Delete table removes its lines and leaves the cursor where it was.
 *
 * @param state - The editor state.
 * @param span - The table, from `tableAt`.
 * @param operation - The operation.
 * @param cell - The cell the menu was opened on.
 * @returns The transaction spec, or null when the operation does not apply.
 */
export function tableEdit(
  state: EditorState,
  span: TableSpan,
  operation: TableOperation,
  cell: CellRef,
): TransactionSpec | null {
  if (operation === 'delete-table') {
    // The line break after the table goes with it, or the one before at the end of the note.
    const to = span.to < state.doc.length ? span.to + 1 : span.to;
    const from = to === span.to && span.from > 0 ? span.from - 1 : span.from;
    return {
      changes: { from, to },
      selection: EditorSelection.cursor(from),
      scrollIntoView: true,
      userEvent: 'delete.table',
    };
  }
  const table = parseTable(span.lines);
  if (table === null) return null;
  const result = applyTableOperation(table, operation, cell);
  if (result === null) return null;
  const { text, cells } = serializeTable(result.table);
  const target = cells[result.cell.row]?.[result.cell.col] ?? 0;
  return {
    changes: { from: span.from, to: span.to, insert: text },
    selection: EditorSelection.cursor(span.from + target),
    scrollIntoView: true,
    userEvent: operation.startsWith('sort') ? 'input.table.sort' : 'input.table',
  };
}
