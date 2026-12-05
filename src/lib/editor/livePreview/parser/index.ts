/**
 * The Markdown syntax Tamanduá reads (PLAN 6.1): CommonMark with GFM (tables, task lists,
 * strikethrough, autolinks), without subscript, superscript and emoji, plus the extensions of this
 * folder: highlight, math, front matter, the colour span, the coloured highlight and footnotes.
 *
 * Talks to: `@lezer/markdown` and the extension modules beside this file. Used by
 * `editor/language.ts` and by the parser tests.
 */

import { GFM, parser as commonmark, type MarkdownExtension } from '@lezer/markdown';
import { ColorSpan } from './colorSpan.ts';
import { Footnote } from './footnote.ts';
import { FrontMatter } from './frontMatter.ts';
import { Highlight } from './highlight.ts';
import { MarkSpan } from './markSpan.ts';
import { MathSyntax } from './math.ts';

/** Every extension on top of CommonMark, in the order they are applied. */
export const TAMANDUA_EXTENSIONS: MarkdownExtension = [
  GFM,
  Highlight,
  MathSyntax,
  FrontMatter,
  ColorSpan,
  MarkSpan,
  Footnote,
];

/** The plain parser with Tamanduá's syntax, without CodeMirror's props; for tests and tools. */
export const tamanduaParser = commonmark.configure(TAMANDUA_EXTENSIONS);
