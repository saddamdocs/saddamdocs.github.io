/**
 * The reveal rule of live preview (PLAN 4.2, rules 1 and 2; PLAN 6.1, "Reveal logic"): the one
 * function that decides whether a piece of syntax is touched by the selection. Every decoration
 * asks it; no element implements its own rule.
 *
 * - Touching: any cursor or selection range overlaps the element's range, ends included.
 * - Scope: an inline element reveals only itself (its own range); a line marker (`#`, `>`, a
 *   horizontal rule) reveals when a cursor is anywhere on its lines; a block (a code block) when a
 *   cursor is anywhere inside it.
 *
 * Talks to: `@codemirror/state` only. Pure.
 */

import type { EditorSelection, Text } from '@codemirror/state';

/** How far an element's syntax reaches when deciding whether it is touched. */
export type Scope = 'inline' | 'line' | 'block';

/**
 * Whether the selection touches an element.
 *
 * @param doc - The document, to find line bounds for the `line` scope.
 * @param selection - The ranges that reveal syntax: the selection, or the one frozen during a
 *   mouse drag.
 * @param from - Start of the element.
 * @param to - End of the element.
 * @param scope - The element's scope (rule 2 of PLAN 4.2).
 * @returns True when any range overlaps the element's reach, ends included.
 */
export function isTouched(
  doc: Text,
  selection: EditorSelection,
  from: number,
  to: number,
  scope: Scope,
): boolean {
  let start = from;
  let end = to;
  if (scope === 'line') {
    start = doc.lineAt(from).from;
    end = doc.lineAt(to).to;
  }
  return selection.ranges.some((range) => range.from <= end && range.to >= start);
}
