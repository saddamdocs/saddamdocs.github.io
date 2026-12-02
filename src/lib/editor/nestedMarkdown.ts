/**
 * What a ```` ```md ```` code block is parsed with. `@codemirror/language-data` loads Markdown by
 * `import('@codemirror/lang-markdown')` and calls `markdown()`; that dynamic import of a module the
 * first screen already uses made the bundler keep all of lang-markdown, with `@codemirror/lang-html`
 * and its grammars (about 85 KB gzipped, M4 decision 1 undone). `vite.config.ts` resolves that one
 * import to this module instead, so a Markdown code block gets Tamanduá's own Markdown language.
 *
 * Talks to: `editor/language.ts`. Imported only through `vite.config.ts` (`markdownWithoutHtml`).
 */

import type { LanguageSupport } from '@codemirror/language';
import { markdownReadOnly } from './language.ts';

/**
 * Stands in for lang-markdown's `markdown()` inside code blocks.
 *
 * @returns Tamanduá's Markdown language, without the editor's keymap.
 */
export function markdown(): LanguageSupport {
  return markdownReadOnly();
}
