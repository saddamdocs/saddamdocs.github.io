/**
 * Unit tests for the quick switcher's fuzzy matching (`src/lib/workspace/fuzzy.ts`, PLAN 4.6, 8:
 * "fuzzy matching"): letters in order with gaps, case and accents ignored, word starts and runs
 * preferred, name over path, the Trash and files left out, and the empty query's order.
 */

import { describe, expect, it } from 'vitest';
import type { ItemKind, ItemRecord } from '../../src/lib/store/schema.ts';
import { VaultIndex } from '../../src/lib/vault/tree.ts';
import { fuzzyMatch, queryChars, searchNotes } from '../../src/lib/workspace/fuzzy.ts';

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

/** Matches a query string against a text. */
function match(query: string, text: string): ReturnType<typeof fuzzyMatch> {
  return fuzzyMatch(queryChars(query), text);
}

/** The matched characters, for reading a match at a glance. */
function picked(query: string, text: string): string {
  const m = match(query, text);
  return m === null ? '(none)' : m.positions.map((p) => text[p]).join('');
}

describe('fuzzyMatch', () => {
  it('finds letters in order with gaps, and refuses them out of order', () => {
    expect(match('pln', 'plan')).not.toBeNull();
    expect(match('nalp', 'plan')).toBeNull();
    expect(match('plans', 'plan')).toBeNull();
  });

  it('ignores letter case, accents and the query’s white space', () => {
    expect(picked('ACAO', 'Plano de ação')).toBe('ação');
    expect(picked('pl acao', 'Plano de ação')).toBe('Plação');
    expect(picked('ção', 'Ligação')).toBe('ção');
    expect(match('é', 'cafe')).not.toBeNull();
  });

  it('places the letters where they score best, not just leftmost', () => {
    // Leftmost would take the "p" and "l" of "people" and the "a" and "n" further on; the best
    // placement is the word "plan".
    expect(match('plan', 'people plan')?.positions).toEqual([7, 8, 9, 10]);
    // Word starts win: "dn" picks the initials of "daily notes".
    expect(picked('dn', 'daily notes')).toBe('dn');
    expect(match('dn', 'daily notes')?.positions).toEqual([0, 6]);
  });

  it('scores a run above scattered letters, and a word start above a middle', () => {
    const run = match('note', 'notes')?.score ?? 0;
    const scattered = match('note', 'nice old tree')?.score ?? 0;
    expect(run).toBeGreaterThan(scattered);
    const start = match('t', 'tree')?.score ?? 0;
    const middle = match('t', 'street')?.score ?? 0;
    expect(start).toBeGreaterThan(middle);
  });

  it('reports positions in the original text, whatever folding and UTF-16 do', () => {
    // "Å" folds to "a" (its ring is a combining mark under NFD): position 0 is the "Å".
    expect(match('a', 'Åsa')?.positions).toEqual([0]);
    // Characters outside the Basic Multilingual Plane are two code units long.
    expect(match('x', '😀x')?.positions).toEqual([2]);
  });

  it('an empty query matches everything with no positions', () => {
    expect(match('', 'anything')).toEqual({ score: 0, positions: [] });
  });
});

describe('searchNotes (PLAN 4.6)', () => {
  const index = new VaultIndex([
    rec('f1', 'folder', 'ideas'),
    rec('f2', 'folder', 'drafts', 'f1'),
    rec('n1', 'note', 'Plano de ação', 'f1', { updated: 30 }),
    rec('n2', 'note', 'plan', '', { updated: 10 }),
    rec('n3', 'note', 'Shopping', 'f2', { updated: 20 }),
    rec('n4', 'note', 'Old plan', '', { deleted: true, deletedAt: 5, updated: 40 }),
    rec('i1', 'file', 'plan.png', '', { mime: 'image/png' }),
  ]);

  it('lists matching notes, best first, with the folder path; no Trash, no files', () => {
    const results = searchNotes(index, 'plan', 50);
    expect(results.map((r) => r.name)).toEqual(['plan', 'Plano de ação']);
    expect(results[1]?.folder).toBe('ideas');
    expect(results[0]?.namePositions).toEqual([0, 1, 2, 3]);
  });

  it('matches the folder path when the name alone does not', () => {
    const results = searchNotes(index, 'drafts shop', 50);
    expect(results.map((r) => r.name)).toEqual(['Shopping']);
    expect(results[0]?.folder).toBe('ideas/drafts');
    // The name's own letters are not highlighted: the match is in the path.
    expect(results[0]?.namePositions).toEqual([]);
  });

  it('an empty query lists every note, the most recently changed first', () => {
    expect(searchNotes(index, '', 50).map((r) => r.id)).toEqual(['n1', 'n3', 'n2']);
    expect(searchNotes(index, '  ', 2).map((r) => r.id)).toEqual(['n1', 'n3']);
  });

  it('returns nothing when no note matches', () => {
    expect(searchNotes(index, 'zzz', 50)).toEqual([]);
  });
});
