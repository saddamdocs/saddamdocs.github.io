/**
 * The match options of search (PLAN 4.7): match case, whole word and regular expression, for the
 * search across all notes. Find in the note (`editor/find.ts`) uses CodeMirror's own search with
 * the same three options; this module follows its rules, so a query finds the same matches in
 * both places (the unit tests compare the two):
 *
 * - Plain text is taken literally: `\n` is a backslash and an `n`, not a line break.
 * - Without "match case", letters match in either case, accented ones included (`AÇÃO`, `ação`).
 *   Accents always count: `acao` does not find `ação`.
 * - "Whole word" keeps a match only where it does not continue a word on either side; a word
 *   character is a letter, a digit or `_` in any script, as in CodeMirror.
 * - A regular expression uses JavaScript's syntax with the `u` and `m` flags: `^` and `$` are the
 *   start and end of a line. A match may cross line breaks (`\s+`). Empty matches are skipped:
 *   they find nothing a person could see.
 *
 * Talks to: nothing. Used by `search/scan.ts` in the search worker.
 */

/** The three options of PLAN 4.7. */
export interface MatchOptions {
  /** Letters must have the same case as in the query. */
  readonly caseSensitive: boolean;
  /** A match may not continue a word on either side. */
  readonly wholeWord: boolean;
  /** The query is a regular expression. */
  readonly regexp: boolean;
}

/** All three off: plain text, any case, anywhere. */
export const DEFAULT_MATCH_OPTIONS: MatchOptions = {
  caseSensitive: false,
  wholeWord: false,
  regexp: false,
};

/** One match: UTF-16 offsets into the text, `from` inclusive, `to` exclusive. */
export interface MatchRange {
  readonly from: number;
  readonly to: number;
}

/** A query ready to run, or why it cannot run. */
export type CompiledQuery =
  /** Nothing typed: nothing to look for. */
  | { readonly kind: 'empty' }
  /** A regular expression the browser cannot read. */
  | { readonly kind: 'invalid' }
  | { readonly kind: 'ok'; readonly find: (text: string) => Generator<MatchRange> };

/** A word character, as CodeMirror's `charCategorizer` sees it. */
const WORD = /[\p{Alphabetic}\p{Number}_]/u;

/** The characters a regular expression treats as syntax; escaping them makes a literal. */
const SYNTAX = /[\\^$.*+?()[\]{}|/]/g;

/**
 * Whether the character ending at `index` is a word character. Works on code points, so a letter
 * outside the Basic Multilingual Plane counts as one character.
 */
function wordBefore(text: string, index: number): boolean {
  if (index <= 0) return false;
  const start = index >= 2 && /[\uDC00-\uDFFF]/.test(text[index - 1] ?? '') ? index - 2 : index - 1;
  return WORD.test(text.slice(start, index));
}

/** Whether the character starting at `index` is a word character. */
function wordAfter(text: string, index: number): boolean {
  const point = text.codePointAt(index);
  return point !== undefined && WORD.test(String.fromCodePoint(point));
}

/**
 * CodeMirror's whole-word rule: each end of the match is at a word's edge, or the match itself
 * starts or ends with something that is not a word character (`(x)` is whole in `f(x)`).
 */
function isWhole(text: string, from: number, to: number): boolean {
  return (
    (!wordBefore(text, from) || !wordAfter(text, from)) &&
    (!wordAfter(text, to) || !wordBefore(text, to))
  );
}

/** The length of the code point at `index`: 2 for a surrogate pair, else 1. */
function step(text: string, index: number): number {
  const point = text.codePointAt(index);
  return point !== undefined && point > 0xffff ? 2 : 1;
}

/**
 * Prepares a query.
 *
 * @param query - What the person typed.
 * @param options - Match case, whole word, regular expression.
 * @returns A finder that lists every match in a text, in order and without overlaps; or `empty`
 *   for an empty query; or `invalid` for a regular expression that does not parse.
 */
export function compileQuery(query: string, options: MatchOptions): CompiledQuery {
  if (query === '') return { kind: 'empty' };
  const source = options.regexp ? query : query.replace(SYNTAX, '\\$&');
  let pattern: RegExp;
  try {
    pattern = new RegExp(source, options.caseSensitive ? 'gmu' : 'gmiu');
  } catch {
    // The browser's own message is in its language and names syntax; the UI shows its own text.
    return { kind: 'invalid' };
  }
  const { wholeWord } = options;
  return {
    kind: 'ok',
    *find(text: string): Generator<MatchRange> {
      // A fresh copy per text, so two scans never share `lastIndex`.
      const re = new RegExp(pattern);
      let found = re.exec(text);
      while (found !== null) {
        const from = found.index;
        const to = from + found[0].length;
        if (from === to || (wholeWord && !isWhole(text, from, to))) {
          // Look again one character further on, as CodeMirror does.
          re.lastIndex = from + step(text, from);
        } else {
          yield { from, to };
        }
        found = re.exec(text);
      }
    },
  };
}
