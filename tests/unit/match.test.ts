/**
 * Unit tests for the match options of search (`src/lib/search/match.ts`, PLAN 4.7, 7: "unit tests
 * pass for the match options"): plain text, match case, whole word and regular expressions, and
 * the same matches as CodeMirror's own search, which find in the note uses.
 */

import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { SearchQuery } from '@codemirror/search';
import {
  compileQuery,
  DEFAULT_MATCH_OPTIONS,
  type MatchOptions,
  type MatchRange,
} from '../../src/lib/search/match.ts';

/** Options with some switched on. */
function opts(patch: Partial<MatchOptions> = {}): MatchOptions {
  return { ...DEFAULT_MATCH_OPTIONS, ...patch };
}

/** The matched strings of a query in a text. */
function found(text: string, query: string, patch: Partial<MatchOptions> = {}): string[] {
  const compiled = compileQuery(query, opts(patch));
  if (compiled.kind !== 'ok') throw new Error(`query not ok: ${compiled.kind}`);
  return [...compiled.find(text)].map((m) => text.slice(m.from, m.to));
}

/** The ranges CodeMirror's search finds, with the options find in the note gives it. */
function codeMirrorRanges(text: string, query: string, options: MatchOptions): MatchRange[] {
  const state = EditorState.create({ doc: text });
  const search = new SearchQuery({ search: query, literal: true, ...options });
  const cursor = search.getCursor(state);
  const result: MatchRange[] = [];
  for (let next = cursor.next(); next.done !== true; next = cursor.next()) {
    if (next.value.to > next.value.from) result.push({ from: next.value.from, to: next.value.to });
  }
  return result;
}

describe('plain text', () => {
  it('finds every occurrence, in order, without overlaps', () => {
    expect(found('banana', 'ana')).toEqual(['ana']);
    expect(found('aaaa', 'aa')).toEqual(['aa', 'aa']);
    const compiled = compileQuery('o', DEFAULT_MATCH_OPTIONS);
    if (compiled.kind !== 'ok') throw new Error('not ok');
    expect([...compiled.find('foo bo')]).toEqual([
      { from: 1, to: 2 },
      { from: 2, to: 3 },
      { from: 5, to: 6 },
    ]);
  });

  it('ignores case by default, accented letters included, but never ignores accents', () => {
    expect(found('Ação, AÇÃO e ação', 'ação')).toEqual(['Ação', 'AÇÃO', 'ação']);
    expect(found('Plano de ação', 'acao')).toEqual([]);
  });

  it('takes every character literally, regular expression syntax and backslashes included', () => {
    expect(found('f(x) = a.b*c [1] $5 \\n', '(x)')).toEqual(['(x)']);
    expect(found('a.b and axb', 'a.b')).toEqual(['a.b']);
    expect(found('a*c', '*')).toEqual(['*']);
    expect(found('line\\nnext\nline', '\\n')).toEqual(['\\n']);
    expect(found('path/to/x', '/to/')).toEqual(['/to/']);
  });

  it('finds nothing for an empty query', () => {
    expect(compileQuery('', DEFAULT_MATCH_OPTIONS).kind).toBe('empty');
    expect(compileQuery('', opts({ regexp: true })).kind).toBe('empty');
  });
});

describe('match case', () => {
  it('keeps only matches with the same case', () => {
    expect(found('Ação ação AÇÃO', 'ação', { caseSensitive: true })).toEqual(['ação']);
    expect(found('Note note NOTE', 'Note', { caseSensitive: true })).toEqual(['Note']);
  });
});

describe('whole word', () => {
  it('keeps only matches that do not continue a word', () => {
    expect(found('de dedo pede de.', 'de', { wholeWord: true })).toEqual(['de', 'de']);
    expect(found('ação, ações', 'ação', { wholeWord: true })).toEqual(['ação']);
    expect(found('snake_case snake', 'snake', { wholeWord: true })).toEqual(['snake']);
    expect(found('v2 v22', 'v2', { wholeWord: true })).toEqual(['v2']);
  });

  it('counts letters of any script as word characters', () => {
    expect(found('日本語 日本', '日本', { wholeWord: true })).toEqual(['日本']);
    expect(found('Ωmega Ω', 'Ω', { wholeWord: true })).toEqual(['Ω']);
  });

  it('accepts a match that itself starts or ends outside a word', () => {
    expect(found('f(x) and (x)', '(x)', { wholeWord: true })).toEqual(['(x)', '(x)']);
  });

  it('looks again just after a rejected match', () => {
    expect(found('aab ab', 'ab', { wholeWord: true })).toEqual(['ab']);
  });
});

describe('regular expressions', () => {
  it('uses JavaScript syntax, with ^ and $ at the ends of lines', () => {
    const text = '# Title\nsome text\n# Other\n';
    expect(found(text, '^# \\w+$', { regexp: true })).toEqual(['# Title', '# Other']);
    expect(found('ano 2024 e 2025', '\\d{4}', { regexp: true })).toEqual(['2024', '2025']);
  });

  it('ignores case unless match case is on', () => {
    expect(found('Ação ação', 'AÇ.O', { regexp: true })).toEqual(['Ação', 'ação']);
    expect(found('Ação ação', 'AÇ.O', { regexp: true, caseSensitive: true })).toEqual([]);
  });

  it('may cross line breaks', () => {
    expect(found('one\ntwo', 'e\\s+t', { regexp: true })).toEqual(['e\nt']);
  });

  it('skips empty matches', () => {
    expect(found('ab', 'x*', { regexp: true })).toEqual([]);
    expect(found('a\nb', '^', { regexp: true })).toEqual([]);
    expect(found('xx-x', 'x*', { regexp: true })).toEqual(['xx', 'x']);
  });

  it('applies whole word to regular expressions too', () => {
    expect(found('cat catalog cats', 'cat\\w?', { regexp: true, wholeWord: true })).toEqual([
      'cat',
      'cats',
    ]);
  });

  it('reports an expression that does not parse', () => {
    expect(compileQuery('a(b', opts({ regexp: true })).kind).toBe('invalid');
    expect(compileQuery('[', opts({ regexp: true })).kind).toBe('invalid');
    // The same text is fine as plain text.
    expect(compileQuery('a(b', DEFAULT_MATCH_OPTIONS).kind).toBe('ok');
  });

  it('handles letters outside the Basic Multilingual Plane as one character', () => {
    expect(found('𝔸b 𝔸', '𝔸', { wholeWord: true })).toEqual(['𝔸']);
    expect(found('😀😀', '.', { regexp: true })).toEqual(['😀', '😀']);
  });
});

describe('the same matches as CodeMirror, which find in the note uses', () => {
  const text = [
    '# Plano de ação',
    '',
    'Ação, AÇÃO e ação. Dedo, de, pede (de) e de_lado.',
    'Código: `f(x) = a.b*c` e o preço é $5; ver [[link]].',
    'Snake_case, snake, SNAKE e 2024-12-03.',
    '- [ ] tarefa um',
    '- [x] Tarefa dois',
    'Fim do texto.',
  ].join('\n');
  const queries: [string, Partial<MatchOptions>][] = [
    ['ação', {}],
    ['AÇÃO', { caseSensitive: true }],
    ['de', {}],
    ['de', { wholeWord: true }],
    ['de', { wholeWord: true, caseSensitive: true }],
    ['(de)', { wholeWord: true }],
    ['a.b', {}],
    ['$5', {}],
    ['snake', { wholeWord: true }],
    ['tarefa', { caseSensitive: true }],
    ['\\d+', { regexp: true }],
    ['^- \\[.\\] \\w+', { regexp: true }],
    ['[A-Z]\\w+', { regexp: true, caseSensitive: true }],
    ['ta\\w+', { regexp: true, wholeWord: true }],
    ['o\\b', { regexp: true }],
    ['\\.$', { regexp: true }],
  ];
  for (const [query, patch] of queries) {
    it(`"${query}" with ${JSON.stringify(patch)}`, () => {
      const compiled = compileQuery(query, opts(patch));
      if (compiled.kind !== 'ok') throw new Error('not ok');
      const ours = [...compiled.find(text)];
      expect(ours.length).toBeGreaterThan(0);
      expect(ours).toEqual(codeMirrorRanges(text, query, opts(patch)));
    });
  }
});
