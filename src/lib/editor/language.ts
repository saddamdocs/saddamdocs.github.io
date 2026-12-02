/**
 * The Markdown language of the editor (PLAN 6.1): CodeMirror's CommonMark language, reconfigured
 * with Tamanduá's syntax (`livePreview/parser/`), the list-continuing keymap, and pasting a URL over
 * a selection as a link (PLAN 4.2).
 *
 * `markdown()` from `@codemirror/lang-markdown` is not used: it brings `@codemirror/lang-html` and
 * its HTML, CSS and JavaScript grammars, which notes never need (they never render HTML) and which
 * weighed about a fifth of the first-screen JavaScript (DECISIONS, M1 decision 20). The language is
 * built here from the same pieces instead. Code-block languages arrive in M5.
 *
 * Talks to: `@codemirror/lang-markdown`, `@codemirror/language`, `livePreview/parser/index.ts`.
 */

import {
  commonmarkLanguage,
  deleteMarkupBackward,
  insertNewlineContinueMarkup,
  pasteURLAsLink,
} from '@codemirror/lang-markdown';
import { Language, LanguageSupport } from '@codemirror/language';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { MarkdownParser } from '@lezer/markdown';
import { TAMANDUA_EXTENSIONS } from './livePreview/parser/index.ts';

/**
 * The parser of CodeMirror's CommonMark language, which carries its folding and language-data
 * props, with Tamanduá's extensions added.
 */
function editorParser(): MarkdownParser {
  const base = commonmarkLanguage.parser;
  if (!(base instanceof MarkdownParser))
    throw new Error('commonmarkLanguage has no Markdown parser');
  return base.configure(TAMANDUA_EXTENSIONS);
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
 * The language with its editing support: Enter continues lists, tasks and quotes and ends them on
 * an empty item; Backspace removes list and quote markup; a URL pasted over a selection makes a
 * link (PLAN 4.2, "Typing behaviour").
 *
 * @returns The language support extension.
 */
export function markdownSupport(): LanguageSupport {
  return new LanguageSupport(tamanduaMarkdown, [
    pasteURLAsLink,
    Prec.high(
      keymap.of([
        { key: 'Enter', run: insertNewlineContinueMarkup },
        { key: 'Backspace', run: deleteMarkupBackward },
      ]),
    ),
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
