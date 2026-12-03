/**
 * Unit tests for link opening (`src/lib/editor/linkOpening.ts`, PLAN 4.6): which link sits under a
 * position, read from the syntax tree, and which addresses a Ctrl+click may open (http, https and
 * mailto only). Also checks that drawn tables carry each link's address
 * (`livePreview/widgets/table.ts`).
 */

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { describe, expect, it } from 'vitest';
import { markdownSupport } from '../../src/lib/editor/language.ts';
import { externalHref, linkAt } from '../../src/lib/editor/linkOpening.ts';
import { tableModel } from '../../src/lib/editor/livePreview/widgets/table.ts';

/** A parsed state. */
function stateOf(doc: string): EditorState {
  const state = EditorState.create({ doc, extensions: [markdownSupport()] });
  ensureSyntaxTree(state, state.doc.length, 5000);
  return state;
}

/** The link under the first occurrence of `needle`, read from after its first character. */
function linkUnder(doc: string, needle: string): string | null {
  const at = doc.indexOf(needle);
  if (at < 0) throw new Error(`no ${needle}`);
  return linkAt(stateOf(doc), at + 1, 1);
}

describe('linkAt', () => {
  it('reads inline links from their text and their address', () => {
    const doc = 'See [the site](https://example.org/a "Title") now.';
    expect(linkUnder(doc, 'the site')).toBe('https://example.org/a');
    expect(linkUnder(doc, 'example.org')).toBe('https://example.org/a');
    expect(linkUnder(doc, 'See')).toBeNull();
    expect(linkUnder(doc, 'now')).toBeNull();
  });

  it('reads reference links through their definition, in all three forms', () => {
    const doc = [
      'Full [text][Ref], collapsed [ref][], shortcut [REF].',
      'Undefined [nothing][missing] and [[wiki]].',
      '',
      '[ref]: https://example.org/ref',
    ].join('\n');
    expect(linkUnder(doc, 'text')).toBe('https://example.org/ref');
    expect(linkUnder(doc, 'ref][]')).toBe('https://example.org/ref');
    expect(linkUnder(doc, 'REF')).toBe('https://example.org/ref');
    expect(linkUnder(doc, 'nothing')).toBeNull();
    expect(linkUnder(doc, 'wiki')).toBeNull();
  });

  it('reads autolinks and bare addresses', () => {
    expect(linkUnder('Go <https://example.org> now', 'example')).toBe('https://example.org');
    expect(linkUnder('Go https://example.org/x now', 'example')).toBe('https://example.org/x');
    expect(linkUnder('Go www.example.org now', 'example')).toBe('www.example.org');
  });

  it('never treats an image as a link', () => {
    expect(linkUnder('![alt](https://example.org/a.png)', 'alt')).toBeNull();
  });
});

describe('externalHref (PLAN 4.6: http, https and mailto only)', () => {
  it('opens web and mail addresses', () => {
    expect(externalHref('https://example.org/a b')).toBe('https://example.org/a%20b');
    expect(externalHref('http://example.org')).toBe('http://example.org/');
    expect(externalHref('<https://example.org>')).toBe('https://example.org/');
    expect(externalHref('mailto:someone@example.org')).toBe('mailto:someone@example.org');
  });

  it('completes GFM’s bare forms; `www.` takes the page’s scheme', () => {
    expect(externalHref('www.example.org/a', 'https://app.example/x/')).toBe(
      'https://www.example.org/a',
    );
    expect(externalHref('someone@example.org')).toBe('mailto:someone@example.org');
    // Outside a page there is no scheme to take.
    expect(externalHref('www.example.org', undefined)).toBeNull();
  });

  it('refuses every other scheme and every relative path', () => {
    for (const d of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,hi',
      'file:///etc/passwd',
      'ftp://example.org',
      'other note.md',
      'folder/note',
      '../up.md',
      '#heading',
      '',
    ]) {
      expect(externalHref(d), d).toBeNull();
    }
  });
});

describe('drawn tables carry their links’ addresses', () => {
  const doc = [
    '| A | B | C | D |',
    '| - | - | - | - |',
    '| [web](https://example.org) | [note](Other.md) | <https://a.org> | https://b.org |',
    '',
  ].join('\n');
  const state = stateOf(doc);
  let table: SyntaxNode | null = null;
  syntaxTree(state).iterate({
    enter: (ref) => {
      if (table === null && ref.name === 'Table') table = ref.node;
    },
  });
  if (table === null) throw new Error('no table');
  const row = tableModel(state, table).rows[0] ?? [];
  const links = row.map((cell) => cell.runs.map((r) => r.link));

  it('gives web links their address and other links an empty one', () => {
    expect(links).toEqual([['https://example.org/'], [''], ['https://a.org/'], ['https://b.org/']]);
  });
});
