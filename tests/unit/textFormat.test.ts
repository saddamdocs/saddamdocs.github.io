/**
 * The text transforms of the right-click menu (PLAN-ADDENDUM-1 9.1, `editor/format.ts`): the inline
 * toggles, Clear formatting, Paragraph ▸ and its tick, the Insert templates, and Format ▸
 * Highlight ▸ (`highlightChanges` in `editor/color.ts`, DECISIONS A1 item 6).
 */

import { EditorSelection, EditorState, type TransactionSpec } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { highlightChanges } from '../../src/lib/editor/color.ts';
import {
  clearFormatting,
  insertFenced,
  insertFootnote,
  insertRule,
  insertTable,
  lineTypeAt,
  setLineType,
  toggleInline,
  type LineType,
} from '../../src/lib/editor/format.ts';
import { markdownSupport } from '../../src/lib/editor/language.ts';

/** Lines joined. */
const lines = (...l: string[]): string => l.join('\n');

/**
 * A state from a text with the selection marked: `[` and `]` around it, or `|` for a cursor.
 */
function state(marked: string): EditorState {
  const cursor = marked.indexOf('|');
  let doc: string;
  let selection: EditorSelection;
  if (cursor >= 0) {
    doc = marked.replace('|', '');
    selection = EditorSelection.single(cursor);
  } else {
    const from = marked.indexOf('[');
    const to = marked.indexOf(']') - 1;
    doc = marked.replace('[', '').replace(']', '');
    selection = EditorSelection.single(from, to);
  }
  return EditorState.create({ doc, selection, extensions: [markdownSupport()] });
}

/** The text after a spec, with the selection marked as in `state`. */
function after(s: EditorState, spec: TransactionSpec | null): string {
  if (spec === null) return 'null';
  const next = s.update(spec).state;
  const { from, to } = next.selection.main;
  const doc = next.doc.toString();
  if (from === to) return `${doc.slice(0, from)}|${doc.slice(from)}`;
  return `${doc.slice(0, from)}[${doc.slice(from, to)}]${doc.slice(to)}`;
}

describe('toggleInline', () => {
  it('wraps the selection and keeps it on the text', () => {
    const s = state('a [word] b');
    expect(after(s, toggleInline(s, 'strikethrough'))).toBe('a ~~[word]~~ b');
    expect(after(s, toggleInline(s, 'code'))).toBe('a `[word]` b');
    expect(after(s, toggleInline(s, 'math'))).toBe('a $[word]$ b');
  });

  it('leaves white space at the ends outside the markers', () => {
    const s = state('a[ word ]b');
    expect(after(s, toggleInline(s, 'math'))).toBe('a[ $word$ ]b');
  });

  it('removes the markers when the selection is already wrapped', () => {
    const inside = state('a ~~[word]~~ b');
    expect(after(inside, toggleInline(inside, 'strikethrough'))).toBe('a [word] b');
    const whole = state('a [`word`] b');
    expect(after(whole, toggleInline(whole, 'code'))).toBe('a [word] b');
    const part = state('a $x [+] y$ b');
    expect(after(part, toggleInline(part, 'math'))).toBe('a x [+] y b');
  });

  it('puts an empty pair at the cursor, or unwraps the element around it', () => {
    const empty = state('a | b');
    expect(after(empty, toggleInline(empty, 'code'))).toBe('a `|` b');
    const inside = state('a ~~wo|rd~~ b');
    expect(after(inside, toggleInline(inside, 'strikethrough'))).toBe('a wo|rd b');
  });

  it('wraps each line of a selection over lines, after its markers', () => {
    const s = state(lines('- [one', '- two]'));
    expect(after(s, toggleInline(s, 'strikethrough'))).toBe(lines('- ~~[one~~', '- ~~two]~~'));
  });
});

describe('clearFormatting', () => {
  it('removes every kind of formatting in the selection', () => {
    const s = state(
      '[**b** *i* _u_ ~~s~~ ==h== `c` $m$ <span style="color:#dc322f">r</span> <mark style="background:#d8e1cd">g</mark>]',
    );
    expect(after(s, clearFormatting(s))).toBe('[b i u s h c m r g]');
  });

  it('removes both markers of an element the selection only touches', () => {
    const s = state('**bo[ld** plain]');
    expect(after(s, clearFormatting(s))).toBe('bo[ld plain]');
  });

  it('does nothing without formatting or without a selection', () => {
    expect(clearFormatting(state('[plain text]'))).toBeNull();
    expect(clearFormatting(state('**b|**'))).toBeNull();
  });
});

describe('lineTypeAt', () => {
  const type = (text: string): LineType | null => lineTypeAt(state(text), 0);

  it('reads the innermost type of the line', () => {
    expect(type('|text')).toBe('body');
    expect(type('|- item')).toBe('bullet');
    expect(type('|* item')).toBe('bullet');
    expect(type('|3. item')).toBe('numbered');
    expect(type('|- [x] done')).toBe('task');
    expect(type('|## h')).toBe('heading2');
    expect(type('|> quoted')).toBe('quote');
    expect(type('|> - in a quote')).toBe('bullet');
    expect(lineTypeAt(state(lines('- a', '\t- nested')), 5)).toBe('bullet');
    // A tab-indented line on its own is an indented code block.
    expect(type('|\t- code')).toBeNull();
  });

  it('gives no type to headings 4 to 6 and to code', () => {
    expect(type('|#### h')).toBeNull();
    expect(type(lines('|```', 'code', '```'))).toBeNull();
    expect(lineTypeAt(state(lines('```', 'code|', '```')), 6)).toBeNull();
  });
});

describe('setLineType', () => {
  const set = (text: string, type: LineType): string => {
    const s = state(text);
    return after(s, setLineType(s, type));
  };

  it('turns lines into lists, keeping their indentation', () => {
    expect(set('te|xt', 'bullet')).toBe('- te|xt');
    expect(set(lines('- a', '\tte|xt'), 'task')).toBe(lines('- a', '\t- [ ] te|xt'));
    expect(set('## Ti|tle', 'bullet')).toBe('- Ti|tle');
    expect(set('* [x] do|ne', 'bullet')).toBe('* do|ne');
    expect(set('- it|em', 'task')).toBe('- [ ] it|em');
    expect(set('1. it|em', 'task')).toBe('- [ ] it|em');
  });

  it('numbers lines one after another, continuing the item above', () => {
    expect(set(lines('[a', 'b', 'c]'), 'numbered')).toBe(lines('1. [a', '2. b', '3. c]'));
    expect(set(lines('4. x', '[a', 'b]'), 'numbered')).toBe(lines('4. x', '5. [a', '6. b]'));
  });

  it('sets headings and body text', () => {
    expect(set('- it|em', 'heading1')).toBe('# it|em');
    expect(set('### T|itle', 'heading2')).toBe('## T|itle');
    expect(set('## T|itle', 'body')).toBe('T|itle');
    expect(set('> - it|em', 'body')).toBe('> it|em');
    expect(set('> quo|ted', 'body')).toBe('quo|ted');
  });

  it('takes a type off when every line has it already', () => {
    expect(set('- it|em', 'bullet')).toBe('it|em');
    expect(set('# T|itle', 'heading1')).toBe('T|itle');
    expect(set(lines('[- a', 'b]'), 'bullet')).toBe(lines('[- a', '- b]'));
  });

  it('quotes lines and blank lines, and unquotes them', () => {
    expect(set(lines('[a', '', 'b]'), 'quote')).toBe(lines('> [a', '>', '> b]'));
    expect(set(lines('[> a', '>', '> b]'), 'quote')).toBe(lines('[a', '', 'b]'));
  });

  it('leaves code blocks and blank lines alone', () => {
    expect(set(lines('[a', '```', 'code', '```', '', 'b]'), 'bullet')).toBe(
      lines('- [a', '```', 'code', '```', '', '- b]'),
    );
  });

  it('leaves out a line where the selection only starts', () => {
    expect(set(lines('[a', ']b'), 'bullet')).toBe(lines('- [a', ']b'));
  });
});

describe('Insert', () => {
  it('inserts a table with the first header cell selected and blank lines around it', () => {
    const s = state(lines('Para|graph', 'Next'));
    expect(after(s, insertTable(s))).toBe(
      lines(
        'Paragraph',
        '',
        '| [Column 1] | Column 2 | Column 3 |',
        '| --- | --- | --- |',
        '|  |  |  |',
        '',
        'Next',
      ),
    );
    const blank = state(lines('', '|', ''));
    expect(after(blank, insertTable(blank)).split('\n')[1]).toBe(
      '| [Column 1] | Column 2 | Column 3 |',
    );
  });

  it('inserts a rule that cannot become a heading', () => {
    const s = state('Te|xt');
    expect(after(s, insertRule(s))).toBe(lines('Text', '', '---', '|'));
    const blank = state(lines('Text', '|', 'More'));
    expect(after(blank, insertRule(blank))).toBe(lines('Text', '', '---', '|', '', 'More'));
  });

  it('inserts an empty code or math block with the cursor inside', () => {
    const s = state('|');
    expect(after(s, insertFenced(s, '```'))).toBe(lines('```', '|', '```'));
    expect(after(s, insertFenced(s, '$$'))).toBe(lines('$$', '|', '$$'));
  });

  it('puts fences around the selected lines, in a quote too', () => {
    const s = state(lines('[a', 'b]'));
    expect(after(s, insertFenced(s, '```'))).toBe(lines('```|', 'a', 'b', '```'));
    const quote = state(lines('> [x = 1', '> y]'));
    expect(after(quote, insertFenced(quote, '$$'))).toBe(lines('> $$|', '> x = 1', '> y', '> $$'));
  });

  it('inserts a footnote with the next free number and its definition at the end', () => {
    const s = state('A note|.');
    expect(after(s, insertFootnote(s))).toBe(lines('A note[^1].', '', '[^1]: |'));
    const more = state(lines('One[^1] two[^3]|.', '', '[^1]: a', '[^3]: b'));
    expect(after(more, insertFootnote(more))).toBe(
      lines('One[^1] two[^3][^4].', '', '[^1]: a', '[^3]: b', '[^4]: |'),
    );
    const trailing = state(lines('Te|xt', ''));
    expect(after(trailing, insertFootnote(trailing))).toBe(lines('Te[^1]xt', '', '[^1]: |'));
  });
});

describe('highlightChanges', () => {
  /** The text after highlighting the marked selection. */
  const highlight = (text: string, color: string | null): string => {
    const s = state(text);
    const changes = highlightChanges(s, color);
    return changes === null ? 'null' : s.update({ changes }).state.doc.toString();
  };

  it('writes gold as == and other colours as <mark>', () => {
    expect(highlight('a [word] b', 'gold')).toBe('a ==word== b');
    expect(highlight('a [word] b', '#D8E1CD')).toBe(
      'a <mark style="background:#d8e1cd">word</mark> b',
    );
  });

  it('replaces the highlight on the selection, never nesting', () => {
    expect(highlight('a ==w[or]d== b', '#f2dacf')).toBe(
      'a <mark style="background:#f2dacf">word</mark> b',
    );
    expect(highlight('[a ==b== <mark style="background:#d8e1cd">c</mark>]', 'gold')).toBe(
      '==a b c==',
    );
  });

  it('removes highlights', () => {
    expect(highlight('x <mark style="background:#d8e1cd">[word]</mark>', null)).toBe('x word');
    expect(highlight('[==a== and ==b==]', null)).toBe('a and b');
    expect(highlight('[plain]', null)).toBe('null');
  });

  it('keeps white space outside the markers and leaves colour spans in place', () => {
    expect(highlight('a[ word ]b', 'gold')).toBe('a ==word== b');
    expect(highlight('<span style="color:#dc322f">re[d te]xt</span>', 'gold')).toBe(
      '<span style="color:#dc322f">re==d te==xt</span>',
    );
  });
});
