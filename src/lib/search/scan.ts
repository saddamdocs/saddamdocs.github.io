/**
 * What the search across all notes finds (PLAN 4.7), as pure functions the search worker runs:
 * which notes are searched, in which order, and, for each note, its matching lines as short
 * snippets with the matches marked.
 *
 * - Only notes are searched: not files, not the settings item, and nothing in the Trash, whether
 *   deleted itself or inside a deleted folder (PLAN 4.7).
 * - Notes come in the order of their paths, natural and case-insensitive like the tree, so the
 *   results stream in a stable order.
 * - Each line with a match is one result, every match on it marked. A match that runs past the end
 *   of its line (a regular expression with `\s`) is marked to the line's end.
 * - A long line is cut around its first match, with an ellipsis on each cut side.
 * - At most `SEARCH_MAX_MATCHES` matches are reported in all; the scan stops there and says so.
 *
 * Talks to: `vault/tree.ts` (paths, the Trash), `search/match.ts` (the matches), `config.ts`.
 */

import { SEARCH_MAX_MATCHES, SEARCH_SNIPPET_BEFORE, SEARCH_SNIPPET_LENGTH } from '../config.ts';
import type { ItemRecord, TextRecord } from '../store/schema.ts';
import { VaultIndex } from '../vault/tree.ts';
import type { MatchRange } from './match.ts';

/** A note to search: what the results show of it, and its text. */
export interface SearchNote {
  readonly id: string;
  readonly name: string;
  /** Its folder's path, `ideas/drafts`; empty at the root. */
  readonly folder: string;
  readonly text: string;
}

/** One line with at least one match. */
export interface LineHit {
  /** Offset of the line's first match in the note, where a click puts the selection. */
  readonly from: number;
  /** End of that match. */
  readonly to: number;
  /** The line, or the part of it around its first match. */
  readonly snippet: string;
  /** The matches inside the snippet, as `[start, end]` offsets into it, in order. */
  readonly marks: readonly (readonly [number, number])[];
}

/** One note's results. */
export interface NoteHits {
  readonly id: string;
  readonly name: string;
  readonly folder: string;
  /** Matches in this note, among those reported. */
  readonly matches: number;
  readonly lines: readonly LineHit[];
}

/** Natural, case-insensitive order, as the tree's (`vault/tree.ts`). */
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/**
 * The notes a search reads, in result order (PLAN 4.7).
 *
 * @param items - Every record of the `items` store.
 * @param texts - Every record of the `texts` store.
 * @returns The live notes with their text, sorted by path. A note without a text record is empty.
 */
export function searchableNotes(
  items: readonly ItemRecord[],
  texts: readonly TextRecord[],
): SearchNote[] {
  const index = new VaultIndex(items);
  const textOf = new Map(texts.map((t) => [t.id, t.text]));
  const notes: (SearchNote & { path: string })[] = [];
  for (const item of items) {
    if (item.kind !== 'note' || !index.isLive(item.id)) continue;
    const path = index.path(item.id);
    const slash = path.lastIndexOf('/');
    notes.push({
      id: item.id,
      name: item.name,
      folder: slash < 0 ? '' : path.slice(0, slash),
      path,
      text: textOf.get(item.id) ?? '',
    });
  }
  notes.sort((a, b) => collator.compare(a.path, b.path) || (a.id < b.id ? -1 : 1));
  return notes.map(({ id, name, folder, text }) => ({ id, name, folder, text }));
}

/** The snippet of a line and where its matches fall in it. */
function snippetOf(
  text: string,
  lineStart: number,
  lineEnd: number,
  ranges: readonly MatchRange[],
): Pick<LineHit, 'snippet' | 'marks'> {
  const first = ranges[0];
  let start = lineStart;
  let end = lineEnd;
  if (first !== undefined && lineEnd - lineStart > SEARCH_SNIPPET_LENGTH) {
    start = Math.max(lineStart, first.from - SEARCH_SNIPPET_BEFORE);
    end = Math.min(lineEnd, start + SEARCH_SNIPPET_LENGTH);
    // Show the whole length when the match is near the end of the line.
    start = Math.max(lineStart, Math.min(start, end - SEARCH_SNIPPET_LENGTH));
  }
  // Never cut a surrogate pair in half.
  if (start > lineStart && /[\uDC00-\uDFFF]/.test(text[start] ?? '')) start += 1;
  if (end < lineEnd && /[\uDC00-\uDFFF]/.test(text[end] ?? '')) end += 1;
  const before = start > lineStart ? '…' : '';
  const after = end < lineEnd ? '…' : '';
  const marks: [number, number][] = [];
  for (const range of ranges) {
    const from = Math.max(range.from, start);
    const to = Math.min(range.to, end);
    if (to > from) marks.push([from - start + before.length, to - start + before.length]);
  }
  return { snippet: before + text.slice(start, end) + after, marks };
}

/** How many more matches a search may still report. */
export interface MatchBudget {
  left: number;
}

/**
 * A fresh budget for one search.
 *
 * @returns `SEARCH_MAX_MATCHES` matches.
 */
export function newBudget(): MatchBudget {
  return { left: SEARCH_MAX_MATCHES };
}

/**
 * Finds a note's matching lines.
 *
 * @param note - The note.
 * @param find - Lists the matches in a text (`compileQuery(...).find`).
 * @param budget - Matches the search may still report; lowered by those found here. When it runs
 *   out the scan stops, even inside this note.
 * @returns The note's results, or null when nothing matched.
 */
export function scanNote(
  note: SearchNote,
  find: (text: string) => Iterable<MatchRange>,
  budget: MatchBudget,
): NoteHits | null {
  const { text } = note;
  const lines: LineHit[] = [];
  let matches = 0;
  let lineStart = -1;
  let lineEnd = -1;
  let ranges: MatchRange[] = [];
  const flush = (): void => {
    const first = ranges[0];
    if (first === undefined) return;
    lines.push({
      from: first.from,
      to: first.to,
      ...snippetOf(text, lineStart, lineEnd, ranges),
    });
    ranges = [];
  };
  for (const range of find(text)) {
    if (budget.left <= 0) break;
    if (range.from >= lineEnd + 1 || lineStart < 0) {
      flush();
      // `lastIndexOf` with a negative start still looks at index 0; a match at 0 starts line 1.
      lineStart = range.from === 0 ? 0 : text.lastIndexOf('\n', range.from - 1) + 1;
      const next = text.indexOf('\n', range.from);
      lineEnd = next < 0 ? text.length : next;
    }
    ranges.push(range);
    matches += 1;
    budget.left -= 1;
  }
  flush();
  if (matches === 0) return null;
  return { id: note.id, name: note.name, folder: note.folder, matches, lines };
}
