/**
 * The table of contents of a note (Felipe, at the M10f gate): its headings in order, each with its
 * level and its text as read, without the `#` marks or the inline Markdown around the words. The
 * sidebar draws them, each level indented under the one above (`ui/OutlineView.svelte`).
 *
 * Headings come from the editor's syntax tree, the same that live preview draws from, so a `#` in a
 * code block is no heading and a setext heading (a line of `===` or `---` under text) is one. A
 * long note is parsed to its end for this, within `OUTLINE_PARSE_MS`; past that, the headings
 * parsed so far are given, and the rest follow when the parser catches up.
 *
 * Talks to: `@codemirror/language` and `config.ts`. Pure.
 */

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import { OUTLINE_PARSE_MS } from '../config.ts';

/** One heading of a note. */
export interface Heading {
  /** 1 for `#`, 6 for `######`; a setext heading is 1 (`===`) or 2 (`---`). */
  readonly level: number;
  /** Its text, without the marks. */
  readonly text: string;
  /** Where its line starts in the note. */
  readonly from: number;
}

/** The heading nodes of `@lezer/markdown`, by level. */
const LEVELS: Readonly<Record<string, number>> = {
  ATXHeading1: 1,
  ATXHeading2: 2,
  ATXHeading3: 3,
  ATXHeading4: 4,
  ATXHeading5: 5,
  ATXHeading6: 6,
  SetextHeading1: 1,
  SetextHeading2: 2,
};

/**
 * The headings of a note, in order.
 *
 * @param state - The note's editor state.
 * @returns The headings.
 */
export function headingsOf(state: EditorState): Heading[] {
  const tree = ensureSyntaxTree(state, state.doc.length, OUTLINE_PARSE_MS) ?? syntaxTree(state);
  const headings: Heading[] = [];
  tree.iterate({
    enter: (ref) => {
      const level = LEVELS[ref.name];
      if (level === undefined) return undefined;
      const raw = state.sliceDoc(ref.from, ref.to);
      // A setext heading's text is its lines above the underline.
      const source = ref.name.startsWith('Setext') ? raw.replace(/\n[ \t]*[=-]+[ \t]*$/, '') : raw;
      const text = plainHeading(source);
      if (text !== '') headings.push({ level, text, from: ref.from });
      return false;
    },
  });
  return headings;
}

/**
 * A heading's words without its Markdown: the `#` marks before it and after it, emphasis,
 * highlights, strikethrough, code ticks, links (their text), footnote references, colour spans
 * and coloured highlights.
 *
 * @param source - The heading's source.
 * @returns The plain text, with its spaces collapsed.
 */
export function plainHeading(source: string): string {
  return source
    .replace(/^[ \t]*#{1,6}(?=[ \t]|$)/, '')
    .replace(/[ \t]+#+[ \t]*$/, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[\^[^\]]+\]/g, '')
    .replace(/<\/?(?:span|mark)\b[^>]*>/gi, '')
    .replace(/(\*\*|__|==|~~)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])[*_]([^*_\s][^*_]*?)[*_](?=$|[^\w*])/g, '$1$2')
    .replace(/`+([^`]*)`+/g, '$1')
    .replace(/\\([\\`*_{}[\]()#+\-.!|~=<>])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
