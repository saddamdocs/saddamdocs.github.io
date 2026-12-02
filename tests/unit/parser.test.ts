/**
 * Tests of the Markdown parser extensions (PLAN 6.1, 4.10, 4.14): highlight, math, front matter,
 * the colour span and footnotes, and that subscript, superscript and emoji stay out.
 *
 * Talks to: `src/lib/editor/livePreview/parser/`.
 */

import { describe, expect, it } from 'vitest';
import { tamanduaParser } from '../../src/lib/editor/livePreview/parser/index.ts';
import { colorOfTag } from '../../src/lib/editor/livePreview/parser/colorSpan.ts';

/** Every node of the given names, as `Name "text"`, in document order. */
function nodes(text: string, names: readonly string[]): string[] {
  const out: string[] = [];
  tamanduaParser.parse(text).iterate({
    enter(node) {
      if (names.includes(node.name)) out.push(`${node.name} "${text.slice(node.from, node.to)}"`);
    },
  });
  return out;
}

describe('highlight', () => {
  const names = ['Highlight', 'HighlightMark'];
  it('reads ==text== with its two markers', () => {
    expect(nodes('a ==b c== d', names)).toEqual([
      'Highlight "==b c=="',
      'HighlightMark "=="',
      'HighlightMark "=="',
    ]);
  });
  it('needs flanking markers and exactly two signs', () => {
    expect(nodes('a == b == c', names)).toEqual([]);
    expect(nodes('a ===b=== c', names)).toEqual([]);
    expect(nodes('x == y', names)).toEqual([]);
  });
  it('nests with emphasis', () => {
    expect(nodes('==**b**==', ['Highlight', 'StrongEmphasis'])).toEqual([
      'Highlight "==**b**=="',
      'StrongEmphasis "**b**"',
    ]);
  });
  it('is not read inside code', () => {
    expect(nodes('`==a==`', names)).toEqual([]);
  });
});

describe('inline math (PLAN 4.10)', () => {
  const names = ['InlineMath', 'MathText'];
  it('reads $x^2$', () => {
    expect(nodes('a $x^2$ b', names)).toEqual(['InlineMath "$x^2$"', 'MathText "x^2"']);
  });
  it('leaves prices alone', () => {
    expect(nodes('It costs $5 and $10', names)).toEqual([]);
    expect(nodes('from $5 to $ 6', names)).toEqual([]);
  });
  it('needs no space inside the dollars', () => {
    expect(nodes('$ x$', names)).toEqual([]);
    expect(nodes('$x $', names)).toEqual([]);
  });
  it('does not close before a digit', () => {
    expect(nodes('$a$1 and $b$', names)).toEqual([
      'InlineMath "$a$1 and $b$"',
      'MathText "a$1 and $b"',
    ]);
  });
  it('treats \\$ as a literal dollar', () => {
    expect(nodes('\\$x$', names)).toEqual([]);
    expect(nodes('$a\\$b$', names)).toEqual(['InlineMath "$a\\$b$"', 'MathText "a\\$b"']);
  });
  it('is never parsed inside code, and never overlaps it', () => {
    expect(nodes('`$x$`', names)).toEqual([]);
    expect(nodes('$a `b$` c', names)).toEqual([]);
    expect(nodes('```\n$x$\n```', names)).toEqual([]);
  });
  it('reads $$x$$ inside a paragraph as inline math', () => {
    expect(nodes('a $$x$$ b', ['InlineMath', 'InlineMathMark'])).toEqual([
      'InlineMath "$$x$$"',
      'InlineMathMark "$$"',
      'InlineMathMark "$$"',
    ]);
  });
  it('keeps emphasis out of formulas', () => {
    expect(nodes('$a*b*c$', ['Emphasis'])).toEqual([]);
  });
});

describe('block math (PLAN 4.10)', () => {
  const names = ['BlockMath', 'BlockMathMark', 'MathText'];
  it('reads a block over several lines', () => {
    expect(nodes('$$\nx^2\n$$\nafter', names)).toEqual([
      'BlockMath "$$\nx^2\n$$"',
      'BlockMathMark "$$"',
      'MathText "\nx^2\n"',
      'BlockMathMark "$$"',
    ]);
    expect(nodes('$$\nx^2\n$$\nafter', ['Paragraph'])).toEqual(['Paragraph "after"']);
  });
  it('reads a one-line block', () => {
    expect(nodes('$$ x $$', names)).toEqual([
      'BlockMath "$$ x $$"',
      'BlockMathMark "$$"',
      'MathText " x "',
      'BlockMathMark "$$"',
    ]);
  });
  it('closes on a line that ends with $$', () => {
    expect(nodes('$$\na\nb $$\nc', ['BlockMath'])).toEqual(['BlockMath "$$\na\nb $$"']);
  });
  it('runs to the end of the note when unclosed', () => {
    expect(nodes('$$\na\nb', ['BlockMath'])).toEqual(['BlockMath "$$\na\nb"']);
  });
  it('ends a paragraph', () => {
    expect(nodes('text\n$$\nx\n$$', ['Paragraph', 'BlockMath'])).toEqual([
      'Paragraph "text"',
      'BlockMath "$$\nx\n$$"',
    ]);
  });
  it('is not read inside a code block', () => {
    expect(nodes('```\n$$\nx\n$$\n```', ['BlockMath'])).toEqual([]);
  });
});

describe('front matter', () => {
  const names = ['FrontMatter', 'FrontMatterMark', 'FrontMatterText'];
  it('reads YAML between --- lines at the top', () => {
    const text = '---\ntitle: x\ntags: [a]\n---\n# Heading';
    expect(nodes(text, names)).toEqual([
      'FrontMatter "---\ntitle: x\ntags: [a]\n---"',
      'FrontMatterMark "---"',
      'FrontMatterText "title: x\ntags: [a]"',
      'FrontMatterMark "---"',
    ]);
    expect(nodes(text, ['ATXHeading1', 'SetextHeading2'])).toEqual(['ATXHeading1 "# Heading"']);
  });
  it('closes with ... too', () => {
    expect(nodes('---\na: 1\n...\n', ['FrontMatter'])).toEqual(['FrontMatter "---\na: 1\n..."']);
  });
  it('is only read on the first line', () => {
    expect(nodes('text\n\n---\na: 1\n---', ['FrontMatter'])).toEqual([]);
    expect(nodes('\n---\na: 1\n---', ['FrontMatter'])).toEqual([]);
  });
  it('runs to the end of the note when unclosed', () => {
    expect(nodes('---\na: 1\nb: 2', ['FrontMatter'])).toEqual(['FrontMatter "---\na: 1\nb: 2"']);
  });
  it('reads an empty block', () => {
    expect(nodes('---\n---\nx', names)).toEqual([
      'FrontMatter "---\n---"',
      'FrontMatterMark "---"',
      'FrontMatterMark "---"',
    ]);
  });
});

describe('colour span (PLAN 4.14)', () => {
  const names = ['ColorSpan', 'ColorTag', 'StrongEmphasis', 'HTMLTag'];
  it('reads the stored form, with Markdown inside', () => {
    expect(nodes('a <span style="color:#dc322f">b **c**</span> d', names)).toEqual([
      'ColorSpan "<span style="color:#dc322f">b **c**</span>"',
      'ColorTag "<span style="color:#dc322f">"',
      'StrongEmphasis "**c**"',
      'ColorTag "</span>"',
    ]);
  });
  it('allows spaces around the value and a trailing semicolon', () => {
    expect(nodes('<span style="color: #DC322F;">x</span>', ['ColorSpan'])).toHaveLength(1);
  });
  it('rejects every other shape, which stays HTML source', () => {
    for (const text of [
      '<span style="color:#dc322f;font-weight:bold">x</span>',
      '<span style="color:red">x</span>',
      '<span style="color:#d32">x</span>',
      '<span style="color:#dc322f">x',
      "<span style='color:#dc322f'>x</span>",
      '<span class="a" style="color:#dc322f">x</span>',
      '<span style="background:#dc322f">x</span>',
    ]) {
      expect(nodes(text, ['ColorSpan']), text).toEqual([]);
    }
  });
  it('rejects nested spans, outer and inner', () => {
    const text = '<span style="color:#dc322f">a <span style="color:#268bd2">b</span> c</span>';
    expect(nodes(text, ['ColorSpan'])).toEqual([]);
  });
  it('reads two spans side by side', () => {
    expect(
      nodes('<span style="color:#dc322f">a</span> <span style="color:#268bd2">b</span>', [
        'ColorSpan',
      ]),
    ).toHaveLength(2);
  });
  it('gives the colour of an opening tag', () => {
    expect(colorOfTag('<span style="color:#DC322F">')).toBe('#dc322f');
    expect(colorOfTag('<span style="color:red">')).toBeNull();
  });
});

describe('footnotes', () => {
  it('reads references', () => {
    expect(nodes('text[^1] and [^note].', ['FootnoteReference', 'Link'])).toEqual([
      'FootnoteReference "[^1]"',
      'FootnoteReference "[^note]"',
    ]);
  });
  it('reads definitions, with Markdown in their text', () => {
    expect(
      nodes('[^1]: some **text** here\n', [
        'FootnoteDefinition',
        'FootnoteLabel',
        'StrongEmphasis',
        'LinkReference',
      ]),
    ).toEqual([
      'FootnoteDefinition "[^1]: some **text** here"',
      'FootnoteLabel "[^1]:"',
      'StrongEmphasis "**text**"',
    ]);
  });
  it('leaves link references alone', () => {
    expect(nodes('[a]: https://x.org\n', ['LinkReference', 'FootnoteDefinition'])).toEqual([
      'LinkReference "[a]: https://x.org"',
    ]);
  });
});

describe('the base syntax (PLAN 6.1)', () => {
  it('has GFM tables, tasks, strikethrough and bare URLs', () => {
    expect(
      nodes('- [ ] a ~~b~~ https://x.org\n\n| a |\n| - |\n| 1 |', [
        'Task',
        'Strikethrough',
        'URL',
        'Table',
      ]),
    ).toEqual([
      'Task "[ ] a ~~b~~ https://x.org"',
      'Strikethrough "~~b~~"',
      'URL "https://x.org"',
      'Table "| a |\n| - |\n| 1 |"',
    ]);
  });
  it('has no subscript, superscript or emoji', () => {
    expect(nodes('~a~ ^b^ :smile:', ['Subscript', 'Superscript', 'Emoji'])).toEqual([]);
  });
  it('reads wikilinks, tags and comments as no special syntax (PLAN 2, non-goals)', () => {
    // Lezer reads any `[label]` as a shortcut link, defined or not; with no URL and no
    // definition, the decoration builder leaves it as text.
    expect(nodes('[[note]] #tag %%c%%', ['Link', 'URL', 'LinkLabel', 'ATXHeading1'])).toEqual([
      'Link "[note]"',
    ]);
  });
});
