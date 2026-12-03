/**
 * Unit tests for what the all-notes search finds (`src/lib/search/scan.ts`, PLAN 4.7): only live
 * notes, in path order; one result per matching line with every match marked; long lines cut
 * around the match; the cap of `SEARCH_MAX_MATCHES` across all notes.
 */

import { describe, expect, it } from 'vitest';
import { SEARCH_MAX_MATCHES, SEARCH_SNIPPET_LENGTH } from '../../src/lib/config.ts';
import { compileQuery, DEFAULT_MATCH_OPTIONS } from '../../src/lib/search/match.ts';
import {
  newBudget,
  scanNote,
  searchableNotes,
  type LineHit,
  type SearchNote,
} from '../../src/lib/search/scan.ts';
import type { ItemKind, ItemRecord, TextRecord } from '../../src/lib/store/schema.ts';

/** A record with defaults for everything a test does not care about. */
function rec(
  id: string,
  kind: ItemKind,
  name: string,
  parent = '',
  extra: Partial<ItemRecord> = {},
): ItemRecord {
  return {
    id,
    kind,
    name,
    parent,
    created: 0,
    updated: 0,
    device: 'test',
    deleted: false,
    deletedAt: null,
    mime: null,
    sha256: null,
    extra: {},
    size: 0,
    gone: false,
    rev: 0,
    ts: null,
    dirty: true,
    dirtySince: 0,
    seq: 1,
    base: null,
    unreadable: false,
    ...extra,
  };
}

/** A text record. */
function text(id: string, value: string): TextRecord {
  return { id, text: value, baseText: null };
}

/** The finder of a plain query with the default options. */
function finder(query: string): (text: string) => Iterable<{ from: number; to: number }> {
  const compiled = compileQuery(query, DEFAULT_MATCH_OPTIONS);
  if (compiled.kind !== 'ok') throw new Error('not ok');
  return compiled.find;
}

/** A note to scan. */
function note(value: string, id = 'n1'): SearchNote {
  return { id, name: 'Note', folder: '', text: value };
}

/** The marked parts of a line's snippet. */
function marked(line: LineHit): string[] {
  return line.marks.map(([a, b]) => line.snippet.slice(a, b));
}

describe('which notes are searched', () => {
  const items = [
    rec('f1', 'folder', 'ideas'),
    rec('f2', 'folder', 'old', '', { deleted: true }),
    rec('n1', 'note', 'b note'),
    rec('n2', 'note', 'A note', 'f1'),
    rec('n3', 'note', 'in trash', '', { deleted: true }),
    rec('n4', 'note', 'inside deleted folder', 'f2'),
    rec('n5', 'note', 'gone', '', { gone: true }),
    rec('x1', 'file', 'picture.png'),
    rec('n6', 'note', 'note 10'),
    rec('n7', 'note', 'note 9'),
    rec('n8', 'note', 'no text'),
    rec('settings000000000000', 'settings', 'settings'),
  ];
  const texts = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'x1', 'settings000000000000'].map((id) =>
    text(id, `text of ${id}`),
  );

  it('searches live notes only: not the Trash, files, tombstones or the settings', () => {
    const ids = searchableNotes(items, texts).map((n) => n.id);
    expect(ids.sort()).toEqual(['n1', 'n2', 'n6', 'n7', 'n8']);
  });

  it('orders them by path, naturally and ignoring case, and gives each its folder', () => {
    const notes = searchableNotes(items, texts);
    expect(notes.map((n) => [n.name, n.folder])).toEqual([
      ['b note', ''],
      ['A note', 'ideas'],
      ['no text', ''],
      ['note 9', ''],
      ['note 10', ''],
    ]);
  });

  it('reads a note without a text record as empty', () => {
    expect(searchableNotes(items, texts).find((n) => n.id === 'n8')?.text).toBe('');
  });
});

describe('a note’s matching lines', () => {
  it('gives one result per line, every match on it marked, in order', () => {
    const value = 'first ação line\nnothing\nação and AÇÃO\n';
    const hits = scanNote(note(value), finder('ação'), newBudget());
    expect(hits?.matches).toBe(3);
    expect(hits?.lines.map((l) => l.snippet)).toEqual(['first ação line', 'ação and AÇÃO']);
    expect(hits?.lines.map(marked)).toEqual([['ação'], ['ação', 'AÇÃO']]);
    // A click selects the line's first match.
    expect(hits?.lines.map((l) => value.slice(l.from, l.to))).toEqual(['ação', 'ação']);
  });

  it('returns null when nothing matches', () => {
    expect(scanNote(note('nothing here'), finder('ação'), newBudget())).toBeNull();
  });

  it('handles matches at the very start and the very end of the text', () => {
    const hits = scanNote(note('ab\nab'), finder('ab'), newBudget());
    expect(hits?.lines.map((l) => [l.snippet, l.from])).toEqual([
      ['ab', 0],
      ['ab', 3],
    ]);
  });

  it('marks a match that runs past its line only to the line’s end', () => {
    const compiled = compileQuery('two\\s+thr', { ...DEFAULT_MATCH_OPTIONS, regexp: true });
    if (compiled.kind !== 'ok') throw new Error('not ok');
    const hits = scanNote(note('one two\nthree'), compiled.find, newBudget());
    expect(hits?.lines.map((l) => [l.snippet, marked(l)])).toEqual([['one two', ['two']]]);
  });

  it('cuts a long line around its first match, with an ellipsis on each cut side', () => {
    const value = `${'x'.repeat(500)} needle ${'y'.repeat(500)}`;
    const hits = scanNote(note(value), finder('needle'), newBudget());
    const line = hits?.lines[0];
    expect(line?.snippet.startsWith('…x')).toBe(true);
    expect(line?.snippet.endsWith('y…')).toBe(true);
    expect(line?.snippet.length).toBe(SEARCH_SNIPPET_LENGTH + 2);
    expect(line === undefined ? [] : marked(line)).toEqual(['needle']);
  });

  it('keeps the full length when the match is near the end of a long line', () => {
    const value = `${'x'.repeat(500)} needle`;
    const line = scanNote(note(value), finder('needle'), newBudget())?.lines[0];
    expect(line?.snippet.endsWith('needle')).toBe(true);
    expect(line?.snippet.length).toBe(SEARCH_SNIPPET_LENGTH + 1);
  });

  it('marks only the matches that fall inside the cut snippet', () => {
    const value = `needle ${'x'.repeat(400)} needle`;
    const line = scanNote(note(value), finder('needle'), newBudget())?.lines[0];
    expect(line === undefined ? [] : marked(line)).toEqual(['needle']);
  });

  it('never cuts a character outside the Basic Multilingual Plane in half', () => {
    const value = `${'😀'.repeat(200)}needle${'😀'.repeat(200)}`;
    const line = scanNote(note(value), finder('needle'), newBudget())?.lines[0];
    expect(line?.snippet.includes('�')).toBe(false);
    expect(/^…(?:😀)+needle(?:😀)+…$/u.test(line?.snippet ?? '')).toBe(true);
  });
});

describe('the match cap', () => {
  it('stops after SEARCH_MAX_MATCHES matches in all, across notes', () => {
    const budget = newBudget();
    const value = 'a a a a a\n'.repeat(SEARCH_MAX_MATCHES / 10);
    const first = scanNote(note(value, 'n1'), finder('a'), budget);
    expect(first?.matches).toBe(SEARCH_MAX_MATCHES / 2);
    const second = scanNote(note(value, 'n2'), finder('a'), budget);
    expect(second?.matches).toBe(SEARCH_MAX_MATCHES / 2);
    expect(budget.left).toBe(0);
    expect(scanNote(note(value, 'n3'), finder('a'), budget)).toBeNull();
  });

  it('can stop inside a note', () => {
    const budget = newBudget();
    const hits = scanNote(note('a\n'.repeat(SEARCH_MAX_MATCHES + 5)), finder('a'), budget);
    expect(hits?.matches).toBe(SEARCH_MAX_MATCHES);
    expect(hits?.lines.length).toBe(SEARCH_MAX_MATCHES);
  });
});
