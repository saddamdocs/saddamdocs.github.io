/**
 * Editing a table where it is drawn (M10e gate, Felipe: tables "should always be rendered, except
 * when on Source code mode. Even if the user clicks on it."). In live preview a table is always
 * its widget (`blocks.ts`); while the note's selection is inside one cell, that cell holds a small
 * editor of its own, the cell editor, over the cell's text in the note.
 *
 * - The note is the one truth. A change typed in the cell editor is passed on at once as the same
 *   change to the note, with the same user event, so undo, saving, sync and the word count see
 *   ordinary typing. A change to the note from elsewhere (undo, another device, a menu command) is
 *   copied into the cell editor.
 * - The note's selection follows the cell editor's, so the menus, Ctrl+B and Alt+T act on what is
 *   selected in the cell. Keys the cell editor leaves (Ctrl+Z, Ctrl+B, Ctrl+K, Ctrl+F, Ctrl+E…)
 *   reach the note's shortcuts (`widgets/table.ts`, `ignoreEvent`).
 * - A cell editor holds the cell's text between its pipes but one space of padding at each end
 *   (`tables.ts`, `editableStretch`), so spaces typed between words stay.
 * - Tab and Shift+Tab go to the next and previous cell, Enter to the cell below; past the last cell
 *   or row they add a row. The arrows leave a cell at its edges and the table above or below it;
 *   Escape leaves it below. A line is added when there is none to go to.
 * - A cell is one line with no unescaped `|`: a typed or pasted `|` becomes `\|`, a line break a
 *   space.
 * - The cell editor reads its text as inline Markdown (`language.ts`) with live preview, so a
 *   marker shows only while the cursor is at it, as in the rest of the note.
 * - A cursor put in a table outside every cell (on a pipe, the alignment row, a border) moves into
 *   the nearest cell; one arriving from above goes to the first cell, from below to the last row.
 * - A click on a drawn cell starts editing it at the click; a drawn cell missing from its row's
 *   source is added first. The strips along the right and bottom edges add a column or a row.
 *
 * Talks to: `@codemirror/view`, `@codemirror/state`, `@codemirror/commands` (cursor keys),
 * `editor/tables.ts`, `widgets/table.ts`, `blocks.ts` (the clicked cell), `inline.ts` (live preview
 * in the cell), `language.ts`, `selection.ts`.
 */

import { defaultKeymap } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import {
  Annotation,
  ChangeSet,
  EditorSelection,
  EditorState,
  Prec,
  Transaction,
  type ChangeSpec,
  type Extension,
  type TransactionSpec,
} from '@codemirror/state';
import {
  EditorView,
  ViewPlugin,
  drawSelection,
  keymap,
  type KeyBinding,
  type PluginValue,
  type ViewUpdate,
} from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import { cellMarkdownSupport } from '../language.ts';
import { textSelection } from '../selection.ts';
import {
  rowCompletion,
  sourceCells,
  splitRow,
  tableAt,
  tableEdit,
  type Stretch,
  type TableSpan,
} from '../tables.ts';
import { renderedCellAt } from './blocks.ts';
import { cellPreview } from './inline.ts';
import { mathReady } from './widgets/math.ts';
import { ADD_ATTRIBUTE, EDITING_ATTRIBUTE, fillCell, tableModel } from './widgets/table.ts';

/** Marks a note transaction that a cell editor made. */
const fromCell = Annotation.define<boolean>();

/** Marks a cell editor transaction copied from the note. */
const fromNote = Annotation.define<boolean>();

/** A cell of a table in the note: its table (the start of its first line), row and column. */
interface Place {
  readonly table: number;
  /** The header is 0; the alignment row is not counted. */
  readonly row: number;
  readonly col: number;
}

/** A cell with the range of the note its editor holds. */
interface Active extends Place {
  readonly from: number;
  readonly to: number;
}

/** The cell editors' keys that move or delete inside the text; the rest are left to the note. */
const CELL_KEYS = new Set([
  'ArrowLeft',
  'Mod-ArrowLeft',
  'ArrowRight',
  'Mod-ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Alt-ArrowLeft',
  'Alt-ArrowRight',
  'Home',
  'Mod-Home',
  'End',
  'Mod-End',
  'PageUp',
  'PageDown',
  'Mod-a',
  'Backspace',
  'Delete',
  'Mod-Backspace',
  'Mod-Delete',
]);

/** Whether a table's header holds no text, so it is not drawn and cannot be edited. */
function noHeader(state: EditorState, cells: readonly Stretch[][]): boolean {
  return (cells[0] ?? []).every((c) => state.sliceDoc(c.from, c.to).trim() === '');
}

/** The first row that is drawn: 1 when the header is not. */
function firstRow(state: EditorState, cells: readonly Stretch[][]): number {
  return noHeader(state, cells) ? 1 : 0;
}

/** The number of columns: the header's. */
function columnsOf(span: TableSpan): number {
  return splitRow((span.lines[0] ?? '').replace(/^(?:[ \t]*>[ \t]?)*[ \t]*/, '')).length;
}

/**
 * The cell that holds the note's main selection, or null.
 *
 * @param state - The note's state.
 * @returns The cell and its editable range.
 */
export function activeCell(state: EditorState): Active | null {
  const sel = state.selection.main;
  const span = tableAt(state, sel.head);
  if (span === null || sel.from < span.from || sel.to > span.to) return null;
  const cells = sourceCells(state, span);
  for (let row = firstRow(state, cells); row < cells.length; row += 1) {
    const line = cells[row] ?? [];
    for (let col = 0; col < line.length; col += 1) {
      const c = line[col];
      if (c !== undefined && sel.from >= c.from && sel.to <= c.to) {
        return { table: span.from, row, col, from: c.from, to: c.to };
      }
    }
  }
  return null;
}

/**
 * The position in the nearest cell for a cursor that landed in a table outside every cell.
 *
 * @param state - The note's state.
 * @param span - The table.
 * @param pos - Where the cursor landed.
 * @param previous - Where it was before.
 * @returns The position, or null when the table draws no cell.
 */
function nearestCell(
  state: EditorState,
  span: TableSpan,
  pos: number,
  previous: number,
): number | null {
  const cells = sourceCells(state, span);
  const first = firstRow(state, cells);
  if (cells.length <= first) return null;
  if (previous < span.from) return cells[first]?.[0]?.from ?? null;
  if (previous > span.to) return cells[cells.length - 1]?.[0]?.from ?? null;
  const index = state.doc.lineAt(pos).number - span.firstLine;
  const row = Math.max(first, index === 0 ? 0 : index - 1);
  const line = cells[row] ?? [];
  let best = line[0];
  for (const c of line) if (c.from <= pos) best = c;
  if (best === undefined) return cells[first]?.[0]?.from ?? null;
  return Math.min(Math.max(pos, best.from), best.to);
}

/**
 * The table that a cursor key stepped over in one move, from the line just above it to a line
 * below it or the other way: the editor moves past a drawn block whole, so Up and Down would never
 * reach its cells.
 */
function crossedTable(tr: Transaction): TableSpan | null {
  if (!tr.isUserEvent('select') || tr.isUserEvent('select.pointer')) return null;
  const doc = tr.state.doc;
  const before = doc.lineAt(tr.startState.selection.main.head).number;
  const after = doc.lineAt(tr.selection?.main.head ?? 0).number;
  if (Math.abs(after - before) < 2) return null;
  const next = after > before ? before + 1 : before - 1;
  if (next < 1 || next > doc.lines) return null;
  const span = tableAt(tr.state, doc.line(next).from);
  if (span === null) return null;
  const last = span.firstLine + span.lines.length - 1;
  const fromAbove = after > before && span.firstLine === next && after > last;
  const fromBelow = after < before && last === next && after < span.firstLine;
  return fromAbove || fromBelow ? span : null;
}

/** Moves a cursor that a transaction put in a table but outside every cell into a cell. */
const snapIntoCells = EditorState.transactionFilter.of((tr) => {
  if (tr.selection === undefined || tr.annotation(fromCell) === true) return tr;
  const sel = tr.selection;
  if (sel.ranges.length !== 1 || !sel.main.empty) return tr;
  const head = sel.main.head;
  const state = tr.state;
  const crossed = tr.docChanged ? null : crossedTable(tr);
  if (crossed !== null) {
    const target = nearestCell(state, crossed, crossed.from, tr.startState.selection.main.head);
    if (target !== null)
      return [tr, { selection: EditorSelection.cursor(target), sequential: true }];
  }
  const span = tableAt(state, head);
  if (span === null || head < span.from || head > span.to) return tr;
  if (activeCell(state) !== null) return tr;
  const target = nearestCell(state, span, head, tr.startState.selection.main.head);
  if (target === null || target === head) return tr;
  return [tr, { selection: EditorSelection.cursor(target), sequential: true }];
});

/** The `Table` node of the table whose first line starts at `lineStart`. */
function tableNode(state: EditorState, lineStart: number): SyntaxNode | null {
  const line = state.doc.lineAt(lineStart);
  let found: SyntaxNode | null = null;
  syntaxTree(state).iterate({
    from: line.from,
    to: line.to,
    enter: (ref) => {
      if (found !== null) return false;
      if (ref.name === 'Table') {
        found = ref.node;
        return false;
      }
      return undefined;
    },
  });
  return found;
}

/** Keeps a typed or pasted text to one line with escaped pipes: a cell's rules. */
const oneLine = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.annotation(fromNote) === true) return tr;
  let dirty = false;
  tr.changes.iterChanges((_fromA, _toA, _fromB, _toB, inserted) => {
    if (/[\r\n|]/.test(inserted.toString())) dirty = true;
  });
  if (!dirty) return tr;
  const doc = tr.startState.doc;
  const specs: ChangeSpec[] = [];
  tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
    const text = inserted.toString().replace(/\r\n?|\n/g, ' ');
    let out = '';
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i] ?? '';
      const before = i === 0 ? doc.sliceString(Math.max(0, fromA - 1), fromA) : text[i - 1];
      out += ch === '|' && before !== '\\' ? '\\|' : ch;
    }
    specs.push({ from: fromA, to: toA, insert: out });
  });
  const changes = ChangeSet.of(specs, doc.length);
  const userEvent = tr.annotation(Transaction.userEvent);
  return {
    changes,
    selection: tr.startState.selection.map(changes, 1),
    ...(userEvent === undefined ? {} : { userEvent }),
  };
});

/** The cell editor's layout: the cell's own font and size, no padding, no background. */
const cellTheme = EditorView.theme({
  '&.cm-editor': { backgroundColor: 'transparent', height: 'auto', fontSize: 'inherit' },
  '&.cm-editor.cm-focused': { outline: 'none' },
  '&.cm-editor .cm-scroller': {
    fontFamily: 'inherit',
    lineHeight: 'inherit',
    overflow: 'visible',
  },
  '&.cm-editor .cm-content': {
    padding: '0',
    margin: '0',
    maxWidth: 'none',
    width: 'auto',
    minHeight: '0',
    caretColor: 'var(--text)',
  },
  '&.cm-editor .cm-line': { padding: '0' },
});

/** One cell editor and where it stands. */
interface CellEditor {
  readonly view: EditorView;
  place: Active;
  /** The `th` or `td` that holds it, once it is in the page. */
  host: HTMLElement | null;
}

/** The plugin of each note editor, so the click handler and the menu can reach it. */
const plugins = new WeakMap<EditorView, TableEditing>();

/** The manager of the cell editor of one note's editor. */
class TableEditing implements PluginValue {
  private editor: CellEditor | null = null;
  /** Where a click on a cell was, to put the cursor there once its editor is in the page. */
  private click: { x: number; y: number } | null = null;
  /** Whether the cell editor should take the focus once it is in the page. */
  private focusWanted = false;
  private destroyed = false;

  constructor(readonly view: EditorView) {
    plugins.set(view, this);
    const active = activeCell(view.state);
    if (active !== null) this.open(active, false);
  }

  /** The cell editor, while there is one in the page. */
  get cellView(): EditorView | null {
    const editor = this.editor;
    return editor !== null && editor.view.dom.isConnected ? editor.view : null;
  }

  update(update: ViewUpdate): void {
    const next = activeCell(update.state);
    const current = this.editor;
    if (current !== null && next !== null && samePlace(current.place, next, update)) {
      current.place = next;
      const own =
        update.transactions.length > 0 &&
        update.transactions.every((tr) => tr.annotation(fromCell) === true);
      if (!own && (update.docChanged || update.selectionSet)) this.copyIn(current);
    } else {
      const hadFocus = current !== null && current.view.hasFocus;
      if (current !== null) this.close(current, update);
      if (next !== null) {
        this.open(next, hadFocus || update.view.hasFocus || this.click !== null);
      } else if (hadFocus) {
        queueMicrotask(() => {
          if (!this.destroyed) this.view.focus();
        });
      }
    }
    if (this.editor !== null) {
      if (update.focusChanged && update.view.hasFocus) this.focusWanted = true;
      // Right after the note's view has drawn this update, before the next key arrives; the
      // measure catches a table drawn later (scrolled into view).
      queueMicrotask(() => {
        if (!this.destroyed) this.attach();
      });
      this.view.requestMeasure({ key: this, read: () => null, write: () => this.attach() });
    }
  }

  destroy(): void {
    this.destroyed = true;
    plugins.delete(this.view);
    const editor = this.editor;
    if (editor === null) return;
    const hadFocus = editor.view.hasFocus;
    this.release(editor);
    editor.view.destroy();
    this.editor = null;
    // Source mode (Ctrl+E) from inside a cell: the note keeps the focus.
    if (hadFocus) queueMicrotask(() => this.view.focus());
  }

  /** Remembers a click on a cell, so its editor puts the cursor there. */
  clickAt(x: number, y: number): void {
    this.click = { x, y };
    this.focusWanted = true;
  }

  /** Asks for the next cell editor to take the focus. */
  wantFocus(): void {
    this.focusWanted = true;
  }

  /** Makes a cell editor for a cell; it goes into the page in the next measure. */
  private open(place: Active, focus: boolean): void {
    const state = this.view.state;
    const text = state.sliceDoc(place.from, place.to);
    const inner = new EditorView({
      state: EditorState.create({
        doc: text,
        selection: clampedSelection(state, place),
        extensions: this.extensions(),
      }),
      dispatchTransactions: (trs, view) => this.fromInner(trs, view),
    });
    inner.dom.classList.add('cm-lp-cell-editor');
    this.editor = { view: inner, place, host: null };
    this.focusWanted = this.focusWanted || focus;
  }

  /** Ends a cell editor and draws its cell again from the note. */
  private close(editor: CellEditor, update: ViewUpdate): void {
    const host = editor.host;
    this.release(editor);
    editor.view.destroy();
    this.editor = null;
    if (host === null || !host.isConnected) return;
    const node = tableNode(update.state, update.changes.mapPos(editor.place.table));
    if (node === null) return;
    const model = tableModel(update.state, node);
    const cell = [model.header, ...model.rows][editor.place.row]?.[editor.place.col];
    if (cell !== undefined) fillCell(host, cell, model.align[editor.place.col], mathReady());
  }

  /** Takes a cell's marks off its element. */
  private release(editor: CellEditor): void {
    editor.host?.removeAttribute(EDITING_ATTRIBUTE);
    editor.host?.classList.remove('cm-lp-cell-editing');
  }

  /** The cell editor's extensions. */
  private extensions(): Extension {
    const binding = (key: string, run: (view: EditorView) => boolean): KeyBinding => ({
      key,
      run,
      preventDefault: true,
    });
    return [
      cellMarkdownSupport(),
      cellPreview(),
      drawSelection(),
      textSelection(),
      EditorView.lineWrapping,
      Prec.highest(
        keymap.of([
          binding('Tab', () => this.later(() => this.step(1))),
          binding('Shift-Tab', () => this.later(() => this.step(-1))),
          binding('Enter', () => this.later(() => this.down())),
          binding('Shift-Enter', () => this.later(() => this.down())),
          binding('Mod-Enter', () => this.later(() => this.down())),
          binding('Escape', () => this.later(() => this.leave(1))),
          { key: 'ArrowUp', run: (v) => this.vertical(v, -1) },
          { key: 'ArrowDown', run: (v) => this.vertical(v, 1) },
          { key: 'ArrowLeft', run: (v) => this.horizontal(v, -1) },
          { key: 'ArrowRight', run: (v) => this.horizontal(v, 1) },
        ]),
      ),
      keymap.of(defaultKeymap.filter((b) => b.key !== undefined && CELL_KEYS.has(b.key))),
      oneLine,
      EditorView.contentAttributes.of({
        spellcheck: 'true',
        autocorrect: 'off',
        autocapitalize: 'off',
      }),
      cellTheme,
    ];
  }

  /** Runs a move after the key's own handling: the move ends this cell editor. */
  private later(run: () => void): boolean {
    queueMicrotask(() => {
      if (!this.destroyed) run();
    });
    return true;
  }

  /** Passes the cell editor's changes and selection on to the note. */
  private fromInner(trs: readonly Transaction[], inner: EditorView): void {
    inner.update(trs);
    const editor = this.editor;
    if (editor === null || editor.view !== inner) return;
    for (const tr of trs) {
      if (tr.annotation(fromNote) === true) continue;
      if (!tr.docChanged && tr.selection === undefined) continue;
      const base = editor.place.from;
      const changes: ChangeSpec[] = [];
      tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
        changes.push({ from: base + fromA, to: base + toA, insert: inserted.toString() });
      });
      const ranges = tr.state.selection.ranges.map((r) =>
        EditorSelection.range(base + r.anchor, base + r.head),
      );
      const userEvent = tr.annotation(Transaction.userEvent);
      this.view.dispatch({
        changes,
        selection: EditorSelection.create(ranges, tr.state.selection.mainIndex),
        annotations: [
          fromCell.of(true),
          ...(userEvent === undefined ? [] : [Transaction.userEvent.of(userEvent)]),
        ],
      });
    }
  }

  /** Copies the note's text and selection of the cell into its editor. */
  private copyIn(editor: CellEditor): void {
    const state = this.view.state;
    const inner = editor.view;
    if (inner.composing) return;
    const text = state.sliceDoc(editor.place.from, editor.place.to);
    const selection = clampedSelection(state, editor.place);
    const same = inner.state.doc.toString() === text;
    if (same && inner.state.selection.eq(selection)) return;
    inner.dispatch({
      ...(same ? {} : { changes: { from: 0, to: inner.state.doc.length, insert: text } }),
      selection,
      annotations: fromNote.of(true),
    });
  }

  /** Puts the cell editor in its cell's element, if the table is drawn, and gives it the focus. */
  private attach(): void {
    const editor = this.editor;
    if (editor === null) return;
    const host = this.hostOf(editor.place);
    if (host === null) return;
    if (editor.view.dom.parentElement !== host) {
      if (editor.host !== null && editor.host !== host) this.release(editor);
      host.replaceChildren(editor.view.dom);
      host.setAttribute(EDITING_ATTRIBUTE, '');
      host.classList.add('cm-lp-cell-editing');
      editor.host = host;
      editor.view.requestMeasure();
    }
    if (this.focusWanted || this.click !== null) this.focusCell();
  }

  /** Focuses the cell editor, with the cursor at the click if there was one. */
  private focusCell(): void {
    const editor = this.editor;
    if (this.destroyed || editor === null || !editor.view.dom.isConnected) return;
    const click = this.click;
    this.click = null;
    this.focusWanted = false;
    editor.view.focus();
    if (click !== null) {
      const pos = editor.view.posAtCoords(click);
      if (pos !== null) editor.view.dispatch({ selection: { anchor: pos } });
    }
  }

  /** The drawn element of a cell, or null when its table is not in the page. */
  private hostOf(place: Place): HTMLElement | null {
    const state = this.view.state;
    for (const wrap of this.view.contentDOM.querySelectorAll('.cm-lp-table-wrap')) {
      let pos: number;
      try {
        pos = this.view.posAtDOM(wrap);
      } catch {
        continue;
      }
      if (state.doc.lineAt(pos).from !== place.table) continue;
      const table = wrap.querySelector('table.cm-lp-table');
      if (!(table instanceof HTMLTableElement)) return null;
      const hasHead = table.tHead !== null;
      const index = hasHead ? place.row : place.row - 1;
      return table.rows[index]?.cells[place.col] ?? null;
    }
    return null;
  }

  /** The table the cell editor is in, its cells and the first drawn row. */
  private table(): { span: TableSpan; cells: Stretch[][]; first: number } | null {
    const editor = this.editor;
    if (editor === null) return null;
    const state = this.view.state;
    const span = tableAt(state, editor.place.from);
    if (span === null) return null;
    const cells = sourceCells(state, span);
    return { span, cells, first: firstRow(state, cells) };
  }

  /** Tab and Shift+Tab: the next or previous cell, by rows; after the last, a new row. */
  private step(dir: 1 | -1): void {
    const editor = this.editor;
    const found = this.table();
    if (editor === null || found === null) return;
    const columns = columnsOf(found.span);
    const { row, col } = editor.place;
    let nextRow = row;
    let nextCol = col + dir;
    if (nextCol >= columns) {
      nextRow += 1;
      nextCol = 0;
    } else if (nextCol < 0) {
      nextRow -= 1;
      nextCol = columns - 1;
    }
    if (nextRow < found.first) return;
    if (nextRow >= found.cells.length) {
      this.addRow(found.span, found.cells.length - 1, 0);
      return;
    }
    this.goTo(found.span, nextRow, nextCol, 'end');
  }

  /** Enter: the cell below; below the last row, a new row. */
  private down(): void {
    const editor = this.editor;
    const found = this.table();
    if (editor === null || found === null) return;
    const { row, col } = editor.place;
    if (row + 1 >= found.cells.length) {
      this.addRow(found.span, row, col);
      return;
    }
    this.goTo(found.span, row + 1, col, 'end');
  }

  /** Up and Down at the cell's first or last line: the cell above or below, or out of the table. */
  private vertical(inner: EditorView, dir: 1 | -1): boolean {
    const sel = inner.state.selection.main;
    if (!sel.empty) return false;
    const here = inner.coordsAtPos(sel.head);
    const edge = inner.coordsAtPos(dir < 0 ? 0 : inner.state.doc.length);
    if (here !== null && edge !== null) {
      const onEdge =
        dir < 0 ? Math.abs(here.top - edge.top) < 2 : Math.abs(here.bottom - edge.bottom) < 2;
      if (!onEdge) return false;
    }
    return this.later(() => {
      const editor = this.editor;
      const found = this.table();
      if (editor === null || found === null) return;
      const row = editor.place.row + dir;
      if (row < found.first || row >= found.cells.length) this.leave(dir);
      else this.goTo(found.span, row, editor.place.col, dir < 0 ? 'end' : 'start');
    });
  }

  /** Left and Right at the cell's start or end: the previous or next cell, or out of the table. */
  private horizontal(inner: EditorView, dir: 1 | -1): boolean {
    const sel = inner.state.selection.main;
    if (!sel.empty) return false;
    if (dir < 0 ? sel.head > 0 : sel.head < inner.state.doc.length) return false;
    return this.later(() => {
      const editor = this.editor;
      const found = this.table();
      if (editor === null || found === null) return;
      const columns = columnsOf(found.span);
      let row = editor.place.row;
      let col = editor.place.col + dir;
      if (col < 0) {
        row -= 1;
        col = columns - 1;
      } else if (col >= columns) {
        row += 1;
        col = 0;
      }
      if (row < found.first || row >= found.cells.length) this.leave(dir);
      else this.goTo(found.span, row, col, dir < 0 ? 'end' : 'start');
    });
  }

  /** Puts the note's cursor in a cell, completing its row first if the cell is missing. */
  private goTo(span: TableSpan, row: number, col: number, where: 'start' | 'end'): void {
    this.focusWanted = true;
    startEditing(this.view, span.from, row, col, where);
  }

  /** A new row under `row`, then the cursor in its cell of column `col`. */
  private addRow(span: TableSpan, row: number, col: number): void {
    const spec = tableEdit(this.view.state, span, 'add-row-after', { row, col: 0 });
    if (spec === null) return;
    this.focusWanted = true;
    this.view.dispatch(spec);
    const next = tableAt(this.view.state, span.from);
    if (next !== null && col > 0) startEditing(this.view, next.from, row + 1, col, 'start');
  }

  /** Leaves the table above or below it, onto a new line if there is none. */
  private leave(dir: 1 | -1): void {
    const found = this.table();
    if (found === null) return;
    const { span } = found;
    const doc = this.view.state.doc;
    let spec: TransactionSpec;
    if (dir < 0) {
      spec =
        span.from > 0
          ? { selection: EditorSelection.cursor(span.from - 1) }
          : { changes: { from: 0, insert: '\n' }, selection: EditorSelection.cursor(0) };
    } else {
      spec =
        span.to < doc.length
          ? { selection: EditorSelection.cursor(span.to + 1) }
          : {
              changes: { from: span.to, insert: '\n' },
              selection: EditorSelection.cursor(span.to + 1),
            };
    }
    this.view.dispatch({ ...spec, scrollIntoView: true });
  }
}

/** Whether a cell is the same after an update: same row and column of the same table. */
function samePlace(a: Place, b: Place, update: ViewUpdate): boolean {
  return a.row === b.row && a.col === b.col && update.changes.mapPos(a.table) === b.table;
}

/** The note's selection, made relative to a cell's editable range and kept inside it. */
function clampedSelection(state: EditorState, place: Active): EditorSelection {
  const length = place.to - place.from;
  const clamp = (pos: number): number => Math.min(length, Math.max(0, pos - place.from));
  const sel = state.selection.main;
  return EditorSelection.single(clamp(sel.anchor), clamp(sel.head));
}

/**
 * Puts the note's cursor in a drawn cell, adding the cell to its row's source first when the row
 * is short (M10e gate).
 *
 * @param view - The note's editor.
 * @param tablePos - Any position in the table.
 * @param row - The row; the header is 0.
 * @param col - The column.
 * @param where - At the start or the end of the cell's text.
 * @returns Nothing.
 */
function startEditing(
  view: EditorView,
  tablePos: number,
  row: number,
  col: number,
  where: 'start' | 'end',
): void {
  const span = tableAt(view.state, tablePos);
  if (span === null) return;
  const lineText = span.lines[row === 0 ? 0 : row + 1];
  let changes: ChangeSpec | undefined;
  let state = view.state;
  if (lineText !== undefined && sourceCells(state, span)[row]?.[col] === undefined) {
    const line = state.doc.line(span.firstLine + (row === 0 ? 0 : row + 1));
    changes = { from: line.to, insert: rowCompletion(lineText, columnsOf(span)) };
    state = state.update({ changes }).state;
  }
  const next = tableAt(state, span.from);
  const cell = next === null ? undefined : sourceCells(state, next)[row]?.[col];
  if (cell === undefined) return;
  view.dispatch({
    ...(changes === undefined ? {} : { changes }),
    selection: EditorSelection.cursor(where === 'end' ? cell.to : cell.from),
    scrollIntoView: true,
  });
}

/** A click on a drawn cell starts editing it; a click on a strip adds a row or a column. */
const tableClicks = EditorView.domEventHandlers({
  mousedown(event, view) {
    if (event.button !== 0 || !(event.target instanceof Element)) return false;
    const plugin = plugins.get(view);
    const strip = event.target.closest(`[${ADD_ATTRIBUTE}]`);
    if (strip !== null) {
      event.preventDefault();
      addFromStrip(view, strip, strip.getAttribute(ADD_ATTRIBUTE) === 'row' ? 'row' : 'column');
      return true;
    }
    const cell = renderedCellAt(view, event.target);
    if (cell === null) return false;
    event.preventDefault();
    plugin?.clickAt(event.clientX, event.clientY);
    const span = tableAt(view.state, cell.tablePos);
    if (span !== null) startEditing(view, span.from, cell.row, cell.col, 'start');
    return true;
  },
});

/** The strips: a row under the last one, or a column after the last one, then edit its cell. */
function addFromStrip(view: EditorView, strip: Element, kind: 'row' | 'column'): void {
  const wrap = strip.closest('.cm-lp-table-wrap');
  if (wrap === null) return;
  const span = tableAt(view.state, view.posAtDOM(wrap));
  if (span === null) return;
  const cells = sourceCells(view.state, span);
  const first = firstRow(view.state, cells);
  const last = cells.length - 1;
  const columns = columnsOf(span);
  const spec =
    kind === 'row'
      ? tableEdit(view.state, span, 'add-row-after', { row: last, col: 0 })
      : tableEdit(view.state, span, 'add-column-after', { row: first, col: columns - 1 });
  if (spec === null) return;
  plugins.get(view)?.wantFocus();
  view.dispatch(spec);
}

/**
 * The cell editor of a note's editor, while one is in the page (for the right-click menu, which
 * opens at its cursor).
 *
 * @param view - The note's editor.
 * @returns The cell editor, or null.
 */
export function cellEditorOf(view: EditorView): EditorView | null {
  return plugins.get(view)?.cellView ?? null;
}

/**
 * Editing tables where they are drawn: the cell editor, the click handler and the cursor rule.
 * Part of live preview only; in source mode a table is its text.
 *
 * @returns The extension.
 */
export function tableEditing(): Extension {
  return TABLE_EDITING;
}

/**
 * One value for every call: a reconfiguration with the same extension keeps the plugin, and the
 * cell editor with it (the note's mode is set again whenever its tab changes).
 */
const TABLE_EDITING: Extension = [ViewPlugin.fromClass(TableEditing), tableClicks, snapIntoCells];
