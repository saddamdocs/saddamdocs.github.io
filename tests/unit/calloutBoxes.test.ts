/**
 * The callout boxes after an edit (`livePreview/calloutBoxes.ts`, PLAN-ADDENDUM-1 7.1 and PLAN 8):
 * the incremental update, which looks again only at the blocks around an edit, must give the same
 * boxes as finding them in the whole note, for edits that make, join, split, nest, lengthen and
 * end callouts.
 */

import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState, type ChangeSpec } from '@codemirror/state';
import type { BlockWrapper } from '@codemirror/view';
import type { RangeSet } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { markdownSupport } from '../../src/lib/editor/language.ts';
import {
  buildCalloutBoxes,
  updateCalloutBoxes,
} from '../../src/lib/editor/livePreview/calloutBoxes.ts';

/** A wrapper set as comparable lines. */
function describeBoxes(set: RangeSet<BlockWrapper>): string[] {
  const out: string[] = [];
  for (let cursor = set.iter(); cursor.value !== null; cursor.next()) {
    const value = cursor.value as unknown as { attributes: { class: string }; rank: number };
    out.push(
      `${String(cursor.from)}-${String(cursor.to)} ${value.attributes.class} ${String(value.rank)}`,
    );
  }
  return out;
}

/** A parsed state. */
function stateOf(text: string): EditorState {
  const state = EditorState.create({ doc: text, extensions: [markdownSupport()] });
  ensureSyntaxTree(state, state.doc.length, 5000);
  return state;
}

const START = [
  'Intro paragraph.',
  '',
  '> [!NOTE] One',
  '> Body one.',
  '',
  '- a list',
  '  > [!warning] In a list',
  '  > text',
  '',
  '> A plain quote.',
  '',
  'Closing paragraph.',
].join('\n');

/** Edits, each found by text in the current document. */
const EDITS: ((text: string) => ChangeSpec)[] = [
  // Type in a callout's body.
  (t) => ({ from: t.indexOf('Body one.') + 4, insert: 'x' }),
  // Turn the plain quote into a callout.
  (t) => ({ from: t.indexOf('A plain quote.'), insert: '[!quote] ' }),
  // A lazy line straight after a callout.
  (t) => ({ from: t.indexOf('\n\n- a list'), insert: '\nlazy line' }),
  // Join two blocks: delete the blank line between the callout and the list.
  (t) => ({ from: t.indexOf('lazy line') + 'lazy line'.length, to: t.indexOf('- a list') - 1 }),
  // Nest a callout.
  (t) => ({ from: t.indexOf('> Body'), insert: '> > [!WARNING] Inner\n> > inner\n>\n' }),
  // A new callout at the end.
  (t) => ({ from: t.length, insert: '\n\n> [!tip] Last\n> words' }),
  // Break a callout's header.
  (t) => ({ from: t.indexOf('[!NOTE]'), to: t.indexOf('[!NOTE]') + 2 }),
  // Remove a whole callout.
  (t) => ({ from: t.indexOf('> [!tip]'), to: t.length }),
  // Paste text with several callouts into the middle.
  (t) => ({
    from: t.indexOf('Closing'),
    insert: '> [!NOTE] P1\n> a\n\n> [!WARNING] P2\n> b\n\n',
  }),
  // Split a callout in two with a blank line: its first half keeps the box.
  (t) => ({ from: t.indexOf('> a\n'), insert: '\n' }),
  // And join them again.
  (t) => ({ from: t.indexOf('\n\n> a') + 1, to: t.indexOf('\n\n> a') + 2 }),
];

describe('updateCalloutBoxes', () => {
  it('matches a full search after every edit', () => {
    let state = stateOf(START);
    let boxes = buildCalloutBoxes(state);
    expect(describeBoxes(boxes)).toHaveLength(2);
    for (const [i, edit] of EDITS.entries()) {
      const tr = state.update({ changes: edit(state.doc.toString()) });
      ensureSyntaxTree(tr.state, tr.state.doc.length, 5000);
      boxes = updateCalloutBoxes(boxes, tr);
      state = tr.state;
      expect(describeBoxes(boxes), `edit ${String(i)}`).toEqual(
        describeBoxes(buildCalloutBoxes(state)),
      );
    }
  });
});
