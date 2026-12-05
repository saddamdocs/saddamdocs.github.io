/**
 * Inserting a callout (PLAN-ADDENDUM-1 7.1, "Inserting"): the change the right-click menu's
 * Insert ▸ Callout makes (M10e). Pure: it reads the editor state and returns a transaction spec.
 *
 * - With nothing selected: `> [!NOTE] Title` and an empty `> ` line, at the start of the cursor's
 *   line (in place of it when it is empty), with "Title" selected so typing replaces it.
 * - With a selection: its whole lines go into the callout, each behind `> ` (an empty line behind
 *   `>`), under the header line, again with "Title" selected.
 * - A blank line goes first when the line above is a paragraph's, so the callout stands apart in
 *   the Markdown as well.
 *
 * The type is written in capitals, as Obsidian inserts it; only the three families Felipe kept
 * are offered (DECISIONS A1 item 5).
 *
 * Talks to: `@codemirror/state`, `@codemirror/language` (the syntax tree), `strings.ts`.
 */

import { syntaxTree } from '@codemirror/language';
import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import type { CalloutFamily } from './livePreview/callouts.ts';
import { calloutText } from '../strings.ts';

/** The title put in a new callout, selected for typing over. */
const CALLOUT_PLACEHOLDER = calloutText.placeholderTitle;

/** Whether the line before `lineNumber` ends inside a paragraph. */
function paragraphAbove(state: EditorState, lineNumber: number): boolean {
  if (lineNumber <= 1) return false;
  const above = state.doc.line(lineNumber - 1);
  if (above.text.trim() === '') return false;
  let node: SyntaxNode | null = syntaxTree(state).resolveInner(above.to, -1);
  for (; node !== null; node = node.parent) if (node.name === 'Paragraph') return true;
  return false;
}

/**
 * The change that inserts a callout of a family at the main selection.
 *
 * @param state - The editor state.
 * @param family - Note, Warning or Quote.
 * @returns The transaction spec: the change, "Title" selected, scrolled into view.
 */
export function insertCallout(state: EditorState, family: CalloutFamily): TransactionSpec {
  const doc = state.doc;
  const main = state.selection.main;
  const header = `> [!${family.toUpperCase()}] `;
  const first = doc.lineAt(main.from);
  // A selection that ends at the start of a line leaves that line out.
  const lastPos = !main.empty && main.to > first.to && doc.lineAt(main.to).from === main.to;
  const last = doc.lineAt(lastPos ? main.to - 1 : main.to);
  const blank = paragraphAbove(state, first.number) ? '\n' : '';

  let insert: string;
  let to: number;
  if (main.empty) {
    const empty = first.text.trim() === '';
    insert = `${blank}${header}${CALLOUT_PLACEHOLDER}\n>${empty ? ' ' : ' \n'}`;
    to = empty ? first.to : first.from;
  } else {
    const body: string[] = [];
    for (let n = first.number; n <= last.number; n += 1) {
      const text = doc.line(n).text;
      body.push(text.trim() === '' ? '>' : `> ${text}`);
    }
    insert = `${blank}${header}${CALLOUT_PLACEHOLDER}\n${body.join('\n')}`;
    to = last.to;
  }
  const titleFrom = first.from + blank.length + header.length;
  return {
    changes: { from: first.from, to, insert },
    selection: EditorSelection.single(titleFrom, titleFrom + CALLOUT_PLACEHOLDER.length),
    scrollIntoView: true,
    userEvent: 'input.callout',
  };
}
