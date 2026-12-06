/**
 * The Markdown language of the editor (PLAN 6.1): CodeMirror's CommonMark language, reconfigured
 * with Tamanduá's syntax (`livePreview/parser/`), the list-continuing keymap, and pasting a URL over
 * a selection as a link (PLAN 4.2).
 *
 * `markdown()` from `@codemirror/lang-markdown` is not used: it brings `@codemirror/lang-html` and
 * its HTML, CSS and JavaScript grammars, which notes never need (they never render HTML) and which
 * weighed about a fifth of the first-screen JavaScript (DECISIONS, M1 decision 20). The language is
 * built here from the same pieces instead. Code blocks are parsed in their language, loaded on
 * demand (`codeLanguages.ts`).
 *
 * Talks to: `@codemirror/lang-markdown`, `@codemirror/language`, `livePreview/parser/index.ts`,
 * `codeLanguages.ts`.
 */

import {
  commonmarkLanguage,
  deleteMarkupBackward,
  pasteURLAsLink,
} from '@codemirror/lang-markdown';
import { Language, LanguageSupport } from '@codemirror/language';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { MarkdownParser, parseCode } from '@lezer/markdown';
import { codeParser } from './codeLanguages.ts';
import { TAMANDUA_EXTENSIONS } from './livePreview/parser/index.ts';

/**
 * The parser of CodeMirror's CommonMark language, which carries its folding and language-data
 * props, with Tamanduá's extensions added.
 */
function editorParser(): MarkdownParser {
  const base = commonmarkLanguage.parser;
  if (!(base instanceof MarkdownParser))
    throw new Error('commonmarkLanguage has no Markdown parser');
  // No HTML parser: raw HTML is dim text, never highlighted as HTML (M4, decision 1).
  return base.configure([TAMANDUA_EXTENSIONS, parseCode({ codeParser })]);
}

/**
 * Tamanduá's Markdown language, shared by every editor. Its data facet is the CommonMark
 * language's, so commands of `@codemirror/lang-markdown` that ask "is Markdown active here?"
 * (pasting a URL as a link) recognise it.
 */
export const tamanduaMarkdown = new Language(
  commonmarkLanguage.data,
  editorParser(),
  [],
  'markdown',
);

/**
 * The language with its editing support: Backspace removes list and quote markup; a URL pasted
 * over a selection makes a link (PLAN 4.2, "Typing behaviour"). Enter is bound in
 * `editor/typing.ts`, which wraps lang-markdown's command.
 *
 * @returns The language support extension.
 */
export function markdownSupport(): LanguageSupport {
  return new LanguageSupport(tamanduaMarkdown, [
    pasteURLAsLink,
    Prec.high(keymap.of([{ key: 'Backspace', run: deleteMarkupBackward }])),
  ]);
}

/**
 * The language alone, for read-only views (the History view), which need no keymap.
 *
 * @returns The language support extension.
 */
export function markdownReadOnly(): LanguageSupport {
  return new LanguageSupport(tamanduaMarkdown);
}

/**
 * Block syntax that a table cell cannot hold: a cell's editor reads its text as inline Markdown
 * only, so a cell that starts with `-`, `#` or `>` is not drawn as a list, a heading or a quote
 * while it is edited (M10e gate, `livePreview/tableEditing.ts`).
 */
const CELL_BLOCKS = [
  'FootnoteDefinition',
  'LinkReference',
  'IndentedCode',
  'BlockMath',
  'FencedCode',
  'Blockquote',
  'FrontMatter',
  'HorizontalRule',
  'BulletList',
  'OrderedList',
  'ATXHeading',
  'HTMLBlock',
  'Table',
  'SetextHeading',
];

/** Tamanduá's Markdown with its inline syntax only, for the text of one table cell. */
const cellMarkdown = new Language(
  commonmarkLanguage.data,
  editorParser().configure({ remove: CELL_BLOCKS }),
  [],
  'markdown',
);

/**
 * The language of a table cell's editor: inline Markdown only (M10e gate).
 *
 * @returns The language support.
 */
export function cellMarkdownSupport(): LanguageSupport {
  return new LanguageSupport(cellMarkdown);
}
