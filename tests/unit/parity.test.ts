/**
 * The parity list (PLAN 4.11, "Parity"): every case in `tests/fixtures/parity/` is read by the
 * editor's parser (`@lezer/markdown` with Tamanduá's extensions) and by the print renderer
 * (markdown-it with Tamanduá's rules), and both readings must equal the expected reading stored
 * beside the case. So the PDF cannot drift from the screen.
 *
 * A reading lists, block by block, the runs of text and their styles: `bold`, `italic`, `strike`,
 * `highlight`, `code`, `link`, `math`, `color:#rrggbb`, `mark:#rrggbb`, `footnote`, `image`, or
 * `plain`; and the
 * blocks drawn whole: `math-block`, `code-block`, `front-matter`, `rule`, and the markers
 * `task`, `task-done` and `footnote-def`, and a callout's `callout:<family>` with its
 * `callout-title` (PLAN 4.17). Markers are dropped, white space is collapsed, and blocks
 * are separated by a blank line. See `tests/fixtures/parity/README.md`.
 *
 * The guide note "Writing in Markdown" (`src/lib/vault/guides/`) is read the same way, against
 * `guide-writing-in-markdown.reading`, so every element it shows reads alike on screen and on paper.
 *
 * Talks to: `src/lib/editor/livePreview/parser/`, `src/lib/print/renderHtml.ts`,
 * `src/lib/editor/linkOpening.ts` (link labels), the fixtures, the guide.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SyntaxNode } from '@lezer/common';
import type { Token } from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { normalizeLabel } from '../../src/lib/editor/linkOpening.ts';
import { Text } from '@codemirror/state';
import { detectCallout } from '../../src/lib/editor/livePreview/callouts.ts';
import { colorOfTag } from '../../src/lib/editor/livePreview/parser/colorSpan.ts';
import { backgroundOfTag } from '../../src/lib/editor/livePreview/parser/markSpan.ts';
import { tamanduaParser } from '../../src/lib/editor/livePreview/parser/index.ts';
import { blockMathTex } from '../../src/lib/editor/livePreview/parser/math.ts';
import { createMarkdown, splitFrontMatter } from '../../src/lib/print/renderHtml.ts';

const DIR = join(import.meta.dirname, '..', 'fixtures', 'parity');

/** One run of text and its styles. */
interface Run {
  styles: string[];
  text: string;
}

/** Collects runs, block by block, and writes them as a reading. */
class Reading {
  private readonly blocks: Run[][] = [];
  private current: Run[] | null = null;

  /** Starts a block; runs go to it until the next. */
  block(): void {
    this.current = [];
    this.blocks.push(this.current);
  }

  /** Adds a run of text with its styles. */
  run(styles: readonly string[], text: string): void {
    if (this.current === null) this.block();
    this.current?.push({ styles: [...styles].sort(), text });
  }

  /** Adds a whole block of one kind (`math-block`, `rule`…). */
  whole(kind: string, text: string): void {
    this.block();
    this.run([kind], text);
    this.current = null;
  }

  /** The reading: runs merged and white space collapsed, empty blocks dropped. */
  toString(): string {
    const out: string[] = [];
    for (const block of this.blocks) {
      const merged: Run[] = [];
      for (const run of block) {
        const last = merged[merged.length - 1];
        if (last !== undefined && last.styles.join('+') === run.styles.join('+')) {
          last.text += run.text;
        } else {
          merged.push({ styles: run.styles, text: run.text });
        }
      }
      for (const run of merged) run.text = run.text.replace(/\s+/g, ' ');
      const first = merged[0];
      if (first !== undefined) first.text = first.text.trimStart();
      const last = merged[merged.length - 1];
      if (last !== undefined) last.text = last.text.trimEnd();
      const lines = merged
        .map((r) => ({
          styles: r.styles.length === 0 ? 'plain' : r.styles.join('+'),
          text:
            r.styles.includes('code') || r.styles.some((s) => s.endsWith('block'))
              ? r.text.trim()
              : r.text,
        }))
        .filter((r) => r.text !== '' || /^(task|task-done|rule|callout:[a-z]+)$/.test(r.styles))
        .map((r) => `${r.styles} | ${r.text}`.trimEnd());
      if (lines.length > 0) out.push(lines.join('\n'));
    }
    return `${out.join('\n\n')}\n`;
  }
}

/** Container nodes the editor reader walks through. */
const CONTAINERS = new Set([
  'Document',
  'Blockquote',
  'BulletList',
  'OrderedList',
  'ListItem',
  'Table',
  'TableHeader',
  'TableRow',
]);

/** Inline styles by node name. */
const STYLE: Readonly<Record<string, string>> = {
  Emphasis: 'italic',
  StrongEmphasis: 'bold',
  Strikethrough: 'strike',
  Highlight: 'highlight',
};

/** Syntax that is never text: markers and link parts. */
const MARKS = new Set([
  'EmphasisMark',
  'StrikethroughMark',
  'HighlightMark',
  'CodeMark',
  'HeaderMark',
  'QuoteMark',
  'ListMark',
  'LinkMark',
  'LinkLabel',
  'LinkTitle',
  'ColorTag',
  'MarkTag',
  'InlineMathMark',
  'TableDelimiter',
]);

/** The editor's reading of a note: its syntax tree walked as live preview draws it. */
function editorReading(text: string): string {
  const tree = tamanduaParser.parse(text);
  const slice = (from: number, to: number): string => text.slice(from, to);
  const doc = Text.of(text.split('\n'));
  const defined = new Set<string>();
  tree.iterate({
    enter: (ref) => {
      if (ref.name !== 'LinkReference') return undefined;
      const label = ref.node.getChild('LinkLabel');
      if (label !== null) defined.add(normalizeLabel(slice(label.from + 1, label.to - 1)));
      return false;
    },
  });
  const reading = new Reading();

  const inline = (node: SyntaxNode, from: number, to: number, styles: string[]): void => {
    let at = from;
    for (let child = node.firstChild; child !== null; child = child.nextSibling) {
      if (child.to <= from || child.from >= to) continue;
      if (child.from > at) reading.run(styles, slice(at, child.from));
      at = Math.max(at, child.to);
      const name = child.name;
      const style = STYLE[name];
      if (style !== undefined) {
        inline(child, child.from, child.to, [...styles, style]);
      } else if (MARKS.has(name)) {
        // Not text.
      } else if (name === 'InlineCode') {
        const marks = child.getChildren('CodeMark');
        reading.run(
          [...styles, 'code'],
          slice(marks[0]?.to ?? child.from, marks[1]?.from ?? child.to),
        );
      } else if (name === 'InlineMath') {
        const math = child.getChild('MathText');
        reading.run([...styles, 'math'], math === null ? '' : slice(math.from, math.to));
      } else if (name === 'ColorSpan') {
        const tag = child.getChild('ColorTag');
        const color = tag === null ? null : colorOfTag(slice(tag.from, tag.to));
        inline(child, child.from, child.to, [...styles, `color:${color ?? '?'}`]);
      } else if (name === 'MarkSpan') {
        const tag = child.getChild('MarkTag');
        const mark = tag === null ? null : backgroundOfTag(slice(tag.from, tag.to));
        inline(child, child.from, child.to, [...styles, `mark:${mark ?? '?'}`]);
      } else if (name === 'Link') {
        const marks = child.getChildren('LinkMark');
        const url = child.getChild('URL');
        const label = child.getChild('LinkLabel');
        const textFrom = marks[0]?.to ?? child.from;
        const textTo = marks[1]?.from ?? child.to;
        const ref =
          label === null
            ? slice(textFrom, textTo)
            : slice(label.from + 1, label.to - 1) || slice(textFrom, textTo);
        if (url !== null || defined.has(normalizeLabel(ref))) {
          inline(child, textFrom, textTo, [...styles, 'link']);
        } else {
          // An undefined reference is text, brackets included.
          reading.run(styles, slice(child.from, textFrom));
          inline(child, textFrom, textTo, styles);
          reading.run(styles, slice(textTo, child.to));
        }
      } else if (name === 'Image') {
        const marks = child.getChildren('LinkMark');
        reading.run(
          [...styles, 'image'],
          slice(marks[0]?.to ?? child.from, marks[1]?.from ?? child.to),
        );
      } else if (name === 'Autolink') {
        const url = child.getChild('URL');
        reading.run([...styles, 'link'], url === null ? '' : slice(url.from, url.to));
      } else if (name === 'URL') {
        reading.run([...styles, 'link'], slice(child.from, child.to));
      } else if (name === 'Escape') {
        reading.run(styles, slice(child.from + 1, child.to));
      } else if (name === 'HardBreak') {
        reading.run(styles, ' ');
      } else if (name === 'FootnoteReference') {
        reading.run([...styles, 'footnote'], slice(child.from + 2, child.to - 1));
      } else if (name === 'FootnoteLabel') {
        reading.run(['footnote-def'], slice(child.from + 2, child.to - 2));
      } else if (name === 'TaskMarker') {
        reading.run([slice(child.from + 1, child.from + 2) === ' ' ? 'task' : 'task-done'], '');
      } else {
        // HTML tags, comments, entities and anything else: their text, as written.
        if (child.firstChild === null) reading.run(styles, slice(child.from, child.to));
        else inline(child, child.from, child.to, styles);
      }
    }
    if (to > at) reading.run(styles, slice(at, to));
  };

  const block = (node: SyntaxNode): void => {
    const name = node.name;
    const callout = name === 'Blockquote' ? detectCallout(node, doc) : null;
    if (callout !== null) {
      // PLAN 4.17: the family, the title (the type's name when none is written), then
      // the body: the first paragraph's other lines and the quote's other blocks.
      reading.block();
      reading.run([`callout:${callout.header.family}`], '');
      let child = node.firstChild;
      while (child !== null && child.name === 'QuoteMark') child = child.nextSibling;
      if (child === null) return;
      if (callout.titleFrom < callout.titleTo) {
        inline(child, callout.titleFrom, callout.titleTo, ['callout-title']);
      } else {
        reading.run(['callout-title'], callout.header.shownTitle);
      }
      const lineEnd = text.indexOf('\n', callout.markerFrom);
      if (lineEnd >= 0 && lineEnd < child.to) {
        reading.block();
        inline(child, lineEnd, child.to, []);
      }
      for (let next = child.nextSibling; next !== null; next = next.nextSibling) block(next);
      return;
    }
    if (CONTAINERS.has(name)) {
      for (let child = node.firstChild; child !== null; child = child.nextSibling) block(child);
    } else if (name === 'FrontMatter') {
      const yaml = node.getChild('FrontMatterText');
      reading.whole('front-matter', yaml === null ? '' : slice(yaml.from, yaml.to));
    } else if (name === 'FencedCode' || name === 'CodeBlock') {
      const code = node
        .getChildren('CodeText')
        .map((c) => slice(c.from, c.to))
        .join('\n');
      reading.whole('code-block', code);
    } else if (name === 'BlockMath') {
      const math = node.getChild('MathText');
      let quoted = false;
      for (let p = node.parent; p !== null; p = p.parent) quoted ||= p.name === 'Blockquote';
      // What the editor gives KaTeX (`blocks.ts`).
      const tex = math === null ? '' : blockMathTex(slice(math.from, math.to), quoted);
      reading.whole('math-block', tex);
    } else if (name === 'HorizontalRule') {
      reading.whole('rule', '');
    } else if (name === 'LinkReference' || MARKS.has(name)) {
      // Not printed.
    } else {
      // A paragraph, a heading, a table cell, a task, a footnote definition: inline text.
      reading.block();
      inline(node, node.from, node.to, []);
    }
  };
  block(tree.topNode);
  return reading.toString();
}

/** Inline styles by markdown-it token type, for `_open` tokens. */
const TOKEN_STYLE: Readonly<Record<string, string>> = {
  em: 'italic',
  strong: 'bold',
  s: 'strike',
  mark: 'highlight',
  link: 'link',
};

/** The print renderer's reading of a note: markdown-it's tokens. */
function printReading(text: string): string {
  const { frontMatter, body } = splitFrontMatter(text);
  const reading = new Reading();
  if (frontMatter !== null) reading.whole('front-matter', frontMatter);
  const inline = (children: readonly Token[], base: readonly string[] = []): void => {
    const styles: string[] = [...base];
    for (const token of children) {
      const type = token.type;
      const open = /^(.*)_open$/.exec(type)?.[1];
      const close = /^(.*)_close$/.exec(type)?.[1];
      if (open === 'color') styles.push(`color:${String((token.meta as { color: string }).color)}`);
      else if (open === 'mark_span') {
        styles.push(`mark:${String((token.meta as { background: string }).background)}`);
      } else if (open !== undefined && TOKEN_STYLE[open] !== undefined)
        styles.push(TOKEN_STYLE[open]);
      else if (close !== undefined) styles.pop();
      else if (type === 'text' || type === 'html_inline') reading.run(styles, token.content);
      else if (type === 'softbreak' || type === 'hardbreak') reading.run(styles, ' ');
      else if (type === 'code_inline') reading.run([...styles, 'code'], token.content);
      else if (type === 'math_inline') reading.run([...styles, 'math'], token.content);
      else if (type === 'footnote_ref') reading.run([...styles, 'footnote'], token.content);
      else if (type === 'image') reading.run([...styles, 'image'], token.content);
      else throw new Error(`unread token ${type}`);
    }
  };
  let inTitle = false;
  for (const token of createMarkdown(null).parse(body, {})) {
    switch (token.type) {
      case 'callout_open':
        reading.block();
        reading.run([`callout:${String((token.meta as { family: string }).family)}`], '');
        break;
      case 'callout_title_open':
        inTitle = true;
        break;
      case 'callout_title_close':
        inTitle = false;
        break;
      case 'paragraph_open':
      case 'heading_open':
      case 'th_open':
      case 'td_open': {
        reading.block();
        const meta = token.meta as { footnote?: string; task?: boolean } | null;
        if (meta?.footnote !== undefined) reading.run(['footnote-def'], meta.footnote);
        if (meta?.task !== undefined) reading.run([meta.task ? 'task-done' : 'task'], '');
        break;
      }
      case 'inline':
        inline(token.children ?? [], inTitle ? ['callout-title'] : []);
        break;
      case 'fence':
      case 'code_block':
        reading.whole('code-block', token.content);
        break;
      case 'math_block':
        reading.whole('math-block', token.content);
        break;
      case 'hr':
        reading.whole('rule', '');
        break;
      default:
        break;
    }
  }
  return reading.toString();
}

/** The guide note "Writing in Markdown", a case of its own (PLAN 7, M11); its reading is here. */
const GUIDE = {
  note: join(
    import.meta.dirname,
    '..',
    '..',
    'src',
    'lib',
    'vault',
    'guides',
    'writing-in-markdown.md',
  ),
  reading: join(DIR, 'guide-writing-in-markdown.reading'),
};

describe('the parity list (PLAN 4.11)', () => {
  const cases = readdirSync(DIR).filter((f) => f.endsWith('.md') && f !== 'README.md');
  it('has cases', () => {
    expect(cases.length).toBeGreaterThan(15);
  });
  const all = [
    ...cases.map((file) => ({
      file,
      notePath: join(DIR, file),
      expectedPath: join(DIR, file.replace(/\.md$/, '.reading')),
    })),
    { file: 'guide: Writing in Markdown', notePath: GUIDE.note, expectedPath: GUIDE.reading },
  ];
  for (const { file, notePath, expectedPath } of all) {
    const note = readFileSync(notePath, 'utf8');
    if (process.env.UPDATE_PARITY === '1' || !existsSync(expectedPath)) {
      writeFileSync(expectedPath, editorReading(note));
    }
    const expected = readFileSync(expectedPath, 'utf8');
    it(`${file}: the editor's parser`, () => {
      expect(editorReading(note)).toBe(expected);
    });
    it(`${file}: the print renderer`, () => {
      expect(printReading(note)).toBe(expected);
    });
  }
});
