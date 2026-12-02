/**
 * The CommonMark flanking test for two-character inline delimiters such as `==` (PLAN 6.1). The
 * same rule GFM's `~~` strikethrough uses in `@lezer/markdown`, which does not export it.
 *
 * Talks to: `@lezer/markdown`'s inline context only.
 */

import type { InlineContext } from '@lezer/markdown';

/** Unicode punctuation and symbols, as `@lezer/markdown` defines them. */
const PUNCTUATION = /[\p{S}\p{P}]/u;

/**
 * Whether a delimiter at `from..to` can open and can close a span, by the flanking rules.
 *
 * @param cx - The inline context.
 * @param from - Start of the delimiter.
 * @param to - End of the delimiter.
 * @returns Whether it can open, and whether it can close.
 */
export function flanking(
  cx: InlineContext,
  from: number,
  to: number,
): { open: boolean; close: boolean } {
  const before = cx.slice(from - 1, from);
  const after = cx.slice(to, to + 1);
  const spaceBefore = /\s|^$/.test(before);
  const spaceAfter = /\s|^$/.test(after);
  const punctBefore = PUNCTUATION.test(before);
  const punctAfter = PUNCTUATION.test(after);
  return {
    open: !spaceAfter && (!punctAfter || spaceBefore || punctBefore),
    close: !spaceBefore && (!punctBefore || spaceAfter || punctAfter),
  };
}
