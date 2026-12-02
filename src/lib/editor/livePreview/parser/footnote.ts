/**
 * Footnotes (PLAN 4.2): references `[^label]` anywhere in inline text, and definitions
 * `[^label]: text` at the start of a paragraph. `@lezer/markdown` has no footnote syntax: without
 * this, a reference reads as a shortcut link and a definition as a link reference definition.
 *
 * Nodes: `FootnoteReference`; `FootnoteDefinition` (children `FootnoteLabel`, which covers
 * `[^label]:`, then the inline content).
 *
 * Talks to: `@lezer/markdown` (the extension API).
 */

import { tags } from '@lezer/highlight';
import type { BlockContext, LeafBlock, LeafBlockParser, MarkdownConfig } from '@lezer/markdown';

/** A reference at the start of a string: `[^` then a label with no space or bracket, then `]`. */
const REFERENCE = /^\[\^[^\s[\]^]+\]/;
/** A definition at the start of a paragraph. */
const DEFINITION = /^\[\^[^\s[\]^]+\]:/;
/** The `[` character. */
const OPEN_BRACKET = 91;
/** The `^` character. */
const CARET = 94;

/** Takes over a paragraph that starts with a footnote definition. */
class DefinitionParser implements LeafBlockParser {
  /** Keeps reading lines; the paragraph's usual end ends the definition. */
  nextLine(): boolean {
    return false;
  }

  /** Emits the definition node with its label and parsed text. */
  finish(cx: BlockContext, leaf: LeafBlock): boolean {
    const label = DEFINITION.exec(leaf.content);
    if (label === null) return false;
    const labelTo = leaf.start + label[0].length;
    cx.addLeafElement(
      leaf,
      cx.elt('FootnoteDefinition', leaf.start, leaf.start + leaf.content.length, [
        cx.elt('FootnoteLabel', leaf.start, labelTo),
        ...cx.parser.parseInline(leaf.content.slice(label[0].length), labelTo),
      ]),
    );
    return true;
  }
}

/** The footnote extension for the Markdown parser. */
export const Footnote: MarkdownConfig = {
  defineNodes: [
    { name: 'FootnoteReference', style: tags.labelName },
    { name: 'FootnoteDefinition', block: true },
    { name: 'FootnoteLabel', style: tags.labelName },
  ],
  parseBlock: [
    {
      name: 'FootnoteDefinition',
      leaf: (_cx, leaf) => (DEFINITION.test(leaf.content) ? new DefinitionParser() : null),
      before: 'LinkReference',
    },
  ],
  parseInline: [
    {
      name: 'FootnoteReference',
      parse(cx, next, pos) {
        if (next !== OPEN_BRACKET || cx.char(pos + 1) !== CARET) return -1;
        const match = REFERENCE.exec(cx.slice(pos, cx.end));
        if (match === null) return -1;
        return cx.addElement(cx.elt('FootnoteReference', pos, pos + match[0].length));
      },
      before: 'Link',
    },
  ],
};
