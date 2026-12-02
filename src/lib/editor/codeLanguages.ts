/**
 * Syntax colours inside fenced code blocks (PLAN 4.2 "Code block", 4.9 "Code colours", 6.1
 * "Parser"): the language named after the opening fence is looked up in
 * `@codemirror/language-data` and loaded on first use, as its own chunk. The service worker
 * precaches those chunks, so highlighting works offline.
 *
 * While a language loads, its blocks parse as plain text; CodeMirror parses them again when the
 * load finishes. A language that fails to load (offline before the precache finished) is logged
 * once to the diagnostic log and the block stays plain; the next block that names it tries again.
 *
 * Also holds the code colours as a highlight style, used in both modes. Their values are CSS
 * variables of `settings/themes.ts`.
 *
 * Talks to: `@codemirror/language`, `@codemirror/language-data`, `@lezer/highlight`.
 */

import { HighlightStyle, LanguageDescription, ParseContext } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import type { Parser } from '@lezer/common';
import { tags } from '@lezer/highlight';

/** The languages whose load failed this session, reported once each. */
const reported = new Set<string>();

/** Where a failed load is reported: the console until the app connects the diagnostic log. */
let report: (language: string, errorName: string) => void = (language, errorName) => {
  console.warn('Tamanduá code-language-load-failed', language, errorName);
};

/**
 * Sends failed language loads to the diagnostic log (PLAN 5.9 rule 7). The session calls it once
 * the database is open.
 *
 * @param sink - Receives the language's name and the error's name; never note text.
 * @returns Nothing.
 */
export function reportLanguageFailures(sink: (language: string, errorName: string) => void): void {
  report = sink;
}

/**
 * Finds the parser for a code block's info string (the text after the opening fence): its first
 * word, matched against the names and aliases of `@codemirror/language-data`.
 *
 * @param info - The info string, possibly empty.
 * @returns A parser; one that skips the block while the language loads; or null for no language.
 */
export function codeParser(info: string): Parser | null {
  const name = /\S*/.exec(info)?.[0] ?? '';
  if (name === '') return null;
  const found = LanguageDescription.matchLanguageName(languages, name, true);
  if (found === null) return null;
  if (found.support !== undefined) return found.support.language.parser;
  const loading = found.load().catch((error: unknown) => {
    if (!reported.has(found.name)) {
      reported.add(found.name);
      // Only the language's name and the error's kind: never note text (PLAN 10).
      report(found.name, error instanceof Error ? error.name : '');
    }
  });
  return ParseContext.getSkippingParser(loading);
}

/**
 * The label of a code block (PLAN 4.2: "language label top right"): the info string's first word,
 * as typed.
 *
 * @param info - The info string.
 * @returns The label, or `""` for none.
 */
export function codeLabel(info: string): string {
  const name = /\S*/.exec(info.trim())?.[0] ?? '';
  return name;
}

/**
 * The code colours of PLAN 4.9, by highlight tag. Tags that Markdown itself uses (headings, links,
 * labels) are left out, so the note's own text is not coloured as code.
 */
export const codeHighlight = HighlightStyle.define([
  {
    tag: [
      tags.keyword,
      tags.controlKeyword,
      tags.definitionKeyword,
      tags.moduleKeyword,
      tags.operatorKeyword,
      tags.modifier,
      tags.tagName,
    ],
    color: 'var(--code-keyword)',
    fontWeight: 'var(--code-keyword-weight)',
  },
  {
    tag: [
      tags.string,
      tags.special(tags.string),
      tags.regexp,
      tags.number,
      tags.integer,
      tags.float,
      tags.bool,
      tags.atom,
      tags.null,
    ],
    color: 'var(--code-string)',
  },
  {
    tag: [
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
      tags.function(tags.definition(tags.variableName)),
      tags.className,
      tags.definition(tags.className),
    ],
    color: 'var(--code-title)',
  },
  {
    tag: [tags.typeName, tags.attributeName, tags.namespace],
    color: 'var(--code-type)',
  },
  {
    tag: [tags.standard(tags.variableName), tags.self, tags.special(tags.variableName)],
    color: 'var(--code-builtin)',
  },
  {
    tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment],
    color: 'var(--text-muted)',
    fontStyle: 'italic',
  },
]);
