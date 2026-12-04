/**
 * The text colour tool's changes (PLAN 4.14, `editor/color.ts`): wrapping, changing and removing
 * the colour, line by line, never nested, never cutting through syntax; and every result reads
 * back as a colour span in the editor's parser.
 *
 * Talks to: `src/lib/editor/color.ts`, `src/lib/editor/language.ts`.
 */

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, type SelectionRange } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { colorChanges, parseHexColor } from '../../src/lib/editor/color.ts';
import { markdownSupport } from '../../src/lib/editor/language.ts';

const RED = '#dc322f';
const BLUE = '#268bd2';

/** A state from a note with `«…»` selections, fully parsed. */
function stateOf(source: string): EditorState {
  let doc = '';
  const ranges: SelectionRange[] = [];
  let anchor = -1;
  for (const ch of source) {
    if (ch === '«') anchor = doc.length;
    else if (ch === '»') ranges.push(EditorSelection.range(anchor, doc.length));
    else if (ch === '‸') ranges.push(EditorSelection.cursor(doc.length));
    else doc += ch;
  }
  const state = EditorState.create({
    doc,
    selection: EditorSelection.create(ranges.length > 0 ? ranges : [EditorSelection.cursor(0)]),
    extensions: [EditorState.allowMultipleSelections.of(true), markdownSupport()],
  });
  ensureSyntaxTree(state, state.doc.length, 5000);
  return state;
}

/** Applies the tool and returns the new text with the selection marked, or null for no change. */
function apply(source: string, color: string | null): string | null {
  const state = stateOf(source);
  const changes = colorChanges(state, color);
  if (changes === null) return null;
  const next = state.update({ changes }).state;
  let out = next.doc.toString();
  for (const range of [...next.selection.ranges].reverse()) {
    if (range.empty) continue;
    out = `${out.slice(0, range.from)}«${out.slice(range.from, range.to)}»${out.slice(range.to)}`;
  }
  return out;
}

/** The colour spans the editor's parser reads in a text, as their full source. */
function spans(text: string): string[] {
  const state = stateOf(text);
  const out: string[] = [];
  syntaxTree(state).iterate({
    enter: (ref) => {
      if (ref.name === 'ColorSpan') out.push(state.sliceDoc(ref.from, ref.to));
    },
  });
  return out;
}

describe('colouring a selection (PLAN 4.14, "Applying")', () => {
  it('wraps the selection, with the colour in lower case, and keeps it selected', () => {
    expect(apply('A «red» word', '#DC322F')).toBe(
      'A <span style="color:#dc322f">«red»</span> word',
    );
  });
  it('does nothing with nothing selected', () => {
    expect(apply('A re‸d word', RED)).toBeNull();
  });
  it('changes the colour of coloured text instead of nesting', () => {
    const source = 'A <span style="color:#dc322f">r«e»d</span> word';
    expect(apply(source, BLUE)).toBe('A <span style="color:#268bd2">r«e»d</span> word');
  });
  it('changes the colour when the tags are selected too', () => {
    const source = 'A «<span style="color:#dc322f">red</span>» word';
    expect(apply(source, BLUE)).toBe('A <span style="color:#268bd2">«red»</span> word');
  });
  it('joins coloured text the selection reaches into one span', () => {
    const source =
      'x «a <span style="color:#dc322f">b</span> c <span style="color:#859900">d</span>» e';
    expect(apply(source, BLUE)).toBe('x <span style="color:#268bd2">«a b c d»</span> e');
  });
  it('grows over a span the selection only partly covers, keeping the selection', () => {
    const source = 'x «a <span style="color:#dc322f">b»c</span> d';
    expect(apply(source, BLUE)).toBe('x <span style="color:#268bd2">«a b»c</span> d');
  });
});

describe('removing the colour (PLAN 4.14, "Remove colour")', () => {
  it('unwraps coloured text', () => {
    expect(apply('A <span style="color:#dc322f">r«e»d</span> word', null)).toBe('A r«e»d word');
  });
  it('unwraps every span the selection reaches', () => {
    const source = '«<span style="color:#dc322f">a</span> b <span style="color:#859900">c</span>»';
    expect(apply(source, null)).toBe('«a b c»');
  });
  it('does nothing on text without colour', () => {
    expect(apply('A «red» word', null)).toBeNull();
  });
});

describe('line by line (PLAN 4.14: "an inline span cannot cross a block boundary")', () => {
  it('wraps each line after its block markers', () => {
    const source = ['# He«ading', '- item', '> quote', '- [ ] task', '1. one', '> - deep»'].join(
      '\n',
    );
    expect(apply(source, RED)).toBe(
      [
        '# He<span style="color:#dc322f">«ading</span>',
        '- <span style="color:#dc322f">item</span>',
        '> <span style="color:#dc322f">quote</span>',
        '- [ ] <span style="color:#dc322f">task</span>',
        '1. <span style="color:#dc322f">one</span>',
        '> - <span style="color:#dc322f">deep»</span>',
      ].join('\n'),
    );
  });
  it('skips blank lines, code blocks, block math, rules and front matter', () => {
    const source = [
      '---',
      'title: x',
      '---',
      '«a',
      '',
      '```',
      'code',
      '```',
      '',
      '$$',
      'x',
      '$$',
      '',
      '***',
      '',
      'b»',
    ].join('\n');
    const out = apply(source, RED) ?? '';
    expect(out.split('\n')).toEqual([
      '---',
      'title: x',
      '---',
      '<span style="color:#dc322f">«a</span>',
      '',
      '```',
      'code',
      '```',
      '',
      '$$',
      'x',
      '$$',
      '',
      '***',
      '',
      '<span style="color:#dc322f">b»</span>',
    ]);
  });
  it('colours text inside one table cell, never across a cell border', () => {
    const table = '| a | b |\n| - | - |\n| «c» | d |';
    expect(apply(table, RED)).toBe(
      '| a | b |\n| - | - |\n| <span style="color:#dc322f">«c»</span> | d |',
    );
    expect(apply('| a | b |\n| - | - |\n| «c | d» |', RED)).toBeNull();
  });
});

describe('never cutting through syntax (PLAN 4.14)', () => {
  it('nests inside bold when the selection is inside its text', () => {
    expect(apply('**a «b» c**', RED)).toBe('**a <span style="color:#dc322f">«b»</span> c**');
  });
  it('covers bold that the selection cuts across', () => {
    expect(apply('x «y **a» b**', RED)).toBe('x <span style="color:#dc322f">«y **a» b**</span>');
  });
  it('covers inline code, a formula or a link address it cuts', () => {
    expect(apply('x `co«de` y»', RED)).toBe('x <span style="color:#dc322f">`co«de` y»</span>');
    expect(apply('x $a«+b$»', RED)).toBe('x <span style="color:#dc322f">$a«+b$»</span>');
    expect(apply('[te«xt](https://e.o»rg)', RED)).toBe(
      '<span style="color:#dc322f">[te«xt](https://e.o»rg)</span>',
    );
  });
  it('colours a link text from inside it', () => {
    expect(apply('[a «b» c](u)', RED)).toBe('[a <span style="color:#dc322f">«b»</span> c](u)');
  });
});

describe('several selections', () => {
  it('colours each one', () => {
    expect(apply('«a» b «c»', RED)).toBe(
      '<span style="color:#dc322f">«a»</span> b <span style="color:#dc322f">«c»</span>',
    );
  });
});

describe('every result reads back as a colour span (PLAN 4.14, "Stored form")', () => {
  const cases = [
    'A «red» word',
    '# He«ading»',
    '- [x] «done task»',
    '**a «b» c**',
    'x «y **a» b**',
    '| a | b |\n| - | - |\n| «c» | d |',
    'x «a <span style="color:#dc322f">b»c</span> d',
  ];
  for (const source of cases) {
    it(JSON.stringify(source), () => {
      const out = (apply(source, BLUE) ?? '').replace(/[«»]/g, '');
      const found = spans(out);
      expect(found).toHaveLength(1);
      expect(found[0]?.startsWith('<span style="color:#268bd2">')).toBe(true);
    });
  }
});

describe('the custom colour field (PLAN 4.14)', () => {
  it('reads six hex digits, with or without #', () => {
    expect(parseHexColor('#DC322F')).toBe('#dc322f');
    expect(parseHexColor(' 268bd2 ')).toBe('#268bd2');
  });
  it('refuses anything else', () => {
    for (const bad of ['', '#fff', 'red', '#12345g', '#1234567', 'rgb(0,0,0)']) {
      expect(parseHexColor(bad)).toBeNull();
    }
  });
});
