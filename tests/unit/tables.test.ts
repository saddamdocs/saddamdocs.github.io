/**
 * Table operations (PLAN-ADDENDUM-1 9.2, `editor/tables.ts`): reading and writing a table, every
 * operation of the menu, sorting, and the cases the addendum lists (escaped pipes, empty cells and
 * alignments, rows without outer pipes, short and long rows, a one-column table, tables in a quote
 * and in a callout).
 */

import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { markdownSupport } from '../../src/lib/editor/language.ts';
import {
  applyTableOperation,
  canApply,
  cellAtPos,
  headerIsEmpty,
  parseTable,
  serializeTable,
  splitRow,
  tableAt,
  tableEdit,
  type CellRef,
  type TableOperation,
} from '../../src/lib/editor/tables.ts';

/** Lines joined. */
const lines = (...l: string[]): string => l.join('\n');

/** A table's text after an operation on a cell, through parse, apply and serialize. */
function op(text: string, operation: Exclude<TableOperation, 'delete-table'>, cell: CellRef) {
  const table = parseTable(text.split('\n'));
  if (table === null) throw new Error('not a table');
  const result = applyTableOperation(table, operation, cell);
  if (result === null) return null;
  return { text: serializeTable(result.table).text, cell: result.cell };
}

/** A state with the app's Markdown. */
function state(text: string, cursor = 0): EditorState {
  return EditorState.create({
    doc: text,
    selection: { anchor: cursor },
    extensions: [markdownSupport()],
  });
}

const SIMPLE = lines('| a | b |', '| --- | --- |', '| 1 | 2 |', '| 3 | 4 |');

describe('splitRow', () => {
  it('splits as the editor does, with and without outer pipes', () => {
    expect(splitRow('| a | b |')).toEqual(['a', 'b']);
    expect(splitRow('a | b')).toEqual(['a', 'b']);
    expect(splitRow('|a||b|')).toEqual(['a', '', 'b']);
    expect(splitRow('| a |')).toEqual(['a']);
  });

  it('keeps escaped pipes, inside inline code too', () => {
    expect(splitRow(String.raw`| a \| b | \`x \| y\` |`)).toEqual([
      String.raw`a \| b`,
      String.raw`\`x \| y\``,
    ]);
    // An escaped backslash does not escape the pipe after it.
    expect(splitRow(String.raw`| a\\| b |`)).toEqual([String.raw`a\\`, 'b']);
  });
});

describe('parseTable and serializeTable', () => {
  it('writes outer pipes, one space inside each cell, and the alignments', () => {
    const table = parseTable(lines('a|b|c|d', ':-|:-:|-:|---', '1|2|3|4').split('\n'));
    expect(table?.align).toEqual(['left', 'center', 'right', null]);
    expect(serializeTable(table!).text).toBe(
      lines('| a | b | c | d |', '| :--- | :---: | ---: | --- |', '| 1 | 2 | 3 | 4 |'),
    );
  });

  it('keeps cell text byte for byte, empty cells included', () => {
    const text = lines(
      String.raw`| **x** | \`a \| b\` |`,
      '| --- | --- |',
      String.raw`|  | a\|b |`,
    );
    expect(serializeTable(parseTable(text.split('\n'))!).text).toBe(
      lines(String.raw`| **x** | \`a \| b\` |`, '| --- | --- |', String.raw`|  | a\|b |`),
    );
  });

  it('pads short rows and keeps the cells of long ones', () => {
    const text = lines('| a | b | c |', '| - | - | - |', '| 1 |', '| 1 | 2 | 3 | 4 | 5 |');
    expect(serializeTable(parseTable(text.split('\n'))!).text).toBe(
      lines('| a | b | c |', '| --- | --- | --- |', '| 1 |  |  |', '| 1 | 2 | 3 | 4 | 5 |'),
    );
  });

  it('keeps the prefix of a table in a quote and in a callout', () => {
    const quote = lines('> | a | b |', '> |---|---|', '> | 1 | 2 |');
    expect(serializeTable(parseTable(quote.split('\n'))!).text).toBe(
      lines('> | a | b |', '> | --- | --- |', '> | 1 | 2 |'),
    );
    const callout = lines('>  a | b', '> --|--', '>  1 | 2');
    expect(op(callout, 'add-row-after', { row: 1, col: 0 })?.text).toBe(
      lines('>  | a | b |', '> | --- | --- |', '>  | 1 | 2 |', '>  |  |  |'),
    );
  });

  it('refuses lines that are not a table', () => {
    expect(parseTable(['| a | b |'])).toBeNull();
    expect(parseTable(['| a | b |', '| --- |'])).toBeNull();
    expect(parseTable(['| a | b |', '| x | y |'])).toBeNull();
  });

  it('gives the offset of every cell', () => {
    const { text, cells } = serializeTable(parseTable(SIMPLE.split('\n'))!);
    expect(text.slice(cells[0]?.[1], (cells[0]?.[1] ?? 0) + 1)).toBe('b');
    expect(text.slice(cells[2]?.[0], (cells[2]?.[0] ?? 0) + 1)).toBe('3');
  });
});

describe('row operations', () => {
  it('adds rows before and after, with the cursor in the new row', () => {
    expect(op(SIMPLE, 'add-row-before', { row: 1, col: 1 })).toEqual({
      text: lines('| a | b |', '| --- | --- |', '|  |  |', '| 1 | 2 |', '| 3 | 4 |'),
      cell: { row: 1, col: 0 },
    });
    expect(op(SIMPLE, 'add-row-after', { row: 0, col: 1 })).toEqual({
      text: lines('| a | b |', '| --- | --- |', '|  |  |', '| 1 | 2 |', '| 3 | 4 |'),
      cell: { row: 1, col: 0 },
    });
  });

  it('moves, duplicates and deletes rows', () => {
    expect(op(SIMPLE, 'move-row-down', { row: 1, col: 1 })).toEqual({
      text: lines('| a | b |', '| --- | --- |', '| 3 | 4 |', '| 1 | 2 |'),
      cell: { row: 2, col: 1 },
    });
    expect(op(SIMPLE, 'move-row-up', { row: 2, col: 0 })?.text).toBe(
      lines('| a | b |', '| --- | --- |', '| 3 | 4 |', '| 1 | 2 |'),
    );
    expect(op(SIMPLE, 'duplicate-row', { row: 2, col: 0 })?.text).toBe(
      lines('| a | b |', '| --- | --- |', '| 1 | 2 |', '| 3 | 4 |', '| 3 | 4 |'),
    );
    expect(op(SIMPLE, 'delete-row', { row: 2, col: 1 })).toEqual({
      text: lines('| a | b |', '| --- | --- |', '| 1 | 2 |'),
      cell: { row: 1, col: 1 },
    });
  });

  it('never moves, duplicates or deletes the header, nor adds a row above it', () => {
    const table = parseTable(SIMPLE.split('\n'))!;
    const header = { row: 0, col: 0 };
    for (const operation of [
      'add-row-before',
      'move-row-up',
      'move-row-down',
      'duplicate-row',
      'delete-row',
    ] as const) {
      expect(canApply(table, operation, header)).toBe(false);
    }
    expect(canApply(table, 'add-row-after', header)).toBe(true);
    expect(canApply(table, 'move-row-up', { row: 1, col: 0 })).toBe(false);
    expect(canApply(table, 'move-row-down', { row: 2, col: 0 })).toBe(false);
  });
});

describe('column operations', () => {
  it('adds columns before and after, with their alignment cell', () => {
    expect(op(SIMPLE, 'add-column-before', { row: 1, col: 0 })).toEqual({
      text: lines('|  | a | b |', '| --- | --- | --- |', '|  | 1 | 2 |', '|  | 3 | 4 |'),
      cell: { row: 1, col: 0 },
    });
    expect(op(SIMPLE, 'add-column-after', { row: 1, col: 1 })?.text).toBe(
      lines('| a | b |  |', '| --- | --- | --- |', '| 1 | 2 |  |', '| 3 | 4 |  |'),
    );
  });

  it('moves columns with their alignment', () => {
    const text = lines('| a | b |', '| :-- | --: |', '| 1 | 2 |');
    expect(op(text, 'move-column-right', { row: 1, col: 0 })).toEqual({
      text: lines('| b | a |', '| ---: | :--- |', '| 2 | 1 |'),
      cell: { row: 1, col: 1 },
    });
  });

  it('aligns, duplicates and deletes columns', () => {
    expect(op(SIMPLE, 'align-center', { row: 0, col: 1 })?.text).toBe(
      lines('| a | b |', '| --- | :---: |', '| 1 | 2 |', '| 3 | 4 |'),
    );
    expect(op(SIMPLE, 'align-right', { row: 0, col: 0 })?.text.split('\n')[1]).toBe(
      '| ---: | --- |',
    );
    expect(op(SIMPLE, 'align-left', { row: 0, col: 0 })?.text.split('\n')[1]).toBe(
      '| :--- | --- |',
    );
    expect(op(SIMPLE, 'duplicate-column', { row: 1, col: 0 })?.text).toBe(
      lines('| a | a | b |', '| --- | --- | --- |', '| 1 | 1 | 2 |', '| 3 | 3 | 4 |'),
    );
    expect(op(SIMPLE, 'delete-column', { row: 1, col: 1 })).toEqual({
      text: lines('| a |', '| --- |', '| 1 |', '| 3 |'),
      cell: { row: 1, col: 0 },
    });
  });

  it('keeps cells beyond the header when a column changes', () => {
    const text = lines('| a | b |', '| - | - |', '| 1 | 2 | 9 |');
    expect(op(text, 'delete-column', { row: 0, col: 0 })?.text).toBe(
      lines('| b |', '| --- |', '| 2 | 9 |'),
    );
  });

  it('handles a one-column table', () => {
    const text = lines('| a |', '| --- |', '| 1 |');
    const table = parseTable(text.split('\n'))!;
    expect(canApply(table, 'delete-column', { row: 1, col: 0 })).toBe(false);
    expect(canApply(table, 'move-column-left', { row: 1, col: 0 })).toBe(false);
    expect(canApply(table, 'move-column-right', { row: 1, col: 0 })).toBe(false);
    expect(op(text, 'add-column-after', { row: 1, col: 0 })?.text).toBe(
      lines('| a |  |', '| --- | --- |', '| 1 |  |'),
    );
  });
});

describe('sorting', () => {
  /** The first column of a sorted one-column table, top to bottom. */
  function sorted(cells: string[], descending = false): string[] {
    const text = lines('| x |', '| --- |', ...cells.map((c) => `| ${c} |`));
    const result = op(text, descending ? 'sort-descending' : 'sort-ascending', { row: 1, col: 0 });
    return (result?.text ?? '')
      .split('\n')
      .slice(2)
      .map((l) => l.slice(2, -2));
  }

  it('sorts text with accents as Portuguese reads it', () => {
    // Accents and case weigh nothing: "ãe" reads as "ae", "ção" as "cao".
    expect(sorted(['ção', 'cabo', 'água', 'Ana', 'casa', 'ãe'])).toEqual([
      'ãe',
      'água',
      'Ana',
      'cabo',
      'ção',
      'casa',
    ]);
  });

  it('sorts decimal and negative numbers by value', () => {
    expect(sorted(['10', '-2', '3,5', '3.25', '+1', '.5'])).toEqual([
      '-2',
      '.5',
      '+1',
      '3.25',
      '3,5',
      '10',
    ]);
    expect(sorted(['10', '-2', '3,5'], true)).toEqual(['10', '3,5', '-2']);
  });

  it('sorts numbers mixed with text as text, digits by value', () => {
    expect(sorted(['item 10', 'item 9', '5', 'abc'])).toEqual(['5', 'abc', 'item 9', 'item 10']);
  });

  it('puts empty cells last either way, and is stable', () => {
    expect(sorted(['b', '', 'a', ''])).toEqual(['a', 'b', '', '']);
    expect(sorted(['b', '', 'a'], true)).toEqual(['b', 'a', '']);
    const text = lines('| k | v |', '| - | - |', '| a | 1 |', '| b | 2 |', '| A | 3 |');
    expect(op(text, 'sort-ascending', { row: 2, col: 0 })).toEqual({
      text: lines('| k | v |', '| --- | --- |', '| a | 1 |', '| A | 3 |', '| b | 2 |'),
      cell: { row: 0, col: 0 },
    });
  });

  it('keeps the header in place', () => {
    expect(sorted(['z', 'a'])).toEqual(['a', 'z']);
  });
});

describe('tables without a header (M10e gate)', () => {
  const ALIGNED = lines('| a | b |', '| :--- | ---: |', '| 1 | 2 |');

  it('removes the header: an empty one above, the old one becomes the first row', () => {
    expect(op(ALIGNED, 'remove-header', { row: 1, col: 1 })).toEqual({
      text: lines('|  |  |', '| :--- | ---: |', '| a | b |', '| 1 | 2 |'),
      cell: { row: 2, col: 1 },
    });
  });

  it('uses the first row as the header again, and only then', () => {
    const headerless = lines('|  |  |', '| :--- | ---: |', '| a | b |', '| 1 | 2 |');
    expect(op(headerless, 'restore-header', { row: 1, col: 0 })).toEqual({
      text: ALIGNED,
      cell: { row: 0, col: 0 },
    });
    expect(op(headerless, 'remove-header', { row: 1, col: 0 })).toBeNull();
    expect(op(ALIGNED, 'restore-header', { row: 1, col: 0 })).toBeNull();
    // An empty header with no row under it stays.
    expect(op(lines('|  |  |', '| --- | --- |'), 'restore-header', { row: 0, col: 0 })).toBeNull();
  });

  it('reads a header of spaces as empty', () => {
    expect(headerIsEmpty([{ cells: [' ', ''] }, { cells: ['x'] }])).toBe(true);
    expect(headerIsEmpty([{ cells: ['', 'b'] }])).toBe(false);
  });
});

describe('in the editor', () => {
  it('finds the table and the cell under the cursor', () => {
    const doc = lines('Text', '', '| a | b |', '|---|---|', '| 1 | 2 |', '', 'After');
    const at = (needle: string, offset = 0): CellRef => {
      const s = state(doc);
      const pos = doc.indexOf(needle) + offset;
      const span = tableAt(s, pos);
      if (span === null) throw new Error('no table');
      return cellAtPos(s, span, pos);
    };
    expect(at('a')).toEqual({ row: 0, col: 0 });
    expect(at('b')).toEqual({ row: 0, col: 1 });
    expect(at('|---|', 2)).toEqual({ row: 0, col: 0 });
    expect(at('2')).toEqual({ row: 1, col: 1 });
    // Past the last pipe: the last cell.
    expect(at('2 |', 3)).toEqual({ row: 1, col: 1 });
    expect(tableAt(state(doc), doc.indexOf('Text'))).toBeNull();
  });

  it('finds a table in a callout', () => {
    const doc = lines('> [!note] Title', '> | a | b |', '> |---|---|', '> | 1 | 2 |');
    const s = state(doc);
    const span = tableAt(s, doc.indexOf('2'));
    expect(span?.lines).toEqual(['> | a | b |', '> |---|---|', '> | 1 | 2 |']);
    expect(cellAtPos(s, span!, doc.indexOf('2'))).toEqual({ row: 1, col: 1 });
  });

  it('rewrites the table in one change and puts the cursor in the cell', () => {
    const doc = lines('| a | b |', '|---|---|', '| 1 | 2 |', '', 'After');
    const s = state(doc);
    const span = tableAt(s, doc.indexOf('1'))!;
    const spec = tableEdit(s, span, 'add-row-after', { row: 1, col: 1 });
    const next = s.update(spec!).state;
    expect(next.doc.toString()).toBe(
      lines('| a | b |', '| --- | --- |', '| 1 | 2 |', '|  |  |', '', 'After'),
    );
    expect(next.selection.main.head).toBe(next.doc.line(4).from + 2);
  });

  it('deletes a table with its line break', () => {
    const doc = lines('Before', '', '| a |', '|---|', '| 1 |', '', 'After');
    const s = state(doc);
    const span = tableAt(s, doc.indexOf('1'))!;
    const next = s.update(tableEdit(s, span, 'delete-table', { row: 1, col: 0 })!).state;
    expect(next.doc.toString()).toBe(lines('Before', '', '', 'After'));
    const end = lines('Before', '', '| a |', '|---|');
    const s2 = state(end);
    const next2 = s2.update(
      tableEdit(s2, tableAt(s2, end.indexOf('a'))!, 'delete-table', { row: 0, col: 0 })!,
    ).state;
    expect(next2.doc.toString()).toBe(lines('Before', ''));
  });

  it('refuses an operation that does not apply', () => {
    const s = state(SIMPLE);
    expect(tableEdit(s, tableAt(s, 2)!, 'delete-row', { row: 0, col: 0 })).toBeNull();
  });
});
