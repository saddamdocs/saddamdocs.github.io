/**
 * `==highlight==` (PLAN 4.2): a two-character delimiter like GFM's `~~`, with the same flanking
 * rules. Produces `Highlight` nodes with `HighlightMark` children for the two markers.
 *
 * Talks to: `@lezer/markdown` (the extension API), `./flanking.ts`.
 */

import { tags } from '@lezer/highlight';
import type { DelimiterType, MarkdownConfig } from '@lezer/markdown';
import { flanking } from './flanking.ts';

/** The `=` character. */
const EQUALS = 61;

/** Delimiter type: matched pairs become a `Highlight` node with `HighlightMark` markers. */
const HIGHLIGHT_DELIMITER: DelimiterType = { resolve: 'Highlight', mark: 'HighlightMark' };

/** The highlight extension for the Markdown parser. */
export const Highlight: MarkdownConfig = {
  defineNodes: [
    { name: 'Highlight', style: { 'Highlight/...': tags.special(tags.content) } },
    { name: 'HighlightMark', style: tags.processingInstruction },
  ],
  parseInline: [
    {
      name: 'Highlight',
      parse(cx, next, pos) {
        // Exactly two: `===` is not a highlight marker.
        if (next !== EQUALS || cx.char(pos + 1) !== EQUALS || cx.char(pos + 2) === EQUALS)
          return -1;
        if (cx.char(pos - 1) === EQUALS) return -1;
        const { open, close } = flanking(cx, pos, pos + 2);
        return cx.addDelimiter(HIGHLIGHT_DELIMITER, pos, pos + 2, open, close);
      },
      after: 'Emphasis',
    },
  ],
};
