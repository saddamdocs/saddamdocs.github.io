/**
 * The print renderer's HTML (PLAN 4.11, 4.14): what reaches the print page. The parity list
 * (`parity.test.ts`) checks how the note is read; these check how it is written out: note HTML
 * printed as text, the colour only as a checked hex value, image placeholders for `print.ts`,
 * KaTeX output and its errors, code colours, front matter, task boxes and footnotes.
 *
 * Talks to: `src/lib/print/renderHtml.ts`, KaTeX.
 */

import katex from 'katex';
import { describe, expect, it } from 'vitest';
import type { Katex } from '../../src/lib/math/katex.ts';
import { renderNote, splitFrontMatter } from '../../src/lib/print/renderHtml.ts';

const KATEX: Katex = katex;

describe('renderNote', () => {
  it('prints note HTML as text, never as markup', () => {
    const html = renderNote('<b>x</b> <script>alert(1)</script>\n\n<div onclick="y">z</div>', null);
    expect(html).not.toMatch(/<(b|script|div)[\s>]/);
    expect(html).toContain('&lt;script&gt;');
  });

  it("starts with the note's name as an escaped h1, before front matter (PLAN-ADDENDUM-1 8.6)", () => {
    expect(renderNote('---\na: 1\n---\nText.', null, 'R&D <notes>')).toBe(
      '<h1 class="note-title">R&amp;D &lt;notes&gt;</h1>\n' +
        '<pre class="front-matter">a: 1</pre>\n<p>Text.</p>\n',
    );
    expect(renderNote('Text.', null)).toBe('<p>Text.</p>\n');
  });

  it('writes the colour span with its checked, lower-case colour only', () => {
    const html = renderNote('A <span style="color: #DC322F;">red</span> word', null);
    expect(html).toBe('<p>A <span style="color:#dc322f">red</span> word</p>\n');
  });

  it('leaves rejected spans as text', () => {
    const html = renderNote('<span style="color:#dc322f" onclick="x">a</span>', null);
    expect(html).not.toContain('<span');
  });

  it('writes images as placeholders that keep the path as written', () => {
    const html = renderNote('![A *cat*](images/my%20cat.png) ![b](<sub dir/ção.png>)', null);
    expect(html).toContain(
      '<span class="print-image" data-path="images/my%20cat.png" data-alt="A cat">',
    );
    expect(html).toContain('data-path="sub dir/ção.png"');
  });

  it('escapes an image path that holds quotes', () => {
    const html = renderNote('![x]("onload=a.png)', null);
    expect(html).toContain('data-path="&quot;onload=a.png"');
  });

  it('draws formulas with KaTeX, and shows a broken one as red source with its error', () => {
    const html = renderNote('Inline $x^2$.\n\n$$\n\\frac{1}{2}\n$$\n\nBroken $\\frac{1$.', KATEX);
    expect(html).toContain('<span class="math"><span class="katex">');
    expect(html).toContain('<div class="math math-block"><span class="katex-display">');
    expect(html).toMatch(
      /<span class="math math-error" title="[^"]*KaTeX parse error[^"]*">\$\\frac\{1\$<\/span>/,
    );
  });

  it('prints formula source when KaTeX is not given', () => {
    expect(renderNote('$x<y$', null)).toBe('<p><span class="math">$x&lt;y$</span></p>\n');
  });

  it('colours code by language with highlight.js, and leaves unknown languages plain', () => {
    const html = renderNote('```js\nconst a = 1;\n```\n\n```nosuch\n<a>\n```', null);
    expect(html).toContain('<span class="hljs-keyword">const</span>');
    expect(html).toContain('<code class="language-nosuch">&lt;a&gt;\n</code>');
  });

  it('prints front matter as a dim block, and not as a heading or a rule', () => {
    const html = renderNote('---\ntitle: <x>\n---\n# Head', null);
    expect(html).toBe('<pre class="front-matter">title: &lt;x&gt;</pre>\n<h1>Head</h1>\n');
  });

  it('draws task boxes and marks done items', () => {
    const html = renderNote('- [ ] a\n- [x] b', null);
    expect(html).toContain(
      '<li class="task-item"><span class="task-box"></span><span class="task-text"> a</span></li>',
    );
    expect(html).toContain(
      '<li class="task-item task-done"><span class="task-box checked"></span><span class="task-text done"> b</span></li>',
    );
  });

  it('keeps a checked item’s own text apart from its nested items (PLAN-ADDENDUM-1 6.3)', () => {
    const html = renderNote('- [x] done **bold**\n  - [ ] open\n  - plain\n- [x] last\n', null);
    expect(html).toContain('<span class="task-text done"> done <strong>bold</strong></span>\n<ul>');
    expect(html).toContain('<span class="task-text"> open</span>');
    expect(html).toContain('<li>plain</li>');
    // A loose list keeps its paragraphs; the span sits inside.
    expect(renderNote('- [x] a\n\n- [ ] b\n', null)).toContain(
      '<p><span class="task-box checked"></span><span class="task-text done"> a</span></p>',
    );
  });

  it('prints footnote references and definitions where they stand', () => {
    const html = renderNote('A[^1].\n\n[^1]: Note.', null);
    expect(html).toContain('A<sup class="footnote-ref">[1]</sup>.');
    expect(html).toContain(
      '<p class="footnote-def"><span class="footnote-label">[1]</span>  Note.</p>',
    );
  });

  it('marks highlights', () => {
    expect(renderNote('==a==', null)).toBe('<p><mark>a</mark></p>\n');
  });

  it('never throws, whatever the text', () => {
    const pieces = [
      '$',
      '$$',
      '==',
      '<span style="color:#123456">',
      '</span>',
      '[^',
      ']:',
      '`',
      '\n',
      '> ',
      '- [ ] ',
      '|',
      '---\n',
      '\\',
    ];
    let seed = 7;
    for (let n = 0; n < 300; n += 1) {
      let text = '';
      for (let k = 0; k < 12; k += 1) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        text += pieces[seed % pieces.length] ?? '';
      }
      expect(() => renderNote(text, KATEX)).not.toThrow();
    }
  });
});

describe('splitFrontMatter', () => {
  it('reads front matter only at the top, closed by --- or ..., or running to the end', () => {
    expect(splitFrontMatter('---\na: 1\n---\nb')).toEqual({ frontMatter: 'a: 1', body: 'b' });
    expect(splitFrontMatter('---\na: 1\n...\nb')).toEqual({ frontMatter: 'a: 1', body: 'b' });
    expect(splitFrontMatter('---\na: 1')).toEqual({ frontMatter: 'a: 1', body: '' });
    expect(splitFrontMatter('x\n---\na\n---')).toEqual({
      frontMatter: null,
      body: 'x\n---\na\n---',
    });
  });
});
