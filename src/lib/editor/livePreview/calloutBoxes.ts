/**
 * The boxes of callouts in live preview (PLAN-ADDENDUM-1 7.1): each callout's lines, and the
 * block widgets among them (a rendered table, a drawn formula, images), are wrapped in one element,
 * `<div class="cm-lp-callout cm-lp-callout-note">`, through CodeMirror's block wrappers. The box's
 * bar, tint, rounded corners and padding are that element's CSS (`theme.ts`), so they do not
 * depend on the cursor and the box never jumps (PLAN 4.2, rule 3). A callout inside a callout is a
 * box inside the box.
 *
 * The wrappers come from a state field: after an edit only the blocks around it are looked at again
 * (`updateCalloutBoxes`), and all of the note when the background parse reaches more of it. The
 * pure `findCalloutBoxes` is what the golden tests call. What is inside a box (the hidden `>`, the
 * title, the body) is drawn by `buildInline.ts`, as for any quote.
 *
 * Talks to: `@codemirror/language` (the syntax tree), `@codemirror/view` (block wrappers),
 * `callouts.ts`.
 */

import { syntaxTree } from '@codemirror/language';
import {
  StateField,
  type EditorState,
  type Extension,
  type Range,
  type Transaction,
} from '@codemirror/state';
import { BlockWrapper, EditorView } from '@codemirror/view';
import type { RangeSet } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { detectCallout } from './callouts.ts';

/** Nodes that can hold a quote; everything else is skipped without entering it. */
const HOLDERS = new Set(['Document', 'BulletList', 'OrderedList', 'ListItem', 'Blockquote']);

/** One box, for the golden tests. */
export interface CalloutBox {
  /** The start of the callout's first line. */
  readonly from: number;
  /** The end of the callout's last line. */
  readonly to: number;
  /** The wrapper's classes. */
  readonly className: string;
  /** How deep it is nested in other callouts, 0 for the outermost. */
  readonly depth: number;
}

/**
 * Finds the boxes of the callouts in the document, or in part of it.
 *
 * @param state - The editor state; its syntax tree is used as far as it is parsed.
 * @param from - Where to start looking: callouts that end before it are left out.
 * @param to - Where to stop looking: callouts that start after it are left out.
 * @returns The boxes, outer before inner, in document order. Depths count from the outermost
 *   callout found, so a part should hold whole top-level blocks.
 */
export function findCalloutBoxes(
  state: EditorState,
  from = 0,
  to = state.doc.length,
): CalloutBox[] {
  const doc = state.doc;
  const boxes: CalloutBox[] = [];
  const open: number[] = [];
  syntaxTree(state).iterate({
    from,
    to,
    enter: (ref) => {
      if (!HOLDERS.has(ref.name)) return false;
      if (ref.name !== 'Blockquote') return undefined;
      const callout = detectCallout(ref.node, doc);
      if (callout === null) return undefined;
      while (open.length > 0 && (open.at(-1) ?? 0) <= ref.from) open.pop();
      boxes.push({
        from: doc.lineAt(callout.from).from,
        // CodeMirror keeps a wrapper open for a block that starts at its `to` (6.43's
        // `updateBlockWrappers`), so the end of the last line takes in a widget drawn below it
        // and leaves the next line out.
        to: doc.lineAt(callout.to).to,
        className: `cm-lp-callout cm-lp-callout-${callout.header.family}`,
        depth: open.length,
      });
      open.push(callout.to);
      return undefined;
    },
  });
  return boxes;
}

/** The highest rank a wrapper takes; deeper boxes take lower ranks, so they nest inside. */
const TOP_RANK = 50;

/** The wrappers of some boxes. */
function wrappersOf(boxes: readonly CalloutBox[]): Range<BlockWrapper>[] {
  return boxes.map((box) =>
    BlockWrapper.create({
      tagName: 'div',
      attributes: { class: box.className },
      rank: Math.max(0, TOP_RANK - box.depth),
    }).range(box.from, box.to),
  );
}

/**
 * The block wrappers of every callout.
 *
 * @param state - The editor state.
 * @returns The wrappers, sorted.
 */
export function buildCalloutBoxes(state: EditorState): RangeSet<BlockWrapper> {
  return BlockWrapper.set(wrappersOf(findCalloutBoxes(state)), true);
}

/** The top-level block at a position, or null between blocks. */
function topBlockAt(state: EditorState, pos: number, side: -1 | 1): SyntaxNode | null {
  let node: SyntaxNode | null = syntaxTree(state).resolve(pos, side);
  while (node?.parent?.parent != null) node = node.parent;
  return node?.parent == null ? null : node;
}

/**
 * The boxes after an edit, without walking the whole note on each key press (PLAN 8): the old
 * boxes are mapped through the change, and only the top-level blocks around the edited lines, one
 * line more on each side (where an edit can join a quote to its neighbour or start a lazy line),
 * are looked at again.
 *
 * @param boxes - The wrappers before the edit.
 * @param tr - The edit.
 * @returns The wrappers after it.
 */
export function updateCalloutBoxes(
  boxes: RangeSet<BlockWrapper>,
  tr: Transaction,
): RangeSet<BlockWrapper> {
  const state = tr.state;
  const doc = state.doc;
  let from = doc.length;
  let to = 0;
  tr.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => {
    from = Math.min(from, fromB);
    to = Math.max(to, toB);
  });
  const first = doc.lineAt(from);
  const last = doc.lineAt(to);
  let start = doc.line(Math.max(1, first.number - 1)).from;
  let end = doc.line(Math.min(doc.lines, last.number + 1)).to;
  start = Math.min(start, topBlockAt(state, start, 1)?.from ?? start);
  end = Math.max(end, topBlockAt(state, end, -1)?.to ?? end);
  return boxes.map(tr.changes).update({
    filterFrom: start,
    filterTo: end,
    filter: () => false,
    add: wrappersOf(findCalloutBoxes(state, start, end)),
    sort: true,
  });
}

/** The wrappers, kept in step with the document and its syntax tree. */
const calloutBoxField = StateField.define<RangeSet<BlockWrapper>>({
  create: (state) => buildCalloutBoxes(state),
  update(boxes, tr) {
    if (tr.docChanged) return updateCalloutBoxes(boxes, tr);
    // The background parse reached more of the note: look at all of it again.
    if (syntaxTree(tr.state) !== syntaxTree(tr.startState)) return buildCalloutBoxes(tr.state);
    return boxes;
  },
  provide: (field) => EditorView.blockWrappers.from(field),
});

/**
 * Callout boxes for live preview.
 *
 * @returns The extension.
 */
export function calloutBoxes(): Extension {
  return calloutBoxField;
}
