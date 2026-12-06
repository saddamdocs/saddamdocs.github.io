/**
 * Unit tests of `editor/outline.ts` (Felipe, M10f gate: the table of contents): the headings of a
 * note in order, with their levels and their text without Markdown; `#` lines in code are no
 * headings; setext headings count.
 *
 * Talks to: `src/lib/editor/outline.ts`, `src/lib/editor/language.ts`.
 */

import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { markdownSupport } from '../../src/lib/editor/language.ts';
import { headingsOf, plainHeading } from '../../src/lib/editor/outline.ts';

/** A note's state with the app's Markdown language. */
function stateOf(doc: string): EditorState {
  return EditorState.create({ doc, extensions: markdownSupport() });
}

describe('headingsOf', () => {
  it('lists the headings in order with their levels and where they start', () => {
    const doc = '# One\n\ntext\n\n## Two\n\n### Three ###\n\n###### Six\n\n## Back';
    expect(headingsOf(stateOf(doc))).toEqual([
      { level: 1, text: 'One', from: 0 },
      { level: 2, text: 'Two', from: doc.indexOf('## Two') },
      { level: 3, text: 'Three', from: doc.indexOf('### Three') },
      { level: 6, text: 'Six', from: doc.indexOf('######') },
      { level: 2, text: 'Back', from: doc.indexOf('## Back') },
    ]);
  });
  it('skips # in code, a #tag and empty headings, and counts setext headings', () => {
    const doc = '```\n# not a heading\n```\n\n#tag line\n\n#\n\nTitle\n=====\n\nSub\n---\n';
    expect(headingsOf(stateOf(doc)).map((h) => [h.level, h.text])).toEqual([
      [1, 'Title'],
      [2, 'Sub'],
    ]);
  });
  it('gives nothing for a note without headings', () => {
    expect(headingsOf(stateOf('Just text.\n\n- a list'))).toEqual([]);
  });
});

describe('plainHeading', () => {
  it('drops the marks and keeps the words', () => {
    expect(plainHeading('## **Bold** and *it* and `code`')).toBe('Bold and it and code');
    expect(plainHeading('# A [link](https://x.y) here[^1]')).toBe('A link here');
    expect(plainHeading('# ==Marked== ~~gone~~ <span style="color:red">red</span>')).toBe(
      'Marked gone red',
    );
    expect(plainHeading('### snake_case_name stays')).toBe('snake_case_name stays');
    expect(plainHeading('# C\\# notes #')).toBe('C# notes');
  });
});
