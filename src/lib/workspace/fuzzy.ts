/**
 * Fuzzy matching for the quick switcher (PLAN 4.6, Ctrl+O): every typed letter must appear in the
 * note's name or path, in order, with gaps allowed. Matching ignores letter case and accents, so
 * "acao" finds "Plano de ação", and white space in the query is ignored, so "pl acao" does too.
 *
 * Scoring prefers what a person means: letters at the start of a word (after a space, a slash, a
 * dash, an underscore, a dot or a bracket) and runs of consecutive letters score more; each gap,
 * and letters before the first match, cost a little. A match in the name beats the same match in
 * the path. Each text gets its best-scoring placement of the letters, found by a small dynamic
 * program over (query letter, text position), not just the leftmost placement.
 *
 * Talks to: `vault/tree.ts` for the index of notes. Used by `ui/QuickSwitcher.svelte`.
 */

import type { VaultIndex } from '../vault/tree.ts';

/** A text matched against a query. */
export interface FuzzyMatch {
  /** Higher is better. */
  readonly score: number;
  /** Indexes (UTF-16 code units) of the matched characters in the original text, ascending. */
  readonly positions: readonly number[];
}

/** One note in the switcher's list. */
export interface SwitcherResult {
  readonly id: string;
  readonly name: string;
  /** The folder path shown under the name, without the note's own name: `ideas/drafts`. */
  readonly folder: string;
  readonly score: number;
  /** Matched characters of the name, for highlighting; empty when only the path matched. */
  readonly namePositions: readonly number[];
}

/** Points for each matched character. */
const MATCH = 1;
/** Extra points for a match at the start of the text. */
const START = 8;
/** Extra points for a match at the start of a word. */
const WORD_START = 6;
/** Extra points for a match right after the previous matched character. */
const CONSECUTIVE = 5;
/** Points lost for each gap between two matched characters, whatever its length. */
const GAP = 2;
/** Points lost per character before the first match, up to `MAX_LEADING`. */
const LEADING = 0.2;
/** The most the characters before the first match can cost. */
const MAX_LEADING = 3;
/** Extra points when the name matches, over a match found only in the path. */
const NAME_BONUS = 20;

/** Characters after which a word starts. */
const SEPARATORS = new Set([' ', '/', '-', '_', '.', '(', '[']);

/**
 * Folds one character for comparison: lower case, without accents.
 *
 * @param ch - One code point.
 * @returns The folded form; usually one character.
 */
function fold(ch: string): string {
  return ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** A text as folded characters, each with the index of the character it came from. */
function folded(text: string): { chars: string[]; origin: number[] } {
  const chars: string[] = [];
  const origin: number[] = [];
  let index = 0;
  for (const ch of text) {
    for (const f of fold(ch)) {
      chars.push(f);
      origin.push(index);
    }
    index += ch.length;
  }
  return { chars, origin };
}

/**
 * The query as the folded characters to find, white space removed.
 *
 * @param query - As typed.
 * @returns The characters, in order.
 */
export function queryChars(query: string): string[] {
  return folded(query.replace(/\s+/g, '')).chars;
}

/**
 * Matches a query against a text.
 *
 * @param query - The folded query characters (`queryChars`).
 * @param text - The text: a note's name or path.
 * @returns The best match, or null when a character cannot be found in order. An empty query
 *   matches everything with score 0.
 */
export function fuzzyMatch(query: readonly string[], text: string): FuzzyMatch | null {
  if (query.length === 0) return { score: 0, positions: [] };
  const { chars, origin } = folded(text);
  const n = chars.length;
  const m = query.length;
  if (m > n) return null;
  // best[i][j]: the best score with query[0..i] placed and query[i] on chars[j], or -Infinity.
  // from[i][j]: where query[i - 1] sat for that score.
  const best: Float64Array[] = [];
  const from: Int32Array[] = [];
  for (let i = 0; i < m; i += 1) {
    const row = new Float64Array(n).fill(-Infinity);
    const back = new Int32Array(n).fill(-1);
    const prevRow = best[i - 1];
    // The best placement of query[i - 1] at least two characters back (a gap), as j moves right.
    let gapBest = -Infinity;
    let gapAt = -1;
    for (let j = i; j < n; j += 1) {
      if (prevRow !== undefined && j >= 2) {
        const candidate = prevRow[j - 2] ?? -Infinity;
        if (candidate > gapBest) {
          gapBest = candidate;
          gapAt = j - 2;
        }
      }
      if (chars[j] !== query[i]) continue;
      let bonus = MATCH;
      if (j === 0) bonus += START;
      else if (SEPARATORS.has(chars[j - 1] ?? '')) bonus += WORD_START;
      if (prevRow === undefined) {
        row[j] = bonus - Math.min(j * LEADING, MAX_LEADING);
        continue;
      }
      const adjacent = (prevRow[j - 1] ?? -Infinity) + CONSECUTIVE;
      const gapped = gapBest - GAP;
      if (adjacent === -Infinity && gapped === -Infinity) continue;
      if (adjacent >= gapped) {
        row[j] = adjacent + bonus;
        back[j] = j - 1;
      } else {
        row[j] = gapped + bonus;
        back[j] = gapAt;
      }
    }
    best.push(row);
    from.push(back);
  }
  // The best end, then the walk back through `from`.
  const last = best[m - 1];
  let end = -1;
  let score = -Infinity;
  for (let j = 0; j < n; j += 1) {
    const value = last?.[j] ?? -Infinity;
    if (value > score) {
      score = value;
      end = j;
    }
  }
  if (end < 0) return null;
  const at: number[] = [];
  for (let i = m - 1, j = end; i >= 0 && j >= 0; i -= 1) {
    at.push(j);
    j = from[i]?.[j] ?? -1;
  }
  // Several folded characters can come from one original (a ligature): list it once.
  const positions = [...new Set(at.reverse().map((j) => origin[j] ?? 0))];
  return { score, positions };
}

/**
 * The notes that match a query, best first (PLAN 4.6). Notes in the Trash and files are left out.
 * With an empty query, every note shows, the most recently changed first.
 *
 * @param index - The vault's index.
 * @param query - As typed.
 * @param limit - The most results to return.
 * @returns The results, at most `limit`.
 */
export function searchNotes(index: VaultIndex, query: string, limit: number): SwitcherResult[] {
  const chars = queryChars(query);
  const results: (SwitcherResult & { updated: number })[] = [];
  for (const item of index.byId.values()) {
    if (item.kind !== 'note' || !index.isLive(item.id)) continue;
    const path = index.path(item.id);
    const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    const inName = fuzzyMatch(chars, item.name);
    const inPath =
      inName === null && folder !== '' ? fuzzyMatch(chars, `${folder}/${item.name}`) : null;
    if (inName === null && inPath === null) continue;
    results.push({
      id: item.id,
      name: item.name,
      folder,
      score: inName === null ? (inPath?.score ?? 0) : inName.score + NAME_BONUS,
      namePositions: inName?.positions ?? [],
      updated: item.updated,
    });
  }
  const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  results.sort((a, b) =>
    chars.length === 0
      ? b.updated - a.updated
      : b.score - a.score || a.name.length - b.name.length || order.compare(a.name, b.name),
  );
  return results.slice(0, limit).map(({ updated: _updated, ...rest }) => rest);
}
