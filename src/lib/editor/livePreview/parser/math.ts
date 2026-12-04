/**
 * Math (PLAN 4.10): `$...$` inline and `$$...$$` as a block. Only the syntax tree is built here;
 * KaTeX draws the formulas (`widgets/math.ts`). The print renderer reads math by the same rules
 * (`print/renderHtml.ts`), and the parity list holds both to them.
 *
 * Inline rules: a `$` opens only when the next character is not a space, and closes only when the
 * previous character is not a space and the next is not a digit, so "It costs $5 and $10" stays
 * text. `\$` is a literal dollar (the Escape parser takes it first). A formula never contains a
 * backtick, so a code span always wins over a formula that would overlap it ("Math is never parsed
 * inside code"). `$$...$$` inside a paragraph is inline math with two-character markers.
 *
 * Block rule: a line that starts with `$$` (after at most three spaces) opens a block, which runs to
 * the next line ending in `$$`, or, as an unclosed code fence does, to the end of the note or of
 * the list item or quote that holds it.
 * `$$ x $$` on one line is a one-line block.
 *
 * Nodes: `InlineMath` (children `InlineMathMark`, `MathText`), `BlockMath` (children
 * `BlockMathMark`, `MathText`).
 *
 * Talks to: `@lezer/markdown` (the extension API).
 */

import { tags } from '@lezer/highlight';
import type { BlockContext, Element, Line, MarkdownConfig } from '@lezer/markdown';

/** The `$` character. */
const DOLLAR = 36;
/** The backslash. */
const BACKSLASH = 92;
/** The backtick. */
const BACKTICK = 96;

/** Whether a character code is white space (or the end of the text, -1). */
function isSpace(code: number): boolean {
  return code === -1 || code === 32 || code === 9 || code === 10 || code === 13;
}

/** Whether a character code is an ASCII digit. */
function isDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

/** Where a line's `$$` opener starts, or -1: at most three spaces of indent (PLAN 4.10). */
function blockMathStart(line: Line): number {
  if (line.indent - line.baseIndent > 3) return -1;
  if (line.next !== DOLLAR || line.text.charCodeAt(line.pos + 1) !== DOLLAR) return -1;
  return line.pos;
}

/** The position just before a closing `$$` at the end of `text` (spaces allowed after), or -1. */
function closingAtEnd(text: string, from: number): number {
  let end = text.length;
  while (end > from && isSpace(text.charCodeAt(end - 1))) end -= 1;
  if (end - from < 2) return -1;
  if (text.charCodeAt(end - 1) !== DOLLAR || text.charCodeAt(end - 2) !== DOLLAR) return -1;
  if (end - 3 >= from && text.charCodeAt(end - 3) === BACKSLASH) return -1;
  return end - 2;
}

/** Parses a `$$` block starting on the current line (an eager leaf block parser). */
function parseBlockMath(cx: BlockContext, line: Line): boolean {
  const start = blockMathStart(line);
  if (start < 0) return false;
  const from = cx.lineStart + start;
  const children: Element[] = [cx.elt('BlockMathMark', from, from + 2)];
  // One line: `$$ x $$`.
  const sameLine = closingAtEnd(line.text, start + 2);
  if (sameLine >= 0) {
    if (sameLine > start + 2) children.push(cx.elt('MathText', from + 2, cx.lineStart + sameLine));
    children.push(cx.elt('BlockMathMark', cx.lineStart + sameLine, cx.lineStart + sameLine + 2));
    const to = cx.lineStart + sameLine + 2;
    cx.nextLine();
    cx.addElement(cx.elt('BlockMath', from, to, children));
    return true;
  }
  let textFrom = from + 2;
  let to = cx.lineStart + line.text.length;
  while (cx.nextLine()) {
    // The list item or quote that holds the block ended: so does the block, as a fence does.
    // `Line.depth` (how many of the open containers this line continues) is a field of the pinned
    // @lezer/markdown that its types leave out; its own fence parser makes this same check.
    if ((line as Line & { readonly depth: number }).depth < cx.depth) break;
    const close = closingAtEnd(line.text, line.pos);
    if (close >= 0) {
      const closeFrom = cx.lineStart + close;
      if (closeFrom > textFrom) children.push(cx.elt('MathText', textFrom, closeFrom));
      children.push(cx.elt('BlockMathMark', closeFrom, closeFrom + 2));
      to = closeFrom + 2;
      textFrom = -1;
      cx.nextLine();
      break;
    }
    to = cx.lineStart + line.text.length;
  }
  // Unclosed: the block runs to the end of the note.
  if (textFrom >= 0 && to > textFrom) children.push(cx.elt('MathText', textFrom, to));
  cx.addElement(cx.elt('BlockMath', from, to, children));
  return true;
}

/**
 * The TeX of a block formula: its `MathText`, without the quote markers that begin its lines when
 * the block sits in a quote (they are the quote's syntax, not the formula's).
 *
 * @param text - The `MathText` node's text.
 * @param quoted - Whether the block lies inside a quote.
 * @returns The TeX for KaTeX.
 */
export function blockMathTex(text: string, quoted: boolean): string {
  return quoted ? text.replace(/^[ \t]*(?:>[ \t]?)+/gm, '') : text;
}

/** The math extension for the Markdown parser. */
export const MathSyntax: MarkdownConfig = {
  defineNodes: [
    { name: 'InlineMath', style: tags.special(tags.string) },
    { name: 'InlineMathMark', style: tags.processingInstruction },
    { name: 'BlockMath', block: true, style: tags.special(tags.string) },
    { name: 'BlockMathMark', style: tags.processingInstruction },
    { name: 'MathText' },
  ],
  parseBlock: [
    {
      name: 'BlockMath',
      parse: parseBlockMath,
      // A `$$` line ends a paragraph, as a code fence does.
      endLeaf: (_cx, line) => blockMathStart(line) >= 0,
      before: 'FencedCode',
    },
  ],
  parseInline: [
    {
      name: 'InlineMath',
      parse(cx, next, pos) {
        if (next !== DOLLAR) return -1;
        const double = cx.char(pos + 1) === DOLLAR;
        const markLength = double ? 2 : 1;
        const contentFrom = pos + markLength;
        if (!double && isSpace(cx.char(contentFrom))) return -1;
        for (let i = contentFrom; i < cx.end; i += 1) {
          const code = cx.char(i);
          if (code === BACKTICK) return -1;
          if (code === BACKSLASH) {
            i += 1;
            continue;
          }
          if (code !== DOLLAR) continue;
          if (double) {
            if (cx.char(i + 1) !== DOLLAR) continue;
            if (i === contentFrom) return -1;
          } else if (i === contentFrom || isSpace(cx.char(i - 1)) || isDigit(cx.char(i + 1))) {
            continue;
          }
          return cx.addElement(
            cx.elt('InlineMath', pos, i + markLength, [
              cx.elt('InlineMathMark', pos, contentFrom),
              cx.elt('MathText', contentFrom, i),
              cx.elt('InlineMathMark', i, i + markLength),
            ]),
          );
        }
        return -1;
      },
      before: 'Escape',
    },
  ],
};
