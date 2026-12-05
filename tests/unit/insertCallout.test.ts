/**
 * Inserting a callout (PLAN-ADDENDUM-1 7.1, "Inserting"; `editor/insertCallout.ts`): at the
 * cursor, around selected lines, with a blank line after a paragraph, "Title" selected, and the
 * result read back as a callout of the right family.
 */

import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { insertCallout } from '../../src/lib/editor/insertCallout.ts';
import { markdownSupport } from '../../src/lib/editor/language.ts';
import { findCalloutBoxes } from '../../src/lib/editor/livePreview/calloutBoxes.ts';
import type { CalloutFamily } from '../../src/lib/editor/livePreview/callouts.ts';

/** Inserts a callout into `text` with the selection `anchor..head`; returns the new state. */
function apply(text: string, anchor: number, head: number, family: CalloutFamily): EditorState {
  const state = EditorState.create({
    doc: text,
    selection: EditorSelection.single(anchor, head),
    extensions: [markdownSupport()],
  });
  ensureSyntaxTree(state, state.doc.length, 5000);
  const next = state.update(insertCallout(state, family)).state;
  ensureSyntaxTree(next, next.doc.length, 5000);
  return next;
}

/** The selected text. */
function selected(state: EditorState): string {
  return state.sliceDoc(state.selection.main.from, state.selection.main.to);
}

describe('insertCallout', () => {
  it('puts a note with "Title" selected on an empty line', () => {
    const state = apply('Para.\n\n\nAfter.', 7, 7, 'note');
    expect(state.doc.toString()).toBe('Para.\n\n> [!NOTE] Title\n> \nAfter.');
    expect(selected(state)).toBe('Title');
    expect(findCalloutBoxes(state).map((b) => b.className)).toEqual([
      'cm-lp-callout cm-lp-callout-note',
    ]);
  });

  it('goes before the text of the cursor line, which stays outside the callout', () => {
    const state = apply('# Heading\nSome text.', 14, 14, 'warning');
    expect(state.doc.toString()).toBe('# Heading\n> [!WARNING] Title\n> \nSome text.');
    expect(selected(state)).toBe('Title');
    const [box] = findCalloutBoxes(state);
    expect(state.sliceDoc(box?.from, box?.to)).toBe('> [!WARNING] Title\n> ');
  });

  it('adds a blank line after a paragraph', () => {
    const state = apply('A paragraph.\nMore of it.\n', 25, 25, 'quote');
    expect(state.doc.toString()).toBe('A paragraph.\nMore of it.\n\n> [!QUOTE] Title\n> ');
    expect(selected(state)).toBe('Title');
  });

  it('wraps the whole lines of a selection, empty lines behind ">"', () => {
    const text = 'Before.\n\nFirst line\n\n- an item\nAfter.';
    const state = apply(text, text.indexOf('rst'), text.indexOf('an item') + 2, 'note');
    expect(state.doc.toString()).toBe(
      'Before.\n\n> [!NOTE] Title\n> First line\n>\n> - an item\nAfter.',
    );
    expect(selected(state)).toBe('Title');
  });

  it('leaves out a line where a selection only starts', () => {
    const text = 'One\nTwo\nThree';
    const state = apply(text, 0, text.indexOf('Three'), 'note');
    expect(state.doc.toString()).toBe('> [!NOTE] Title\n> One\n> Two\nThree');
  });
});
