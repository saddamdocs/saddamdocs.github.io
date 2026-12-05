/**
 * The coloured highlight (PLAN-ADDENDUM-1 9.1, DECISIONS A1 item 6):
 * `<mark style="background:#d8e1cd">text</mark>`, the second piece of HTML a note may hold, beside
 * the colour span. Markdown's `==text==` has one colour, gold; Format ▸ Highlight ▸ writes this
 * shape for green, yellow and red. Only this shape is recognised: a `mark` with a double-quoted
 * `style` that holds a single `background` property with a six-digit hex value (spaces around the
 * value and one trailing `;` are allowed). The text inside is parsed as Markdown.
 *
 * Rejected, and left to the HTML parser as dim source, by the colour span's rules: any other
 * attribute or property, a named or three-digit colour, a `<mark>` with no `</mark>` later in the
 * same inline text, and nested marks (both the outer and the inner one). The print renderer applies
 * the same rules (`print/renderHtml.ts`), and the parity list holds both to them.
 *
 * Nodes: `MarkSpan` (children `MarkTag` for the opening and closing tags, then the inline content).
 * `buildInline.ts` draws the background and hides the tags.
 *
 * Talks to: `@lezer/markdown` (the extension API).
 */

import { tags } from '@lezer/highlight';
import type { MarkdownConfig } from '@lezer/markdown';

/** The `<` character. */
const LESS_THAN = 60;

/** The opening tag, anchored with the sticky flag at the parse position. */
const OPEN_TAG = /<mark style="\s*background\s*:\s*#([0-9a-fA-F]{6})\s*;?\s*">/y;
/** The closing tag. */
const CLOSE_TAG = '</mark>';
/** Any opening mark tag, to detect nesting. */
const ANY_MARK_OPEN = /<mark[\s>]/i;

/**
 * Reads the colour out of an opening tag.
 *
 * @param tag - The opening tag's text, as the parser matched it.
 * @returns The colour as `#rrggbb` in lower case, or null if the tag is not a coloured highlight's.
 */
export function backgroundOfTag(tag: string): string | null {
  OPEN_TAG.lastIndex = 0;
  const match = OPEN_TAG.exec(tag);
  return match === null ? null : `#${(match[1] ?? '').toLowerCase()}`;
}

/** The coloured highlight extension for the Markdown parser. */
export const MarkSpan: MarkdownConfig = {
  defineNodes: [{ name: 'MarkSpan' }, { name: 'MarkTag', style: tags.processingInstruction }],
  parseInline: [
    {
      name: 'MarkSpan',
      parse(cx, next, pos) {
        if (next !== LESS_THAN) return -1;
        const text = cx.slice(pos, cx.end);
        OPEN_TAG.lastIndex = 0;
        const open = OPEN_TAG.exec(text);
        if (open === null) return -1;
        // Nested inside another mark: an unclosed `<mark` earlier in this inline section.
        const before = cx.slice(cx.offset, pos);
        if (before.lastIndexOf('<mark') > before.lastIndexOf(CLOSE_TAG)) return -1;
        const close = text.indexOf(CLOSE_TAG, open[0].length);
        if (close < 0) return -1;
        // A mark inside this one: reject both.
        if (ANY_MARK_OPEN.test(text.slice(open[0].length, close))) return -1;
        const contentFrom = pos + open[0].length;
        const contentTo = pos + close;
        const end = contentTo + CLOSE_TAG.length;
        return cx.addElement(
          cx.elt('MarkSpan', pos, end, [
            cx.elt('MarkTag', pos, contentFrom),
            ...cx.parser.parseInline(cx.slice(contentFrom, contentTo), contentFrom),
            cx.elt('MarkTag', contentTo, end),
          ]),
        );
      },
      before: 'HTMLTag',
    },
  ],
};
