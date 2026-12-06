/**
 * Opening Tamanduá's right-click menu in a note (PLAN-ADDENDUM-1 9.1): the CodeMirror side. The
 * menu itself is the app's (`ui/EditorMenu.svelte`); this extension decides where it opens and
 * what it acts on, and asks the app to open it.
 *
 * - A right-click opens it at the pointer instead of the browser's menu, in the text and in the
 *   margins beside it. Shift+right-click is left to the browser, which is the only place where its
 *   spelling suggestions appear.
 * - Shift+F10 and the keyboard's Menu key open it at the cursor.
 * - A right-click outside the selection first moves the cursor to the click; inside it, the
 *   selection stays.
 * - On a drawn table's cell that is not being edited the cursor does not move: the menu remembers
 *   the cell under the pointer, the table items act on it, and any other item first puts the
 *   cursor at that cell's text. In the cell being edited (`tableEditing.ts`) the menu acts on its
 *   selection, as in text. In a table's source (source mode), the cell under the cursor.
 *
 * Talks to: `@codemirror/view`, `@codemirror/state`, `livePreview/blocks.ts` (the rendered table's
 * cell), `editor/tables.ts` (the source's cell).
 */

import { EditorSelection, Prec, type Extension } from '@codemirror/state';
import { EditorView, ViewPlugin, keymap } from '@codemirror/view';
import { renderedCellAt } from './livePreview/blocks.ts';
import { cellEditorOf } from './livePreview/tableEditing.ts';
import { cellAtPos, tableAt, type CellRef } from './tables.ts';

/** What the menu acts on, besides the editor's selection. */
export interface MenuTarget {
  /** Where it opens, in viewport px. */
  readonly x: number;
  readonly y: number;
  /** Opened from the keyboard: Shift+F10 or the Menu key. */
  readonly keyboard: boolean;
  /**
   * A position to put the cursor at before an item other than a table item runs: the text of the
   * rendered table's cell that was right-clicked; null when the cursor is already in place.
   */
  readonly at: number | null;
  /** The table and cell the table items act on, or null outside a table. */
  readonly table: { readonly pos: number; readonly cell: CellRef } | null;
}

/**
 * How long after the keys open the menu a `contextmenu` event still belongs to them, in ms: on
 * some systems the Menu key also sends that event, which must not open the menu a second time.
 */
const KEY_EVENT_WINDOW_MS = 1000;

/** The table and cell under a position of the source, or null. */
function sourceTable(view: EditorView, pos: number): MenuTarget['table'] {
  const span = tableAt(view.state, pos);
  if (span === null) return null;
  return { pos: span.from, cell: cellAtPos(view.state, span, pos) };
}

/** The menu at the cursor, as the keys open it; in a table cell, at the cell editor's cursor. */
function atCursor(view: EditorView): MenuTarget {
  const head = view.state.selection.main.head;
  const cell = cellEditorOf(view);
  const coords =
    cell !== null && cell.hasFocus
      ? cell.coordsAtPos(cell.state.selection.main.head)
      : view.coordsAtPos(head);
  const box = view.contentDOM.getBoundingClientRect();
  return {
    x: coords?.left ?? box.left,
    y: coords?.bottom ?? box.top,
    keyboard: true,
    at: null,
    table: sourceTable(view, head),
  };
}

/**
 * The right-click menu's extension.
 *
 * @param open - Opens the app's menu for this editor.
 * @returns The extension: the `contextmenu` handler and the keys.
 */
export function editorContextMenu(open: (target: MenuTarget) => void): Extension {
  let keysOpenedAt = -Infinity;
  const byKeys = (view: EditorView): boolean => {
    keysOpenedAt = performance.now();
    open(atCursor(view));
    return true;
  };
  /** A right-click from the mouse: true when it opened the menu. */
  const byMouse = (event: MouseEvent, view: EditorView): boolean => {
    if (event.button !== 2 || event.shiftKey) return false;
    event.preventDefault();
    // In the cell being edited: its text, like the note's (M10e gate, `tableEditing.ts`).
    const editor =
      event.target instanceof Element && event.target.closest('.cm-lp-cell-editor') !== null
        ? cellEditorOf(view)
        : null;
    if (editor !== null) {
      const pos = editor.posAtCoords({ x: event.clientX, y: event.clientY }, false);
      const inside = editor.state.selection.ranges.some(
        (r) => !r.empty && pos >= r.from && pos <= r.to,
      );
      if (!inside) editor.dispatch({ selection: EditorSelection.cursor(pos) });
      open({
        x: event.clientX,
        y: event.clientY,
        keyboard: false,
        at: null,
        table: sourceTable(view, view.state.selection.main.head),
      });
      return true;
    }
    const cell = renderedCellAt(view, event.target);
    if (cell !== null) {
      open({
        x: event.clientX,
        y: event.clientY,
        keyboard: false,
        at: cell.from,
        table: { pos: cell.tablePos, cell: { row: cell.row, col: cell.col } },
      });
      return true;
    }
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY }, false);
    let head = view.state.selection.main.head;
    const inside = view.state.selection.ranges.some(
      (r) => !r.empty && pos >= r.from && pos <= r.to,
    );
    if (!inside) {
      view.dispatch({ selection: EditorSelection.cursor(pos) });
      head = pos;
    }
    view.focus();
    open({
      x: event.clientX,
      y: event.clientY,
      keyboard: false,
      at: null,
      table: sourceTable(view, head),
    });
    return true;
  };
  return [
    EditorView.domEventHandlers({
      contextmenu(event, view) {
        // A mouse's right button sends 2; the keys send 0 or -1.
        if (event.button === 2) return byMouse(event, view);
        event.preventDefault();
        if (performance.now() - keysOpenedAt > KEY_EVENT_WINDOW_MS) byKeys(view);
        return true;
      },
    }),
    // The margins beside the text column belong to the scroll element, not to the content.
    ViewPlugin.define((view) => {
      const listener = (event: MouseEvent): void => {
        if (!view.contentDOM.contains(event.target as Node)) byMouse(event, view);
      };
      view.scrollDOM.addEventListener('contextmenu', listener);
      return { destroy: () => view.scrollDOM.removeEventListener('contextmenu', listener) };
    }),
    Prec.high(
      keymap.of([
        { key: 'Shift-F10', run: byKeys, preventDefault: true },
        { key: 'ContextMenu', run: byKeys, preventDefault: true },
      ]),
    ),
  ];
}
