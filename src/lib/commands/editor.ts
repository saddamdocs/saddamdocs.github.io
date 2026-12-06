/**
 * The commands of the right-click menu in notes (PLAN 4.18, 4.19), as entries of the one
 * list of commands (PLAN 4.18, `commands/registry.ts`): Format, Highlight, Paragraph, Insert and the
 * table items. Each acts on the note of its pane through a pure transform (`editor/format.ts`,
 * `editor/color.ts`, `editor/tables.ts`, `editor/typing.ts`, `editor/insertCallout.ts`) and is one
 * undo step.
 *
 * When the menu was opened on a rendered table, the cursor has not moved (`editor/contextMenu.ts`):
 * an item other than a table item first puts it at the right-clicked cell's text, and is enabled
 * by what it would do there.
 *
 * Talks to: `app/session.svelte.ts` (type only; through the context), the editor transforms above,
 * `settings/themes.ts` (the highlight colours), `strings.ts`.
 */

import {
  EditorSelection,
  Transaction,
  type EditorState,
  type StateCommand,
  type TransactionSpec,
} from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { highlightChanges } from '../editor/color.ts';
import {
  clearFormatting,
  insertFenced,
  insertFootnote,
  insertRule,
  insertTable,
  lineTypeAt,
  paragraphApplies,
  setLineType,
  toggleInline,
  type InlineFormat,
  type LineType,
} from '../editor/format.ts';
import { insertCallout } from '../editor/insertCallout.ts';
import type { CalloutFamily } from '../editor/livePreview/callouts.ts';
import { canApply, parseTable, tableAt, tableEdit, type TableOperation } from '../editor/tables.ts';
import { insertLink, toggleEmphasis } from '../editor/typing.ts';
import { HIGHLIGHT_COLORS, type HighlightColorId } from '../settings/themes.ts';
import { menuText as t } from '../strings.ts';
import type { Command, CommandContext } from './registry.ts';

/** What a transform gives: a spec, a transaction (from a `StateCommand`), or nothing to do. */
type Edit = TransactionSpec | Transaction | null;

/** The pane's editor, or undefined. */
function viewOf(c: CommandContext): EditorView | undefined {
  return c.session.paneEditorView(c.pane);
}

/** The state an item acts on: the cursor moved to the remembered cell first, if any. */
function stateFor(view: EditorView, c: CommandContext): EditorState {
  const at = c.menu?.at ?? null;
  if (at === null || at > view.state.doc.length) return view.state;
  return view.state.update({ selection: EditorSelection.cursor(at) }).state;
}

/** Runs a `StateCommand` on a state and returns its transaction instead of applying it. */
function fromCommand(command: StateCommand): (state: EditorState) => Edit {
  return (state) => {
    let result: Transaction | null = null;
    command({
      state,
      dispatch: (tr) => {
        result = tr;
      },
    });
    return result;
  };
}

/** Applies an edit made on `stateFor`'s state: the cursor move and the edit, one step each. */
function apply(view: EditorView, c: CommandContext, make: (state: EditorState) => Edit): void {
  const at = c.menu?.at ?? null;
  if (at !== null && at <= view.state.doc.length) {
    view.dispatch({ selection: EditorSelection.cursor(at) });
  }
  const edit = make(view.state);
  if (edit instanceof Transaction) view.dispatch(edit);
  else if (edit !== null) view.dispatch(edit);
  view.focus();
}

/**
 * A command that edits the note with a transform.
 *
 * @param id - Its id.
 * @param label - Its name in the menu.
 * @param make - The transform.
 * @param options - Its shortcut, when it is enabled, and when it is ticked.
 * @param options.shortcut - The shortcut, as PLAN 4.12 writes it.
 * @param options.enabled - Whether it applies to the state; always when omitted.
 * @param options.checked - Whether the menu ticks it.
 * @returns The command.
 */
function editCommand(
  id: EditorCommandId,
  label: string,
  make: (state: EditorState) => Edit,
  options: {
    shortcut?: string;
    enabled?: (state: EditorState) => boolean;
    checked?: (state: EditorState) => boolean;
  } = {},
): Command {
  const { enabled, checked } = options;
  return {
    id,
    label: () => label,
    tooltip: () => label,
    ...(options.shortcut === undefined ? {} : { shortcut: options.shortcut }),
    isEnabled: (c) => {
      const view = viewOf(c);
      return view !== undefined && (enabled?.(stateFor(view, c)) ?? true);
    },
    ...(checked === undefined
      ? {}
      : {
          isChecked: (c: CommandContext) => {
            const view = viewOf(c);
            return view !== undefined && checked(stateFor(view, c));
          },
        }),
    run: (c) => {
      const view = viewOf(c);
      if (view !== undefined) apply(view, c, make);
    },
  };
}

/** Whether any selection range holds text. */
const hasSelection = (state: EditorState): boolean => state.selection.ranges.some((r) => !r.empty);

/** The Format ▸ commands of 9.1 that this module adds (Text colour is the registry's own). */
const INLINE_COMMANDS: readonly [EditorCommandId, string, InlineFormat][] = [
  ['format-strikethrough', t.strikethrough, 'strikethrough'],
  ['format-code', t.inlineCode, 'code'],
  ['format-math', t.inlineMath, 'math'],
];

/** Paragraph ▸, in the menu's order (Felipe at the M10a gate: headings 1 to 3 only). */
export const PARAGRAPH_TYPES: readonly LineType[] = [
  'bullet',
  'numbered',
  'task',
  'heading1',
  'heading2',
  'heading3',
  'body',
  'quote',
];

/** The label of a paragraph type. */
function paragraphLabel(type: LineType): string {
  switch (type) {
    case 'bullet':
      return t.bulletList;
    case 'numbered':
      return t.numberedList;
    case 'task':
      return t.taskList;
    case 'body':
      return t.body;
    case 'quote':
      return t.quote;
    default:
      return t.heading(Number(type.slice(-1)));
  }
}

/** The table operations, with their labels, as `Table_menu_1.png` and `_2.png` show them. */
export const TABLE_OPERATIONS: Readonly<Record<TableOperation, string>> = {
  'add-row-before': t.addRowBefore,
  'add-row-after': t.addRowAfter,
  'move-row-up': t.moveRowUp,
  'move-row-down': t.moveRowDown,
  'duplicate-row': t.duplicateRow,
  'delete-row': t.deleteRow,
  'add-column-before': t.addColumnBefore,
  'add-column-after': t.addColumnAfter,
  'move-column-left': t.moveColumnLeft,
  'move-column-right': t.moveColumnRight,
  'align-left': t.alignLeft,
  'align-center': t.alignCentre,
  'align-right': t.alignRight,
  'duplicate-column': t.duplicateColumn,
  'delete-column': t.deleteColumn,
  'sort-ascending': t.sortAscending,
  'sort-descending': t.sortDescending,
  'remove-header': t.removeHeader,
  'restore-header': t.restoreHeader,
  'delete-table': t.deleteTable,
};

/** The table the menu was opened on, read from the note as it is now; null outside a table. */
function menuTable(c: CommandContext): {
  view: EditorView;
  table: NonNullable<ReturnType<typeof parseTable>>;
  span: NonNullable<ReturnType<typeof tableAt>>;
  cell: { row: number; col: number };
} | null {
  const view = viewOf(c);
  const target = c.menu?.table ?? null;
  if (view === undefined || target === null) return null;
  const span = tableAt(view.state, target.pos);
  const table = span === null ? null : parseTable(span.lines);
  if (span === null || table === null) return null;
  return { view, table, span, cell: target.cell };
}

/** A table command (PLAN 4.19). Sorting takes a History snapshot first (PLAN 4.3). */
function tableCommand(operation: TableOperation): Command {
  const label = TABLE_OPERATIONS[operation];
  const align = operation.startsWith('align-') ? operation.slice('align-'.length) : null;
  return {
    id: `table-${operation}`,
    label: () => label,
    tooltip: () => label,
    isEnabled: (c) => {
      const found = menuTable(c);
      return found !== null && canApply(found.table, operation, found.cell);
    },
    ...(align === null
      ? {}
      : {
          isChecked: (c: CommandContext) =>
            menuTable(c)?.table.align[c.menu?.table?.cell.col ?? -1] === align,
        }),
    run: (c) => {
      const found = menuTable(c);
      if (found === null) return;
      const pos = c.menu?.table?.pos ?? 0;
      const cell = found.cell;
      const make = (state: EditorState): TransactionSpec | null => {
        const span = tableAt(state, pos);
        return span === null ? null : tableEdit(state, span, operation, cell);
      };
      if (operation === 'sort-ascending' || operation === 'sort-descending') {
        void c.session.bulkEdit(c.pane, make);
        return;
      }
      const spec = make(found.view.state);
      if (spec !== null) found.view.dispatch(spec);
      found.view.focus();
    },
  };
}

/** The ids of the commands of this module. */
export type EditorCommandId =
  | 'format-bold'
  | 'format-italic'
  | 'format-strikethrough'
  | 'format-code'
  | 'format-math'
  | 'format-clear'
  | `highlight-${HighlightColorId}`
  | 'highlight-remove'
  | `paragraph-${LineType}`
  | 'insert-link'
  | 'insert-footnote'
  | 'insert-table'
  | `insert-callout-${CalloutFamily}`
  | 'insert-rule'
  | 'insert-code-block'
  | 'insert-math-block'
  | `table-${TableOperation}`;

/** Builds every command of this module. */
function build(): Record<EditorCommandId, Command> {
  const out: Partial<Record<EditorCommandId, Command>> = {};
  const add = (command: Command): void => {
    out[command.id as EditorCommandId] = command;
  };
  add(editCommand('format-bold', t.bold, fromCommand(toggleEmphasis(2)), { shortcut: 'Ctrl+B' }));
  add(
    editCommand('format-italic', t.italic, fromCommand(toggleEmphasis(1)), { shortcut: 'Ctrl+I' }),
  );
  for (const [id, label, format] of INLINE_COMMANDS) {
    add(editCommand(id, label, (state) => toggleInline(state, format)));
  }
  add(
    editCommand('format-clear', t.clearFormatting, clearFormatting, {
      enabled: (state) => hasSelection(state),
    }),
  );
  for (const color of HIGHLIGHT_COLORS) {
    add(
      editCommand(
        `highlight-${color.id}`,
        t.highlightColors[color.id],
        (state) => {
          const changes = highlightChanges(state, color.id === 'gold' ? 'gold' : color.stored);
          return changes === null
            ? null
            : { changes, scrollIntoView: true, userEvent: 'input.highlight' };
        },
        { enabled: hasSelection },
      ),
    );
  }
  add(
    editCommand(
      'highlight-remove',
      t.removeHighlight,
      (state) => {
        const changes = highlightChanges(state, null);
        return changes === null ? null : { changes, userEvent: 'delete.highlight' };
      },
      { enabled: (state) => hasSelection(state) && highlightChanges(state, null) !== null },
    ),
  );
  for (const type of PARAGRAPH_TYPES) {
    add(
      editCommand(`paragraph-${type}`, paragraphLabel(type), (state) => setLineType(state, type), {
        enabled: paragraphApplies,
        checked: (state) => lineTypeAt(state, state.selection.main.head) === type,
      }),
    );
  }
  add(editCommand('insert-link', t.link, fromCommand(insertLink), { shortcut: 'Ctrl+K' }));
  add(editCommand('insert-footnote', t.footnote, insertFootnote));
  add(editCommand('insert-table', t.table, insertTable));
  for (const family of ['note', 'warning', 'quote'] as const) {
    add(
      editCommand(`insert-callout-${family}`, t.calloutFamilies[family], (state) =>
        insertCallout(state, family),
      ),
    );
  }
  add(editCommand('insert-rule', t.rule, insertRule));
  add(editCommand('insert-code-block', t.codeBlock, (state) => insertFenced(state, '```')));
  add(editCommand('insert-math-block', t.mathBlock, (state) => insertFenced(state, '$$')));
  for (const operation of Object.keys(TABLE_OPERATIONS) as TableOperation[]) {
    add(tableCommand(operation));
  }
  return out as Record<EditorCommandId, Command>;
}

/** Every command of this module, by id. */
export const EDITOR_COMMANDS: Readonly<Record<EditorCommandId, Command>> = build();
