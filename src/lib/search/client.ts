/**
 * The page's side of the search worker (PLAN 4.7): starts a search across all notes, passes its
 * results on as they stream in, and cancels it. One search runs at a time: starting a new one
 * supersedes the one before, whose results are dropped from then on. The worker starts on first
 * use and stays for the session; it is precached like every other file of the app, so search
 * works offline.
 *
 * Talks to: `search/search.worker.ts`.
 */

import type { MatchOptions } from './match.ts';
import type { NoteHits } from './scan.ts';
import type { SearchRequest, SearchResponse } from './search.worker.ts';

/** How a finished search went. */
export interface SearchSummary {
  /** Notes searched. */
  readonly searched: number;
  /** The match cap was reached (PLAN 4.7: "with a notice when the cap is hit"). */
  readonly capped: boolean;
  /** Time spent reading the notes from IndexedDB, in ms. */
  readonly readMs: number;
  /** Time from the request to the last result, in the worker, in ms. */
  readonly totalMs: number;
}

/** A search under way. */
export interface RunningSearch {
  /**
   * Resolves when the search finished, with its summary; with null when it was cancelled or a
   * newer search replaced it.
   *
   * @throws When the worker failed (it could not read the database, for example).
   */
  readonly done: Promise<SearchSummary | null>;
  /** Stops the search; its `done` resolves with null. Does nothing once it has finished. */
  cancel(): void;
}

/** The vault database the worker reads, as the page opened it. */
export interface VaultDatabase {
  readonly name: string;
  readonly version: number;
}

/** The search in progress, if any. */
interface Current {
  readonly id: number;
  readonly onBatch: (notes: readonly NoteHits[]) => void;
  readonly resolve: (summary: SearchSummary | null) => void;
  readonly reject: (error: Error) => void;
}

let worker: Worker | null = null;
let counter = 0;
let current: Current | null = null;

/** Starts the worker once. */
function getWorker(): Worker {
  if (worker !== null) return worker;
  worker = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<SearchResponse>) => {
    const message = event.data;
    const search = current;
    // Results of a search that was cancelled or replaced are dropped.
    if (search?.id !== message.id) return;
    if (message.kind === 'batch') {
      search.onBatch(message.notes);
    } else if (message.kind === 'done') {
      current = null;
      const { searched, capped, readMs, totalMs } = message;
      search.resolve({ searched, capped, readMs, totalMs });
    } else {
      current = null;
      search.reject(new Error(message.message));
    }
  };
  worker.onerror = (event) => {
    // A worker that fails to start fails the search waiting on it; the next search starts anew.
    const search = current;
    current = null;
    worker = null;
    search?.reject(new Error(event.message || 'search worker failed'));
  };
  return worker;
}

/** Sends a request to the worker. */
function send(request: SearchRequest): void {
  getWorker().postMessage(request);
}

/**
 * Searches every note (PLAN 4.7). The caller saves pending edits first, so the worker reads them.
 *
 * @param db - The vault database to read.
 * @param query - What to look for; empty finds nothing.
 * @param options - Match case, whole word, regular expression.
 * @param onBatch - Receives results as they arrive, notes in path order.
 * @returns The running search.
 */
export function searchAllNotes(
  db: VaultDatabase,
  query: string,
  options: MatchOptions,
  onBatch: (notes: readonly NoteHits[]) => void,
): RunningSearch {
  // A newer search replaces the one before; the worker stops that one at its next yield.
  current?.resolve(null);
  counter += 1;
  const id = counter;
  const done = new Promise<SearchSummary | null>((resolve, reject) => {
    current = { id, onBatch, resolve, reject };
  });
  send({ op: 'search', id, db: db.name, version: db.version, query, options });
  return {
    done,
    cancel() {
      if (current?.id !== id) return;
      current.resolve(null);
      current = null;
      send({ op: 'cancel', id });
    },
  };
}
