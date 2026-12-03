/**
 * The search worker (PLAN 4.7): searches every note for a query, off the page's thread, so typing
 * never waits for a search.
 *
 * For each search it opens the vault's database, reads `items` and `texts` afresh in one read-only
 * transaction, closes the database and scans. It keeps nothing between searches, so each one sees
 * the current text of every note, whatever changed it. Results go to the page in batches, one per
 * `SEARCH_SLICE_MS` of scanning; between batches the worker yields, so a newer search (or a cancel)
 * that arrived meanwhile stops this one.
 *
 * Talks to: IndexedDB through `idb` (read only), `search/scan.ts`, `search/match.ts`, and the page
 * through `postMessage` (`search/client.ts`).
 */

import { openDB } from 'idb';
import { SEARCH_SLICE_MS } from '../config.ts';
import type { VaultSchema } from '../store/schema.ts';
import { compileQuery, type MatchOptions } from './match.ts';
import { newBudget, scanNote, searchableNotes, type NoteHits } from './scan.ts';

/** A message from the page. */
export type SearchRequest =
  | {
      readonly op: 'search';
      readonly id: number;
      /** The vault database's name and version, as the page opened it. */
      readonly db: string;
      readonly version: number;
      readonly query: string;
      readonly options: MatchOptions;
    }
  /** Stops the search with this id, or any older one. */
  | { readonly op: 'cancel'; readonly id: number };

/** A message to the page. */
export type SearchResponse =
  | { readonly id: number; readonly kind: 'batch'; readonly notes: readonly NoteHits[] }
  | {
      readonly id: number;
      readonly kind: 'done';
      /** Notes searched. */
      readonly searched: number;
      /** The match cap was reached: more matches exist than were reported. */
      readonly capped: boolean;
      /** Time spent reading the notes, in ms. */
      readonly readMs: number;
      /** Total time in the worker, in ms. */
      readonly totalMs: number;
    }
  | { readonly id: number; readonly kind: 'error'; readonly message: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<SearchRequest>) => void) | null;
  postMessage: (message: SearchResponse) => void;
};

/** The newest search asked for; an older one stops at its next yield. */
let latest = 0;
/** Searches with this id or lower were cancelled. */
let cancelledUpTo = 0;

/** Whether a search should stop: a newer one was asked for, or it was cancelled. */
function stopped(id: number): boolean {
  return id !== latest || id <= cancelledUpTo;
}

/** Lets messages waiting in the queue (a newer search, a cancel) be handled. */
function yieldToMessages(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Reads every item and text in one read-only transaction (PLAN 4.7), then closes the database. */
async function readVault(
  name: string,
  version: number,
): Promise<[VaultSchema['items']['value'][], VaultSchema['texts']['value'][]]> {
  const db = await openDB<VaultSchema>(name, version, {
    // The page may upgrade the database (a newer version of the app); never stand in its way.
    blocking() {
      db.close();
    },
  });
  try {
    const tx = db.transaction(['items', 'texts'], 'readonly');
    const result = await Promise.all([
      tx.objectStore('items').getAll(),
      tx.objectStore('texts').getAll(),
    ]);
    await tx.done;
    return result;
  } finally {
    db.close();
  }
}

/** Runs one search, posting batches and then `done`, unless a newer request stops it. */
async function run(request: Extract<SearchRequest, { op: 'search' }>): Promise<void> {
  const { id } = request;
  const started = performance.now();
  const compiled = compileQuery(request.query, request.options);
  if (compiled.kind !== 'ok') {
    scope.postMessage({ id, kind: 'done', searched: 0, capped: false, readMs: 0, totalMs: 0 });
    return;
  }
  const [items, texts] = await readVault(request.db, request.version);
  const readMs = performance.now() - started;
  if (stopped(id)) return;

  const notes = searchableNotes(items, texts);
  const budget = newBudget();
  let batch: NoteHits[] = [];
  let sliceStart = performance.now();
  for (const note of notes) {
    const hits = scanNote(note, compiled.find, budget);
    if (hits !== null) batch.push(hits);
    if (budget.left <= 0) break;
    if (performance.now() - sliceStart >= SEARCH_SLICE_MS) {
      if (batch.length > 0) scope.postMessage({ id, kind: 'batch', notes: batch });
      batch = [];
      await yieldToMessages();
      if (stopped(id)) return;
      sliceStart = performance.now();
    }
  }
  if (batch.length > 0) scope.postMessage({ id, kind: 'batch', notes: batch });
  scope.postMessage({
    id,
    kind: 'done',
    searched: notes.length,
    capped: budget.left <= 0,
    readMs,
    totalMs: performance.now() - started,
  });
}

scope.onmessage = (event: MessageEvent<SearchRequest>) => {
  const request = event.data;
  if (request.op === 'cancel') {
    cancelledUpTo = Math.max(cancelledUpTo, request.id);
    return;
  }
  latest = Math.max(latest, request.id);
  run(request).catch((error: unknown) => {
    scope.postMessage({
      id: request.id,
      kind: 'error',
      message: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    });
  });
};
