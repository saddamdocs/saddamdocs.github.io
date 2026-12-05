/**
 * Checked tasks (PLAN-ADDENDUM-1 8.2, request C1): counting them, and the change that deletes them.
 * Pure: both read the editor state's syntax tree, never the text with a regular expression, so a
 * `- [x]` in a code block, front matter or math is never touched.
 *
 * A checked task is a list item (`-`, `*`, `+` or a number) whose task marker is `[x]` or `[X]`, at
 * any depth, in quotes and callouts too. Deleting one removes its whole extent: its lines, its
 * continuation lines and everything nested under it. A checked item with an unchecked task
 * anywhere under it is kept with everything under it, so no unfinished task is ever deleted; the
 * checked items under it are considered one by one by the same rule.
 *
 * Tidying: whole lines go, line breaks included; where a deletion would bring two blank lines
 * together, the second goes, and so does a blank line a deletion leaves at the start or the end of
 * the note; an ordered list numbered 1, 2, 3 (from any first number) is renumbered from its first
 * number, and any other numbering is left as typed.
 *
 * Talks to: `@codemirror/state`, `@codemirror/language` (the syntax tree).
 */

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { ChangeSet, ChangeSpec, EditorState, Text } from '@codemirror/state';
import type { SyntaxNode, Tree } from '@lezer/common';

/** How long the full parse may take before deleting, in ms; a note is parsed in far less. */
const PARSE_BUDGET_MS = 2000;

/** How long the parse may take before counting, in ms; past it, the parsed part is counted. */
const COUNT_PARSE_BUDGET_MS = 100;

/** Nodes that can hold a list; everything else is skipped without entering it. */
const HOLDERS = new Set(['Document', 'BulletList', 'OrderedList', 'ListItem', 'Blockquote']);

/** Whether a list item is a task, and whether it is checked: null when it is not a task. */
function taskState(item: SyntaxNode, doc: Text): boolean | null {
  const marker = item.getChild('Task')?.getChild('TaskMarker');
  if (marker == null) return null;
  const inside = doc.sliceString(marker.from + 1, marker.to - 1);
  return inside === 'x' || inside === 'X';
}

/** The list items directly under a node (through its lists), in order. */
function childItems(node: SyntaxNode): SyntaxNode[] {
  const items: SyntaxNode[] = [];
  for (let child = node.firstChild; child !== null; child = child.nextSibling) {
    if (child.name === 'ListItem') items.push(child);
    else if (HOLDERS.has(child.name)) items.push(...childItems(child));
  }
  return items;
}

/** Whether any task under a node, at any depth, is unchecked. */
function hasUncheckedBelow(node: SyntaxNode, doc: Text): boolean {
  for (const item of childItems(node)) {
    if (taskState(item, doc) === false || hasUncheckedBelow(item, doc)) return true;
  }
  return false;
}

/** The whole syntax tree, parsed to the end. */
function fullTree(state: EditorState): Tree {
  return ensureSyntaxTree(state, state.doc.length, PARSE_BUDGET_MS) ?? syntaxTree(state);
}

/**
 * How many checked tasks a note has: what the button's tooltip counts and whether it is enabled.
 * Counted after typing pauses, so a long parse is cut short and the parsed part counted; the next
 * count, or the deletion itself, sees the rest.
 *
 * @param state - The editor state.
 * @returns The number of checked list items, at any depth.
 */
export function countCheckedTasks(state: EditorState): number {
  let count = 0;
  const tree =
    ensureSyntaxTree(state, state.doc.length, COUNT_PARSE_BUDGET_MS) ?? syntaxTree(state);
  tree.iterate({
    enter: (ref) => {
      if (!HOLDERS.has(ref.name)) return false;
      if (ref.name === 'ListItem' && taskState(ref.node, state.doc) === true) count += 1;
      return undefined;
    },
  });
  return count;
}

/** What `deleteCheckedTasks` found and the change that deletes it. */
export interface CheckedDeletion {
  /** The change; empty when nothing is deleted. */
  readonly changes: ChangeSet;
  /** Checked items deleted, those nested in a deleted item included. */
  readonly deleted: number;
  /** Checked items kept because an unchecked task is under them. */
  readonly kept: number;
}

/** A range of whole lines to delete, by line number, both included. */
interface LineRange {
  readonly first: number;
  readonly last: number;
}

/** Whether a line holds nothing but white space and quote markers. */
function isBlank(doc: Text, lineNumber: number): boolean {
  return /^[\s>]*$/.test(doc.line(lineNumber).text);
}

/** Counts the checked items in a node, itself included. */
function checkedIn(item: SyntaxNode, doc: Text): number {
  let count = taskState(item, doc) === true ? 1 : 0;
  for (const child of childItems(item)) count += checkedIn(child, doc);
  return count;
}

/** The new numbers of an ordered list's items, when they were consecutive; otherwise none. */
function renumber(
  list: SyntaxNode,
  doc: Text,
  deleted: ReadonlySet<number>,
  out: ChangeSpec[],
): void {
  const marks: { from: number; to: number; number: number }[] = [];
  for (let item = list.firstChild; item !== null; item = item.nextSibling) {
    if (item.name !== 'ListItem') continue;
    const mark = item.getChild('ListMark');
    if (mark === null) return;
    const digits = /^\d+/.exec(doc.sliceString(mark.from, mark.to))?.[0];
    if (digits === undefined) return;
    marks.push({ from: mark.from, to: mark.from + digits.length, number: Number(digits) });
  }
  const first = marks[0];
  if (first === undefined) return;
  if (!marks.every((m, i) => m.number === first.number + i)) return;
  let next = first.number;
  for (const mark of marks) {
    if (deleted.has(mark.from)) continue;
    if (mark.number !== next) out.push({ from: mark.from, to: mark.to, insert: String(next) });
    next += 1;
  }
}

/**
 * The change that deletes every checked task of a note, by the rules of the module comment.
 *
 * @param state - The editor state; its tree is parsed to the end first.
 * @returns The change, as one change set, and what it deletes and keeps.
 */
export function deleteCheckedTasks(state: EditorState): CheckedDeletion {
  const doc = state.doc;
  const tree = fullTree(state);
  const ranges: LineRange[] = [];
  /** The ListMark positions of deleted items, for renumbering. */
  const deletedMarks = new Set<number>();
  const touchedLists = new Map<number, SyntaxNode>();
  let deleted = 0;
  let kept = 0;

  const visit = (node: SyntaxNode): void => {
    for (const item of childItems(node)) {
      if (taskState(item, doc) === true) {
        if (hasUncheckedBelow(item, doc)) {
          kept += 1;
        } else {
          deleted += checkedIn(item, doc);
          ranges.push({ first: doc.lineAt(item.from).number, last: doc.lineAt(item.to).number });
          const mark = item.getChild('ListMark');
          if (mark !== null) deletedMarks.add(mark.from);
          const list = item.parent;
          if (list?.name === 'OrderedList') touchedLists.set(list.from, list);
          continue;
        }
      }
      visit(item);
    }
  };
  // Lists in the document, in quotes and in callouts.
  tree.iterate({
    enter: (ref) => {
      if (!HOLDERS.has(ref.name)) return false;
      if (ref.name === 'BulletList' || ref.name === 'OrderedList') {
        visit(ref.node);
        return false;
      }
      return undefined;
    },
  });

  // The lines to delete.
  const gone = new Array<boolean>(doc.lines + 2).fill(false);
  for (const range of ranges) for (let n = range.first; n <= range.last; n += 1) gone[n] = true;
  // No new run of blank lines: where a deletion brings two blank lines together, the second goes;
  // a blank line that a deletion leaves at the start or the end of the note goes too.
  let previous = 0;
  for (let n = 1; n <= doc.lines; n += 1) {
    if (gone[n] === true) continue;
    const afterDeletion = n - previous > 1;
    if (afterDeletion && isBlank(doc, n) && (previous === 0 || isBlank(doc, previous))) {
      gone[n] = true;
      continue;
    }
    previous = n;
  }
  if (previous > 0 && previous < doc.lines && gone[previous + 1] === true && isBlank(doc, previous))
    gone[previous] = true;

  const changes: ChangeSpec[] = [];
  for (let n = 1; n <= doc.lines; n += 1) {
    if (gone[n] !== true) continue;
    let last = n;
    while (gone[last + 1] === true) last += 1;
    if (last < doc.lines) changes.push({ from: doc.line(n).from, to: doc.line(last + 1).from });
    // The note's last lines: the line break before them goes instead.
    else if (n > 1) changes.push({ from: doc.line(n - 1).to, to: doc.length });
    else changes.push({ from: 0, to: doc.length });
    n = last;
  }
  for (const list of touchedLists.values()) renumber(list, doc, deletedMarks, changes);

  return { changes: state.changes(changes), deleted, kept };
}
