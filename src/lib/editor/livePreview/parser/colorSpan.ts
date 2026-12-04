/**
 * The colour span (PLAN 4.14): `<span style="color:#dc322f">text</span>`, the one piece of HTML a
 * note may hold. Only this shape is recognised: a `span` with a double-quoted `style` that holds a
 * single `color` property with a six-digit hex value (spaces around the value and one trailing `;`
 * are allowed). The text inside is parsed as Markdown, so colour combines with bold and the rest.
 *
 * Rejected, and left to the HTML parser as dim source: any other attribute or property, a named
 * or three-digit colour, a span with no `</span>` later in the same inline text (the paragraph,
 * heading or table cell; a soft line break inside a paragraph is allowed), and nested spans (both
 * the outer and the inner one). The print renderer applies the same rules
 * (`print/renderHtml.ts`), and the parity list holds both to them.
 *
 * Nodes: `ColorSpan` (children `ColorTag` for the opening and closing tags, then the inline
 * content). `buildInline.ts` draws the colour and hides the tags.
 *
 * Talks to: `@lezer/markdown` (the extension API).
 */

import { tags } from '@lezer/highlight';
import type { MarkdownConfig } from '@lezer/markdown';

/** The `<` character. */
const LESS_THAN = 60;

/** The opening tag, anchored with the sticky flag at the parse position. */
const OPEN_TAG = /<span style="\s*color\s*:\s*#([0-9a-fA-F]{6})\s*;?\s*">/y;
/** The closing tag. */
const CLOSE_TAG = '</span>';
/** Any opening span tag, to detect nesting. */
const ANY_SPAN_OPEN = /<span[\s>]/i;

/**
 * Reads the colour out of an opening tag.
 *
 * @param tag - The opening tag's text, as the parser matched it.
 * @returns The colour as `#rrggbb` in lower case, or null if the tag is not a colour span's.
 */
export function colorOfTag(tag: string): string | null {
  OPEN_TAG.lastIndex = 0;
  const match = OPEN_TAG.exec(tag);
  return match === null ? null : `#${(match[1] ?? '').toLowerCase()}`;
}

/** The colour span extension for the Markdown parser. */
export const ColorSpan: MarkdownConfig = {
  defineNodes: [{ name: 'ColorSpan' }, { name: 'ColorTag', style: tags.processingInstruction }],
  parseInline: [
    {
      name: 'ColorSpan',
      parse(cx, next, pos) {
        if (next !== LESS_THAN) return -1;
        const text = cx.slice(pos, cx.end);
        OPEN_TAG.lastIndex = 0;
        const open = OPEN_TAG.exec(text);
        if (open === null) return -1;
        // Nested inside another span: an unclosed `<span` earlier in this inline section.
        const before = cx.slice(cx.offset, pos);
        if (before.lastIndexOf('<span') > before.lastIndexOf(CLOSE_TAG)) return -1;
        const close = text.indexOf(CLOSE_TAG, open[0].length);
        if (close < 0) return -1;
        // A span inside this one: reject both.
        if (ANY_SPAN_OPEN.test(text.slice(open[0].length, close))) return -1;
        const contentFrom = pos + open[0].length;
        const contentTo = pos + close;
        const end = contentTo + CLOSE_TAG.length;
        return cx.addElement(
          cx.elt('ColorSpan', pos, end, [
            cx.elt('ColorTag', pos, contentFrom),
            ...cx.parser.parseInline(cx.slice(contentFrom, contentTo), contentFrom),
            cx.elt('ColorTag', contentTo, end),
          ]),
        );
      },
      before: 'HTMLTag',
    },
  ],
};
