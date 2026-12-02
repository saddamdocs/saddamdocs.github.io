/**
 * Typing behaviour in the editor (PLAN 4.2, "Typing behaviour"), in both modes:
 *
 * - Ctrl+B, Ctrl+I: bold and italic, toggled around the selection or the cursor.
 * - Ctrl+K: a link around the selection (or a URL that is selected).
 * - Tab and Shift+Tab: indent and outdent list items, with one tab character per level, as
 *   Obsidian does; elsewhere Tab inserts a tab and Shift+Tab outdents the line.
 * - Brackets, quotes and backticks auto-pair, and wrap a selection (`@codemirror/autocomplete`).
 * - Typing `*`, `_`, `~` or `=` over a selection wraps it in that marker; typing it twice makes
 *   bold or a highlight.
 *
 * Enter continuing lists, tasks and quotes, and pasting a URL over a selection as a link, come with
 * the language (`editor/language.ts`). Clicking a task's checkbox is in `livePreview/widgets/`.
 *
 * Nothing here runs during an input-method composition, so dead keys and compose sequences type
 * as usual (PLAN 4.2, "Accented input").
 *
 * Talks to: `@codemirror/state`, `@codemirror/view`, `@codemirror/commands`,
 * `@codemirror/autocomplete`, `@codemirror/language` (the syntax tree), `editor/language.ts`.
 */

import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { indentLess, insertTab } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import {
  EditorSelection,
  Prec,
  type ChangeSpec,
  type EditorState,
  type Extension,
  type StateCommand,
} from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tamanduaMarkdown } from './language.ts';

/** The characters that pair (PLAN 4.2): brackets, quotes and the backtick. */
const PAIRS = ['(', '[', '{', "'", '"', '`'];

/** Markers that wrap a selection when typed over it. */
const WRAP_MARKERS = new Set(['*', '_', '~', '=']);

/** Counts the copies of `ch` directly before `pos`. */
function runBefore(state: EditorState, pos: number, ch: string): number {
  let n = 0;
  while (pos - n > 0 && state.sliceDoc(pos - n - 1, pos - n) === ch) n += 1;
  return n;
}

/** Counts the copies of `ch` directly after `pos`. */
function runAfter(state: EditorState, pos: number, ch: string): number {
  let n = 0;
  while (pos + n < state.doc.length && state.sliceDoc(pos + n, pos + n + 1) === ch) n += 1;
  return n;
}

/**
 * A command that toggles an emphasis marker around every selection range: removes it when the
 * range already sits between such markers, else wraps the range (an empty range gets the markers
 * with the cursor between them).
 *
 * @param size - 2 for bold (`**`), 1 for italic (`*`).
 * @returns The command.
 */
export function toggleEmphasis(size: 1 | 2): StateCommand {
  return ({ state, dispatch }) => {
    const marker = '*'.repeat(size);
    const tr = state.changeByRange((range) => {
      const before = runBefore(state, range.from, '*');
      const after = runAfter(state, range.to, '*');
      // Bold is present with two or three stars on each side; italic with one or three.
      const present = size === 2 ? before >= 2 && after >= 2 : before % 2 === 1 && after % 2 === 1;
      if (present) {
        return {
          changes: [
            { from: range.from - size, to: range.from },
            { from: range.to, to: range.to + size },
          ],
          range: EditorSelection.range(range.anchor - size, range.head - size),
        };
      }
      return {
        changes: [
          { from: range.from, insert: marker },
          { from: range.to, insert: marker },
        ],
        range: EditorSelection.range(range.anchor + size, range.head + size),
      };
    });
    dispatch(state.update(tr, { scrollIntoView: true, userEvent: 'input.format' }));
    return true;
  };
}

/** Whether a text is a URL that a link could point to. */
function looksLikeUrl(text: string): boolean {
  return /^(https?:\/\/|mailto:)\S+$/.test(text);
}

/**
 * Ctrl+K (PLAN 4.2): makes a link of each selection range. Selected text becomes `[text]()` with
 * the cursor in the parentheses; a selected URL becomes `[](url)` with the cursor in the
 * brackets; with nothing selected, `[]()` with the cursor in the brackets.
 *
 * @param target - The editor state and dispatch.
 * @param target.state - The state to change.
 * @param target.dispatch - Applies the change.
 * @returns True; it always handles the key.
 */
export const insertLink: StateCommand = ({ state, dispatch }) => {
  const tr = state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to);
    if (range.empty || looksLikeUrl(text)) {
      const insert = `[](${text})`;
      return {
        changes: { from: range.from, to: range.to, insert },
        range: EditorSelection.cursor(range.from + 1),
      };
    }
    return {
      changes: { from: range.from, to: range.to, insert: `[${text}]()` },
      range: EditorSelection.cursor(range.from + text.length + 3),
    };
  });
  dispatch(state.update(tr, { scrollIntoView: true, userEvent: 'input.format' }));
  return true;
};

/** Whether a line belongs to a list item (its first non-space character is inside one). */
function inListItem(state: EditorState, lineFrom: number, lineTo: number): boolean {
  const text = state.sliceDoc(lineFrom, lineTo);
  const pos = lineFrom + (text.length - text.trimStart().length);
  for (let node = syntaxTree(state).resolveInner(pos, 1); ;) {
    if (node.name === 'ListItem') return true;
    const parent = node.parent;
    if (parent === null) return false;
    node = parent;
  }
}

/** The lines touched by the selection, each once, by start position. */
function selectedLines(state: EditorState): { from: number; to: number }[] {
  const lines = new Map<number, { from: number; to: number }>();
  for (const range of state.selection.ranges) {
    for (let pos = range.from; pos <= range.to;) {
      const line = state.doc.lineAt(pos);
      lines.set(line.from, { from: line.from, to: line.to });
      pos = line.to + 1;
    }
  }
  return [...lines.values()];
}

/** The leading white space to remove for one outdent: a tab, or up to a tab's width of spaces. */
function outdentLength(text: string, tabSize: number): number {
  if (text.startsWith('\t')) return 1;
  let n = 0;
  while (n < tabSize && text[n] === ' ') n += 1;
  return n;
}

/**
 * Tab and Shift+Tab (PLAN 4.2): indent or outdent the selected list items by one tab character.
 * Outside a list, Tab inserts a tab (or indents a selection) and Shift+Tab outdents.
 *
 * @param direction - 1 to indent, -1 to outdent.
 * @returns The command.
 */
export function indentList(direction: 1 | -1): StateCommand {
  return (target) => {
    const { state, dispatch } = target;
    const lines = selectedLines(state);
    if (!lines.every((line) => inListItem(state, line.from, line.to))) {
      return direction === 1 ? insertTab(target) : indentLess(target);
    }
    const changes: ChangeSpec[] = [];
    for (const line of lines) {
      if (direction === 1) {
        changes.push({ from: line.from, insert: '\t' });
      } else {
        const n = outdentLength(state.sliceDoc(line.from, line.to), state.tabSize);
        if (n > 0) changes.push({ from: line.from, to: line.from + n });
      }
    }
    if (changes.length === 0) return true;
    dispatch(state.update({ changes, scrollIntoView: true, userEvent: 'input.indent' }));
    return true;
  };
}

/** Typing a marker over a selection wraps every range in it, keeping the text selected. */
const wrapOnMarker = EditorView.inputHandler.of((view, _from, _to, text) => {
  if (!WRAP_MARKERS.has(text) || view.composing || view.state.readOnly) return false;
  const { state } = view;
  if (state.selection.ranges.some((r) => r.empty)) return false;
  view.dispatch(
    state.update(
      state.changeByRange((range) => ({
        changes: [
          { from: range.from, insert: text },
          { from: range.to, insert: text },
        ],
        range: EditorSelection.range(range.anchor + 1, range.head + 1),
      })),
      { scrollIntoView: true, userEvent: 'input.type' },
    ),
  );
  return true;
});

/**
 * The typing behaviour of PLAN 4.2 as one extension.
 *
 * @returns The extension list.
 */
export function typingBehaviour(): Extension[] {
  return [
    closeBrackets(),
    tamanduaMarkdown.data.of({ closeBrackets: { brackets: PAIRS } }),
    wrapOnMarker,
    Prec.high(
      keymap.of([
        ...closeBracketsKeymap,
        { key: 'Mod-b', run: toggleEmphasis(2), preventDefault: true },
        { key: 'Mod-i', run: toggleEmphasis(1), preventDefault: true },
        { key: 'Mod-k', run: insertLink, preventDefault: true },
        { key: 'Tab', run: indentList(1), shift: indentList(-1) },
      ]),
    ),
  ];
}
