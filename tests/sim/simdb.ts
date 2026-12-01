/**
 * The simulated database of the sync simulation (PLAN 8, "The simulation"): one in-memory copy of
 * a vault's branch shared by the simulated devices. It enforces what `database.rules.json` enforces
 * for items and blobs (a new item has `rev` 1, an existing one exactly `rev + 1`, `kind` never
 * changes, a blob is created or removed but never overwritten), writes each upload atomically, and
 * hands out rising server times.
 *
 * `SimTransport` gives each device the requests the engine sends (`Transport` in
 * `sync/engine.ts`), with its own on-line switch and a "crash after the upload reached the database"
 * switch.
 */

import { RestFailure } from '../../src/lib/sync/rest.ts';
import type { RemoteItem } from '../../src/lib/sync/format.ts';
import type { Transport } from '../../src/lib/sync/engine.ts';

/** A record as the database stores it: `ts` is a number. */
type Stored = Omit<RemoteItem, 'ts'> & { ts: number };

/** The shared database. */
export class SimDatabase {
  readonly items = new Map<string, Stored>();
  readonly blobs = new Map<string, string>();
  head: { ts: number; id: string; rev: number } | null = null;
  /** The `moved` marker, once written. */
  moved: { ts: number; check: string } | null = null;
  /** The server clock, in ms. */
  time = 1_800_000_000_000;
  /** Raised by every accepted write; the settle loop watches it. */
  writes = 0;

  /** Moves the server clock forward (the simulation's "the Trash time runs out"). */
  advance(ms: number): void {
    this.time += ms;
  }

  /** The next server time: strictly rising, as Firebase's for one location. */
  private tick(): number {
    this.time += 1000;
    return this.time;
  }

  /**
   * One upload: the item, `head`, and optionally the blob, all or nothing (PLAN 5.8).
   *
   * @returns False when a rule refuses it (a 401).
   */
  put(id: string, item: RemoteItem, blob: string | null | undefined): boolean {
    const existing = this.items.get(id);
    const revOk =
      existing === undefined
        ? item.rev === 1
        : item.rev === existing.rev + 1 && item.kind === existing.kind;
    const blobOk = blob === undefined || blob === null || !this.blobs.has(id);
    if (!revOk || !blobOk) return false;
    const ts = this.tick();
    this.items.set(id, structuredClone({ ...item, ts }));
    this.head = { ts, id, rev: item.rev };
    if (blob === null) this.blobs.delete(id);
    else if (blob !== undefined) this.blobs.set(id, blob);
    this.writes += 1;
    return true;
  }
}

/** One device's view of the database: its requests, and switches the simulation turns. */
export class SimTransport implements Transport {
  /** Whether the device is online (`navigator.onLine`). */
  online = true;
  /** The next upload reaches the database, then the page "dies" before its local commit. */
  crashNextPut = false;
  /** Runs just before this device's next upload reaches the database (a race in a test). */
  beforeNextPut: (() => Promise<void>) | null = null;

  /** @param db - The shared database. */
  constructor(private readonly db: SimDatabase) {}

  /** @returns Whether requests may be sent. */
  isOnline(): boolean {
    return this.online;
  }

  /** @returns A placeholder URL; the simulation never opens the stream. */
  url(path: string): string {
    return `sim://${path}`;
  }

  private check(request: string): void {
    if (!this.online) throw new RestFailure('offline', request, 0);
  }

  /** @returns The current head. */
  getHead(): Promise<unknown> {
    this.check('GET head');
    return Promise.resolve(structuredClone(this.db.head));
  }

  /** @returns The `moved` marker, or null. */
  getMoved(): Promise<Record<string, unknown> | null> {
    this.check('GET moved');
    return Promise.resolve(structuredClone(this.db.moved));
  }

  /** Uploads one item (PLAN 5.8): a 401 when a rule refuses it. */
  async putItem(id: string, item: RemoteItem, blob?: string | null): Promise<void> {
    this.check('PATCH item');
    const before = this.beforeNextPut;
    this.beforeNextPut = null;
    if (before !== null) await before();
    if (!this.db.put(id, item, blob)) {
      throw new RestFailure('refused', 'PATCH item', 401);
    }
    if (this.crashNextPut) {
      this.crashNextPut = false;
      throw new RestFailure('retry', 'PATCH item', 0);
    }
  }

  /** @returns One item record, or null. */
  getItem(id: string): Promise<unknown> {
    this.check('GET item');
    return Promise.resolve(structuredClone(this.db.items.get(id) ?? null));
  }

  /** @returns Every item changed since the cursor, minus a minute of overlap (PLAN 5.8). */
  itemsSince(cursor: number): Promise<Record<string, unknown>> {
    this.check('GET items since');
    const from = Math.max(0, cursor - 60_000);
    const out: Record<string, unknown> = {};
    for (const [id, item] of this.db.items) if (item.ts >= from) out[id] = structuredClone(item);
    return Promise.resolve(out);
  }

  /** @returns Every item. */
  allItems(): Promise<Record<string, unknown>> {
    return this.itemsSince(0);
  }

  /** @returns A file's sealed bytes, or null. */
  getBlob(id: string): Promise<string | null> {
    this.check('GET blob');
    return Promise.resolve(this.db.blobs.get(id) ?? null);
  }
}
