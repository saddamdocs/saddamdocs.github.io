/**
 * The sync engine (PLAN 6.3), part 1 (M3a): the upload schedule of PLAN 5.8, push and pull for
 * every kind of item with file blobs, catch-up, the stream, own uploads, retries, and the chip's
 * state. It runs in the page that holds the one-window lock and never blocks the interface.
 *
 * Part 2 (M3b): a record that meets local changes not uploaded yet is merged (`sync/merge.ts`),
 * a tombstone is applied by the rules of "Deleted forever", and after each catch-up the folder
 * rules F1 to F3 (`sync/folders.ts`), the tree repair and the purge by the database's time
 * (`sync/purge.ts`) run, in that order. A merge into an open note happens in one synchronous step
 * with the editor, outside its undo history (PLAN 6.3, "Applying to an open note").
 *
 * Talks to: `sync/rest.ts` (requests), `sync/stream.ts` (head events), `sync/format.ts` and
 * `sync/crypto.ts` (seals), `sync/merge.ts`, `sync/folders.ts` and `sync/purge.ts` (rules),
 * `vault/operations.ts` (local items), and its host (open editors, notices, settings, the cursor).
 */

import { PURGE_INTERVAL_MS } from '../config.ts';
import { logEvent } from '../store/log.ts';
import type { ItemRecord } from '../store/schema.ts';
import type { Vault, VaultChange } from '../vault/operations.ts';
import { metaOf } from '../vault/records.ts';
import { OpenError, verifyMovedCheck } from './crypto.ts';
import {
  cycleBreaks,
  f1Restores,
  f2Cancels,
  f3Restores,
  f4Restores,
  folderMustWait,
} from './folders.ts';
import {
  FormatError,
  decodeItem,
  encodeItem,
  encodeTombstone,
  openBlob,
  sealBlob,
  type DecodedItem,
} from './format.ts';
import { conflictName, mergeItem, tombstoneAction, type TombstoneLocal } from './merge.ts';
import { expiredBySync } from './purge.ts';
import { RestFailure, type Rest, type RemoteHead } from './rest.ts';
import { HeadStream } from './stream.ts';

/** The sync chip (PLAN 4.5). */
export type ChipState =
  | { readonly kind: 'off' }
  | { readonly kind: 'synced' }
  | { readonly kind: 'syncing'; readonly count: number }
  | { readonly kind: 'offline'; readonly waiting: number }
  | { readonly kind: 'paused' }
  /** The vault moved to a new key on another device (PLAN 4.5); sync has stopped. */
  | { readonly kind: 'moved' }
  | { readonly kind: 'problem'; readonly message: string };

/** What the chip's details show. */
export interface SyncDetails {
  /** Items whose remote version does not open (PLAN 5.6, I7). */
  readonly unreadable: readonly string[];
  /** Notes over 4,000,000 bytes, kept on this device only (PLAN 5.5). */
  readonly tooLarge: readonly string[];
  /** The last failure, as "request: kind (status)". */
  readonly lastError: string | null;
  /** The answer of `GET head` after the stream failed three times (PLAN 5.8). */
  readonly streamCheck: string | null;
  /** A `moved` marker is set but does not open: reported, not believed (PLAN 6.3, I7). */
  readonly movedInvalid: boolean;
  /** Sync stopped on a problem that Retry may clear (PLAN 4.5). */
  readonly stopped: boolean;
  /** Device time of the last successful catch-up or upload. */
  readonly lastSync: number | null;
}

/** Something the user is told about (PLAN 4.3, 4.5). */
export type SyncNotice =
  /** Two edits of a note overlapped: the note kept this device's text, the copy holds theirs. */
  | { readonly kind: 'conflict'; readonly noteId: string; readonly copyId: string }
  /** F2: this device's deletion of a folder was cancelled because of an item inside. */
  | { readonly kind: 'deletion-cancelled'; readonly folderId: string; readonly itemId: string }
  /** F1 and F3: folders came back out of the Trash because of changes inside them. */
  | { readonly kind: 'folders-restored'; readonly folderIds: readonly string[] };

/** What the engine needs from the page around it. */
export interface EngineHost {
  /** Whether a note is open in an editor (a change to it is caught up after 250 ms, PLAN 5.8). */
  isOpen: (id: string) => boolean;
  /** Waits until no save of an open note is pending or running (PLAN 6.3). */
  flushNote: (id: string) => Promise<void>;
  /** The open editor's current text, or null when the note is not open. Synchronous. */
  editorText: (id: string) => string | null;
  /**
   * Puts a text into an open note's editor as one minimal change, marked remote and outside the
   * undo history (PLAN 6.2, 6.3). The engine stores the same text right after, so the editor's
   * saver has nothing left to save. Synchronous.
   */
  setEditorText: (id: string, text: string) => void;
  /** Stores the cursor, the latest database time seen. */
  saveCursor: (cursor: number) => Promise<void>;
  /** The "Keep items in the Trash for" setting, in days (PLAN 4.13). */
  trashDays: () => number;
  /** Tells the user about a conflict copy or a folder rule. */
  notify: (notice: SyncNotice) => void;
}

/** The requests the engine sends; `Rest` in the app, a simulated database in `tests/sim/`. */
export type Transport = Pick<
  Rest,
  | 'isOnline'
  | 'url'
  | 'getHead'
  | 'getMoved'
  | 'putItem'
  | 'getItem'
  | 'itemsSince'
  | 'allItems'
  | 'getBlob'
>;

/** What one catch-up applied, for the rules that run after it (PLAN 6.3). */
interface Arrived {
  /** Items whose records were applied or merged and that are not deleted forever. */
  readonly items: Set<string>;
  /** Folders whose record marked them deleted. */
  readonly deletedFolders: Set<string>;
}

/** Timing of PLAN 5.8, in ms. */
export interface EngineTiming {
  /** An item uploads once no new save reached it for this long. */
  readonly quiet: number;
  /** …and no later than this after its oldest change not uploaded. */
  readonly maxWait: number;
  /** Catch-up after a head event for a note open in an editor. */
  readonly openNoteCatchUp: number;
  /** Catch-up after any other head event; further events join it. */
  readonly otherCatchUp: number;
  /** Retries after 429, 5xx and network errors; the last one repeats. */
  readonly retries: readonly number[];
  /** Close the stream after the page has been hidden this long. */
  readonly hiddenClose: number;
  /** How long an upload is remembered as this device's own. */
  readonly ownMemory: number;
}

/** The timing of PLAN 5.8. */
export const TIMING: EngineTiming = {
  quiet: 1000,
  maxWait: 10_000,
  openNoteCatchUp: 250,
  otherCatchUp: 20_000,
  retries: [2000, 5000, 15_000, 30_000, 60_000],
  hiddenClose: 60_000,
  ownMemory: 60_000,
};

/** The chip's message for a `moved` marker that does not open (PLAN 6.3, "Catch-up" step 1). */
export const MOVED_INVALID_MESSAGE = "This vault's 'moved' marker is not valid";

/** The chip's message while an item in the database cannot be read (PLAN 4.5, I7). */
export const UNREADABLE_MESSAGE = 'An item in the database could not be read';

/** Message of a write the rules refused for another reason than a conflict (PLAN 5.8). */
export const REFUSED_MESSAGE = 'The database refused a change: check the rules and the key';

/** At most this many blobs download at a time (PLAN 6.3, "Pull" step 3). */
const BLOB_PARALLEL = 2;

/** The sync engine of one vault on this device. */
export class SyncEngine {
  private cursor: number;
  private stopped = false;
  private problem: string | null = null;
  /** True during a reconcile, whose base rule for never-uploaded items differs (PLAN 6.3). */
  private reconciling = false;
  private moved = false;
  private movedInvalid = false;
  private running = false;
  private rerun = false;
  private catchUpWanted = true;
  private uploadAll = false;
  private wakeTimer: ReturnType<typeof setTimeout> | undefined;
  private catchUpTimer: ReturnType<typeof setTimeout> | undefined;
  private catchUpAt = Infinity;
  private retryIndex = 0;
  private retryUntil = 0;
  private streamConnected = false;
  private hiddenTimer: ReturnType<typeof setTimeout> | undefined;
  private purgeTimer: ReturnType<typeof setInterval> | undefined;
  private readonly lastChange = new Map<string, number>();
  private readonly own = new Map<string, number>();
  private readonly unreadable = new Set<string>();
  private readonly tooLarge = new Set<string>();
  private readonly blobQueue: string[] = [];
  private blobsRunning = 0;
  private lastError: string | null = null;
  private streamCheck: string | null = null;
  private lastSync: number | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly stream: HeadStream;
  private unsubscribe: (() => void) | null = null;

  /**
   * @param vault - The vault on this device.
   * @param rest - The REST client of the vault's branch, or a simulated one.
   * @param key - The derived vault key.
   * @param host - Open editors and cursor storage.
   * @param cursor - The cursor stored on this device.
   * @param timing - Delays; PLAN 5.8's by default, shorter in tests.
   * @param clock - Device time in ms.
   */
  constructor(
    private readonly vault: Vault,
    private readonly rest: Transport,
    private readonly key: CryptoKey,
    private readonly host: EngineHost,
    cursor: number,
    private readonly timing: EngineTiming = TIMING,
    private readonly clock: () => number = Date.now,
  ) {
    this.cursor = cursor;
    this.stream = new HeadStream(rest.url('head'), {
      onHead: (head) => this.onHead(head),
      onCancel: () => this.fail('The database closed the change stream; reload to reconnect'),
      onTrouble: () => void this.checkHead(),
      onConnected: (connected) => {
        this.streamConnected = connected;
        this.emit();
      },
    });
  }

  // ----- life cycle ---------------------------------------------------------------------------

  /** Starts syncing: listens to the vault, opens the stream, catches up and uploads. */
  start(): void {
    this.unsubscribe = this.vault.subscribe((change) => this.onVaultChange(change));
    // Items an earlier session could not read stay listed until a readable revision or an
    // overwrite (PLAN 6.3, "Pull" step 2).
    for (const item of this.vault.index.byId.values())
      if (item.unreadable) this.unreadable.add(item.id);
    // Files whose bytes this device does not have yet (an earlier session was interrupted).
    for (const item of this.vault.index.byId.values()) {
      if (item.kind === 'file' && !item.gone && item.rev > 0) this.blobQueue.push(item.id);
    }
    this.pumpBlobs();
    if (typeof document === 'undefined' || document.visibilityState === 'visible')
      this.stream.open();
    this.requestCatchUp(0);
    // PLAN 6.3: the purge runs after each catch-up and once a day while the app stays open.
    this.purgeTimer = setInterval(() => {
      void this.purge()
        .then(() => this.wake())
        .catch((error: unknown) => this.handleFailure(error));
    }, PURGE_INTERVAL_MS);
  }

  /**
   * Stops syncing and waits for a run in progress to end, so no upload of this engine can change
   * the vault afterwards ("Move to a new key" resets every revision next, PLAN 6.3).
   *
   * @returns Resolves once nothing of this engine is running.
   */
  async stopAndWait(): Promise<void> {
    this.stop();
    while (this.running) await new Promise((resolve) => setTimeout(resolve, 5));
  }

  /** Stops syncing: closes the stream and every timer. The vault stays as it is. */
  stop(): void {
    this.stopped = true;
    this.unsubscribe?.();
    this.stream.close();
    clearTimeout(this.wakeTimer);
    clearTimeout(this.catchUpTimer);
    clearTimeout(this.hiddenTimer);
    clearInterval(this.purgeTimer);
    this.emit();
  }

  /**
   * Calls a function whenever the chip's state or details change.
   *
   * @param listener - Called with no arguments.
   * @returns A function that stops the calls.
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  /** The chip's state (PLAN 4.5). */
  get chip(): ChipState {
    if (this.moved) return { kind: 'moved' };
    if (this.problem !== null) return { kind: 'problem', message: this.problem };
    if (this.stopped) return { kind: 'off' };
    // Reported while sync carries on (PLAN 4.5, 6.3).
    if (this.movedInvalid) return { kind: 'problem', message: MOVED_INVALID_MESSAGE };
    if (this.unreadable.size > 0) return { kind: 'problem', message: UNREADABLE_MESSAGE };
    const dirty = this.vault.dirtyItems().filter((i) => this.uploadable(i)).length;
    if (!this.isOnline()) return { kind: 'offline', waiting: dirty };
    if (this.running || dirty > 0 || this.catchUpWanted || this.blobsRunning > 0) {
      return { kind: 'syncing', count: dirty };
    }
    return this.streamConnected || typeof EventSource === 'undefined'
      ? { kind: 'synced' }
      : { kind: 'syncing', count: 0 };
  }

  /** The chip's details. */
  get details(): SyncDetails {
    return {
      unreadable: [...this.unreadable],
      tooLarge: [...this.tooLarge],
      lastError: this.lastError,
      streamCheck: this.streamCheck,
      lastSync: this.lastSync,
      movedInvalid: this.movedInvalid,
      stopped: this.problem !== null,
    };
  }

  private isOnline(): boolean {
    return this.rest.isOnline();
  }

  // ----- events -------------------------------------------------------------------------------

  /** A local change: remember when, so the upload waits for a quiet second (PLAN 5.8). */
  private onVaultChange(change: VaultChange): void {
    if (change.origin !== 'local') {
      this.emit();
      return;
    }
    const now = this.clock();
    for (const id of change.ids) this.lastChange.set(id, now);
    this.wake();
  }

  /** Ctrl+S, the window losing focus, the page hidden, a tab closed: upload now (PLAN 5.8). */
  uploadNow(): void {
    this.uploadAll = true;
    this.wake(0);
  }

  /**
   * Catches up and uploads everything dirty now, and waits until done (Ctrl+S; tests).
   *
   * @returns Resolves when the run finished, or failed and was reported.
   */
  async syncNow(): Promise<void> {
    this.catchUpWanted = true;
    this.uploadAll = true;
    this.retryUntil = 0;
    while (this.running) await new Promise((resolve) => setTimeout(resolve, 5));
    await this.pump();
  }

  /**
   * Waits until no file bytes are downloading or queued.
   *
   * @returns Resolves when the blob queue is empty.
   */
  async blobsDone(): Promise<void> {
    while (this.blobsRunning > 0 || this.blobQueue.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  /** The page became visible, regained focus, or came back online: catch up (PLAN 5.8). */
  resume(): void {
    clearTimeout(this.hiddenTimer);
    if (this.stopped) return;
    this.stream.open();
    this.pumpBlobs();
    this.requestCatchUp(0);
  }

  /** The page was hidden: upload now, and close the stream after 60 s (PLAN 5.8). */
  hidden(): void {
    this.uploadNow();
    clearTimeout(this.hiddenTimer);
    this.hiddenTimer = setTimeout(() => this.stream.close(), this.timing.hiddenClose);
  }

  /** A head event: another device's upload starts a catch-up; this device's own is ignored. */
  private onHead(head: RemoteHead | null): void {
    if (head !== null && this.own.has(`${head.id}:${String(head.rev)}`)) return;
    const delay =
      head !== null && this.host.isOpen(head.id)
        ? this.timing.openNoteCatchUp
        : this.timing.otherCatchUp;
    this.requestCatchUp(delay);
  }

  /** Asks for a catch-up after a delay; an earlier request wins, later events join it. */
  requestCatchUp(delay: number): void {
    const at = this.clock() + delay;
    if (at >= this.catchUpAt) return;
    this.catchUpAt = at;
    clearTimeout(this.catchUpTimer);
    this.catchUpTimer = setTimeout(() => {
      this.catchUpAt = Infinity;
      this.catchUpWanted = true;
      this.wake(0);
    }, delay);
  }

  /** After three stream failures, one plain `GET head` shows the cause (PLAN 5.8). */
  private async checkHead(): Promise<void> {
    try {
      await this.rest.getHead();
      this.streamCheck = 'GET head answered; the stream itself is blocked';
    } catch (error) {
      this.streamCheck = error instanceof Error ? error.message : String(error);
    }
    this.emit();
  }

  // ----- the pump -----------------------------------------------------------------------------

  /** Runs the pump after a delay, or at the next due upload. */
  private wake(delay?: number): void {
    if (this.stopped || this.moved) return;
    clearTimeout(this.wakeTimer);
    const wait = delay ?? this.nextDue();
    if (wait === Infinity) {
      this.emit();
      return;
    }
    this.wakeTimer = setTimeout(() => void this.pump(), Math.max(0, wait));
    this.emit();
  }

  /** Milliseconds until the next item is due to upload, or Infinity. */
  private nextDue(): number {
    const now = this.clock();
    let next = Infinity;
    for (const item of this.vault.dirtyItems()) {
      if (!this.uploadable(item)) continue;
      next = Math.min(next, this.dueAt(item) - now);
    }
    return Math.max(0, next);
  }

  /** When an item is due: a quiet second after its last change, at most 10 s after its oldest. */
  private dueAt(item: ItemRecord): number {
    if (this.uploadAll) return 0;
    const since = item.dirtySince ?? this.clock();
    const last = this.lastChange.get(item.id) ?? since;
    return Math.min(last + this.timing.quiet, since + this.timing.maxWait);
  }

  /** Whether an item may be uploaded now (not unreadable, not too large). */
  private uploadable(item: ItemRecord): boolean {
    return !this.unreadable.has(item.id) && !this.tooLarge.has(item.id);
  }

  /** Catches up if wanted, then uploads what is due, in order. One run at a time. */
  async pump(): Promise<void> {
    if (this.stopped || this.moved || this.problem !== null) return;
    if (this.running) {
      this.rerun = true;
      return;
    }
    if (!this.isOnline()) {
      this.emit();
      return;
    }
    if (this.clock() < this.retryUntil) return;
    this.running = true;
    this.emit();
    try {
      do {
        this.rerun = false;
        if (this.catchUpWanted) {
          this.catchUpWanted = false;
          await this.catchUp();
        }
        // PLAN 6.3: once the vault has moved, nothing more is written under this key.
        if (this.moved) break;
        await this.pushDue();
      } while (this.rerun && !this.stopped && !this.moved);
      this.retryIndex = 0;
      this.lastSync = this.clock();
    } catch (error) {
      this.handleFailure(error);
    } finally {
      this.running = false;
      this.uploadAll = false;
      if (this.problem === null) this.wake();
      this.emit();
    }
  }

  /** Turns a failure into a retry, a stop, or a report (PLAN 5.8, "Responses"). */
  private handleFailure(error: unknown): void {
    if (error instanceof RestFailure) {
      this.lastError = error.message;
      if (error.kind === 'offline') return;
      if (error.kind === 'retry') {
        const delay =
          this.timing.retries[Math.min(this.retryIndex, this.timing.retries.length - 1)] ?? 60_000;
        this.retryIndex += 1;
        this.retryUntil = this.clock() + delay;
        this.catchUpWanted = true;
        clearTimeout(this.wakeTimer);
        this.wakeTimer = setTimeout(() => void this.pump(), delay);
        return;
      }
      this.fail(error.kind === 'refused' ? REFUSED_MESSAGE : `Sync stopped: ${error.message}`);
      return;
    }
    this.fail(`Sync stopped: ${error instanceof Error ? error.message : String(error)}`);
  }

  /** Stops sync with a problem that needs the user (PLAN 5.8: never retried in a loop). */
  private fail(message: string): void {
    this.problem = message;
    void logEvent(
      this.vault.db,
      'error',
      'sync-stopped',
      message.replace(/[A-Za-z0-9]{32,}/g, '<key>'),
    );
    this.emit();
  }

  // ----- push ---------------------------------------------------------------------------------

  /** Uploads every due item, oldest change first (PLAN 5.8, "Order of uploads"). */
  private async pushDue(): Promise<void> {
    // An item that could not upload this round (its bytes are missing) is not tried again in it.
    const tried = new Set<string>();
    for (;;) {
      const next = this.moved || this.stopped ? undefined : this.nextToPush(tried);
      if (next === undefined) return;
      tried.add(next.id);
      await this.pushOne(next.id);
    }
  }

  /** The dirty item due first, in the order of PLAN 5.8, or undefined. */
  private nextToPush(skip: ReadonlySet<string> = new Set()): ItemRecord | undefined {
    const now = this.clock();
    const index = this.vault.index;
    return this.vault
      .dirtyItems()
      .filter(
        (i) =>
          !skip.has(i.id) &&
          this.uploadable(i) &&
          this.dueAt(i) <= now &&
          // PLAN 5.8: a folder's deletion waits for the changes inside it (F3 relies on it).
          !folderMustWait(index, i, (d) => this.uploadable(d)),
      )
      .sort((a, b) => (a.dirtySince ?? 0) - (b.dirtySince ?? 0))[0];
  }

  /**
   * Uploads the next due item, if any (the simulation's "upload one item" step).
   *
   * @returns True when an item was uploaded or its upload was resolved.
   */
  async pushNext(): Promise<boolean> {
    if (this.moved) return false;
    this.uploadAll = true;
    try {
      const next = this.nextToPush();
      if (next === undefined) return false;
      await this.pushOne(next.id);
      return true;
    } finally {
      this.uploadAll = false;
    }
  }

  /** Uploads one item (PLAN 6.3, "Push"). */
  private async pushOne(id: string): Promise<void> {
    if (pendingFolderDeletion(this.vault.index.get(id))) {
      // PLAN 6.3, F3: a folder's deletion carries the latest database time this device has seen.
      // Catch up first, so that time is as late as possible and any change inside that arrives is
      // handled (F2 may cancel the deletion) before the deletion goes up.
      await this.catchUp();
      if (this.moved || !pendingFolderDeletion(this.vault.index.get(id))) return;
      await this.vault.setDeletionSeen(id, this.cursor);
    }
    const source = await this.vault.readForUpload(id);
    if (source === null || !source.item.dirty) return;
    const { item } = source;
    const rev = item.rev + 1;
    let blob: string | null | undefined;
    let record;
    // PLAN 6.3, F4: a folder deleted forever whose deletion to the Trash is not in the database yet
    // first uploads that Trash state, so the catch-up after it can still bring it back when it
    // finds a change inside it that this device had not seen. The tombstone follows.
    const trashFirst =
      item.gone && item.kind === 'folder' && item.rev > 0 && item.base?.deleted !== true;
    try {
      if (trashFirst) {
        record = await encodeItem(
          this.key,
          { ...item, gone: false, deleted: true, deletedAt: item.deletedAt ?? item.updated },
          null,
          rev,
        );
      } else if (item.gone) {
        record = await encodeTombstone(this.key, id, item.kind, rev);
        if (item.kind === 'file') blob = null;
      } else {
        record = await encodeItem(this.key, item, source.text, rev);
        // A new file, or one whose bytes a tombstone removed from the database (PLAN 6.3).
        if (item.kind === 'file' && (item.rev === 0 || item.needsBlob === true)) {
          if (source.bytes === null) return; // Bytes not on this device: nothing to upload yet.
          blob = await sealBlob(this.key, id, source.bytes);
        }
      }
    } catch (error) {
      if (error instanceof RangeError) {
        // PLAN 5.5: a note over the limit stays on this device and the chip says so.
        this.tooLarge.add(id);
        return;
      }
      throw error;
    }
    this.own.set(`${id}:${String(rev)}`, this.clock());
    this.forgetOldOwn();
    try {
      await this.rest.putItem(id, record, blob);
    } catch (error) {
      if (error instanceof RestFailure && error.kind === 'refused') {
        await this.resolveRefusal(id, item);
        return;
      }
      throw error;
    }
    if (trashFirst) {
      await this.vault.markTrashUploaded(id, rev, source);
      await this.catchUp();
      return;
    }
    await this.vault.markUploaded(id, rev, item.seq, source);
    if (item.kind === 'folder' && item.deleted && !item.gone && item.base?.deleted !== true) {
      // PLAN 6.3, F4: a change inside the folder that reached the database just before this
      // deletion was not seen when deleting. Catch up at once, so F4 finds it while this device
      // is still online, before anyone can purge the folder.
      await this.catchUp();
    }
  }

  /** After a 401: another device wrote first, or the rules refused (PLAN 6.3, "Push" step 5). */
  private async resolveRefusal(id: string, item: ItemRecord): Promise<void> {
    const raw = await this.rest.getItem(id);
    const remoteRev =
      raw !== null && typeof raw === 'object' ? (raw as { rev?: unknown }).rev : undefined;
    if (typeof remoteRev === 'number' && remoteRev !== item.rev) {
      const arrived = newArrived();
      await this.pull(id, raw, arrived);
      await this.afterCatchUp(arrived);
      return;
    }
    throw new RestFailure('refused', 'PATCH item', 401);
  }

  /** Forgets own uploads older than a minute (PLAN 5.8, "Own uploads"). */
  private forgetOldOwn(): void {
    const limit = this.clock() - this.timing.ownMemory;
    for (const [k, at] of this.own) if (at < limit) this.own.delete(k);
  }

  // ----- pull ---------------------------------------------------------------------------------

  /** Catch-up (PLAN 6.3): every item changed since the cursor, in `ts` order, then the rules. */
  private async catchUp(): Promise<void> {
    if (!(await this.checkMoved())) return;
    const records = await this.rest.itemsSince(this.cursor);
    const arrived = newArrived();
    await this.applyAll(records, arrived);
    await this.afterCatchUp(arrived);
  }

  /**
   * Catch-up step 1 (PLAN 6.3): a `moved` marker that opens stops sync for good on this key; one
   * that does not open is reported and not believed (I7).
   *
   * @returns False when the vault has moved and nothing more may be done under this key.
   */
  private async checkMoved(): Promise<boolean> {
    const moved = await this.rest.getMoved();
    const check = moved?.check;
    if (typeof check !== 'string') {
      this.movedInvalid = false;
      return true;
    }
    if (await verifyMovedCheck(this.key, check)) {
      this.moved = true;
      this.stream.close();
      clearTimeout(this.wakeTimer);
      clearTimeout(this.catchUpTimer);
      clearInterval(this.purgeTimer);
      void logEvent(this.vault.db, 'warn', 'vault-moved', '');
      this.emit();
      return false;
    }
    if (!this.movedInvalid) void logEvent(this.vault.db, 'warn', 'moved-invalid', '');
    this.movedInvalid = true;
    this.emit();
    return true;
  }

  /**
   * Retry in the chip's details (PLAN 4.5): clears a stop and tries again at once.
   *
   * @returns Nothing; the pump reports what happens next.
   */
  retry(): void {
    if (this.moved) return;
    this.problem = null;
    this.retryIndex = 0;
    this.retryUntil = 0;
    this.catchUpWanted = true;
    if (typeof document === 'undefined' || document.visibilityState === 'visible')
      this.stream.open();
    this.wake(0);
  }

  /**
   * "Overwrite with this device's copy" for an item whose version in the database cannot be read
   * (PLAN 4.5, 6.3 "Pull" step 2): this device's version uploads as the record's revision + 1.
   *
   * @param id - An item listed as unreadable that this device has.
   * @returns Resolves when the upload is queued.
   * @throws RestFailure when the database cannot be reached.
   */
  async overwriteWithLocal(id: string): Promise<void> {
    const raw = await this.rest.getItem(id);
    const rev =
      raw !== null && typeof raw === 'object' ? (raw as { rev?: unknown }).rev : undefined;
    if (typeof rev !== 'number') return;
    if (!(await this.vault.prepareOverwrite(id, rev))) return;
    this.unreadable.delete(id);
    this.uploadNow();
  }

  /**
   * Catches up now, without uploading (the simulation's "catch up" step; tests).
   *
   * @returns Resolves when the records and the rules after them are applied.
   */
  async catchUpNow(): Promise<void> {
    await this.catchUp();
  }

  /**
   * Reconcile (PLAN 6.3, "Reconcile (full)"), for "Connect to my vault", "Repair sync" and a new
   * key: downloads every item with progress, pulls every record, marks every local item the
   * database lacks to upload as new (nothing local is ever deleted because the database lacks it),
   * runs the rules of a catch-up, and uploads. Runs alone: it waits for a running pump to finish.
   *
   * @param progress - Bytes received so far, and the total when known.
   * @returns Resolves when the download is applied and the uploads are queued.
   * @throws RestFailure when the database cannot be reached.
   */
  async reconcile(progress?: (done: number, total: number | null) => void): Promise<void> {
    while (this.running) await new Promise((resolve) => setTimeout(resolve, 5));
    this.running = true;
    this.emit();
    try {
      if (!(await this.checkMoved())) return;
      const records = await this.rest.allItems(progress);
      const arrived = newArrived();
      this.reconciling = true;
      try {
        await this.applyAll(records, arrived);
      } finally {
        this.reconciling = false;
      }
      await this.vault.prepareMissing(new Set(Object.keys(records)));
      await this.afterCatchUp(arrived);
      this.lastSync = this.clock();
    } finally {
      this.running = false;
      this.emit();
    }
    this.uploadNow();
  }

  /** Applies records in `ts` order, in chunks that yield, and moves the cursor. */
  private async applyAll(records: Record<string, unknown>, arrived: Arrived): Promise<void> {
    const entries = Object.entries(records).sort(([, a], [, b]) => tsOf(a) - tsOf(b));
    let count = 0;
    for (const [id, raw] of entries) {
      await this.pull(id, raw, arrived);
      count += 1;
      // PLAN 6.3, "Performance": yield every 50 items so no task blocks input.
      if (count % 50 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const max = entries.reduce((m, [, raw]) => Math.max(m, tsOf(raw)), this.cursor);
    if (max > this.cursor) {
      this.cursor = max;
      await this.host.saveCursor(max);
    }
  }

  /**
   * What runs when all the records of a catch-up are applied (PLAN 6.3): the folder rules (F1 to
   * F4), the tree repair and the purge, in that order.
   */
  private async afterCatchUp(arrived: Arrived): Promise<void> {
    // F2 first: a cancelled deletion is never uploaded, so F1 and F3 must not see it as one.
    const cancels = f2Cancels(this.vault.index, arrived.items);
    if (cancels.size > 0) {
      await this.vault.cancelDeletions(cancels.keys());
      for (const [folderId, itemId] of cancels)
        this.host.notify({ kind: 'deletion-cancelled', folderId, itemId });
    }
    const index = this.vault.index;
    const restore = new Set([
      ...f1Restores(index, arrived.deletedFolders),
      ...f3Restores(index),
      ...f4Restores(index, arrived.items),
    ]);
    if (restore.size > 0) {
      await this.vault.restoreFolders(restore);
      this.host.notify({ kind: 'folders-restored', folderIds: [...restore] });
    }
    const breaks = cycleBreaks(this.vault.index);
    if (breaks.length > 0) await this.vault.moveToRoot(breaks);
    await this.purge();
  }

  /** Deletes forever what stayed in the Trash past the setting, by the database's time (I9). */
  private async purge(): Promise<void> {
    const expired = expiredBySync(this.vault.index, this.cursor, this.host.trashDays());
    if (expired.length > 0) await this.vault.deleteForever(expired);
  }

  /**
   * Applies one record from the database (PLAN 6.3, "Pull").
   *
   * @param id - The item.
   * @param raw - The record as parsed.
   * @param arrived - Collects what the rules after the catch-up need; a fresh one by default.
   * @returns Resolves when applied, merged, skipped or reported.
   */
  async pull(id: string, raw: unknown, arrived: Arrived = newArrived()): Promise<void> {
    if (raw === null || typeof raw !== 'object') return;
    const rec = raw as { rev?: unknown; ts?: unknown };
    const rev = typeof rec.rev === 'number' ? rec.rev : 0;
    const ts = typeof rec.ts === 'number' ? rec.ts : 0;
    const local = this.vault.index.get(id);
    if (local !== undefined && rev < local.rev) return;
    if (local !== undefined && rev === local.rev) {
      // Step 1: applying a record twice changes nothing; only the server time is new to us.
      if (local.ts !== ts) await this.vault.setSyncFields(id, { ts });
      return;
    }
    let decoded;
    try {
      decoded = await decodeItem(this.key, id, raw);
    } catch (error) {
      if (error instanceof OpenError || error instanceof FormatError) {
        // Step 2 and I7: never applied, a tombstone included; the local copy stays and the chip
        // reports it.
        this.unreadable.add(id);
        if (local !== undefined) await this.vault.setSyncFields(id, { unreadable: true });
        void logEvent(this.vault.db, 'warn', 'record-unreadable', `${id} ${error.name}`);
        this.emit();
        return;
      }
      throw error;
    }
    this.unreadable.delete(id);
    if (decoded.gone) {
      await this.pullTombstone(id, decoded.kind, rev, ts, arrived);
      return;
    }
    if (decoded.kind === 'folder' && decoded.deleted) arrived.deletedFolders.add(id);
    if (local === undefined || (local.gone && !local.dirty)) {
      // Step 3: new here (or deleted forever here and brought back elsewhere): create it.
      await this.vault.applyRemote(
        id,
        decoded.kind,
        rev,
        ts,
        decoded.meta,
        decoded.text,
        decoded.size,
      );
      arrived.items.add(id);
      if (decoded.kind === 'file') this.queueBlob(id);
      return;
    }
    await this.pullInto(id, decoded);
    if (this.vault.index.get(id)?.gone !== true) arrived.items.add(id);
  }

  /**
   * Steps 4 and 5 of "Pull" for an item this device has: replace a clean item, merge a dirty one.
   * For an open note this is one synchronous step from reading the editor's text to queueing the
   * write (PLAN 6.3, "Applying to an open note").
   */
  private async pullInto(
    id: string,
    decoded: Extract<DecodedItem, { gone: false }>,
  ): Promise<void> {
    const hasText = decoded.text !== null;
    const open = decoded.kind === 'note' && this.host.isOpen(id);
    if (open) await this.host.flushNote(id);
    const stored = hasText ? await this.vault.db.get('texts', id) : undefined;
    // From here to the vault calls: no await, so no keystroke lands between "ours" and the write.
    const item = this.vault.index.get(id);
    if (item === undefined || decoded.rev <= item.rev) return;
    const storedText = stored?.text ?? null;
    const ours = (open ? this.host.editorText(id) : null) ?? storedText;
    const remote = {
      rev: decoded.rev,
      ts: decoded.ts,
      meta: decoded.meta,
      text: decoded.text,
      size: decoded.size,
    };
    if (!item.dirty && !item.gone && ours === storedText) {
      // Step 4: a clean item takes the record; a note's old text is snapshotted first when the
      // 10-minute rule allows (PLAN 4.3).
      if (ours !== null && decoded.text !== null && ours !== decoded.text) {
        this.snapshot(id, ours, 'remote', false);
        if (open) this.host.setEditorText(id, decoded.text);
      }
      await this.vault.applyRemote(
        id,
        decoded.kind,
        remote.rev,
        remote.ts,
        remote.meta,
        remote.text,
        remote.size,
      );
      if (decoded.kind === 'file') this.queueBlob(id);
      return;
    }
    // Step 5: merge against the base. A clean item whose editor holds typing not saved yet merges
    // too, with its stored text as the base.
    let baseMeta = item.dirty ? item.base : metaOf(item);
    let baseText = item.dirty ? (stored?.baseText ?? storedText) : storedText;
    if (item.rev === 0 && this.reconciling) {
      // Reconcile (PLAN 6.3, step 3): an item not uploaded under this key merges with the record,
      // with its base text if it is dirty, or its own text if it is clean, because a clean item's
      // text is the last version it synced.
      baseMeta = item.base ?? (item.dirty ? null : metaOf(item));
      // A dirty item that never synced anywhere (no `base`, as a note made here before connecting,
      // or a guide note made on both sides with its fixed id, PLAN 7 M11) has no common ancestor:
      // an empty one makes any disagreement a conflict copy rather than a loss (I5), and equal
      // texts merge cleanly. With a `base` and no `baseText`, the text did not change here.
      baseText = item.dirty ? (stored?.baseText ?? (item.base === null ? '' : null)) : storedText;
    } else if (item.rev === 0) {
      // This device never recorded an upload of the item, yet the database has it: its upload
      // reached the database and the page closed before the local commit. Revision 1 is exactly
      // that upload, so it is the base and the edits made since win. A later revision was built on
      // it by another device; the base is then unknown, and an empty one makes any disagreement a
      // conflict copy rather than a loss (I5).
      const own = decoded.rev === 1;
      baseMeta = own ? decoded.meta : null;
      baseText = decoded.text === null ? null : own ? decoded.text : '';
    }
    const outcome = mergeItem({
      kind: decoded.kind,
      baseMeta,
      baseText,
      ours: { meta: metaOf(item), text: ours },
      oursGone: item.gone,
      theirs: { meta: decoded.meta, text: decoded.text },
    });
    // PLAN 4.3: a merge always snapshots the text first.
    if (ours !== null && decoded.kind === 'note') this.snapshot(id, ours, 'merge', true);
    if (open && outcome.result === 'keep' && outcome.text !== null && outcome.text !== ours)
      this.host.setEditorText(id, outcome.text);
    const copyName =
      outcome.conflictText === null
        ? null
        : conflictName(outcome.meta.name, new Date(this.clock()), decoded.meta.device);
    const copyId = await this.vault.applyMerge(id, remote, outcome, copyName);
    if (copyId !== null) this.host.notify({ kind: 'conflict', noteId: id, copyId });
    if (decoded.kind === 'file' && outcome.result === 'keep') this.queueBlob(id);
  }

  /** A tombstone that opened (PLAN 6.3, "Deleted forever"). */
  private async pullTombstone(
    id: string,
    kind: ItemRecord['kind'],
    rev: number,
    ts: number,
    arrived: Arrived,
  ): Promise<void> {
    if (kind === 'note' && this.host.isOpen(id)) await this.host.flushNote(id);
    const item = this.vault.index.get(id);
    let local: TombstoneLocal | undefined;
    if (item !== undefined) {
      const stored = item.kind === 'note' ? await this.vault.db.get('texts', id) : undefined;
      const base = item.base;
      const textEdited =
        stored !== undefined && stored.baseText !== null && stored.baseText !== stored.text;
      const edited =
        item.dirty &&
        !item.gone &&
        (base === null || base.name !== item.name || base.parent !== item.parent || textEdited);
      local = {
        kind: item.kind,
        gone: item.gone,
        edited,
        inTrash: this.vault.index.inTrash(id),
        hasBytes: item.kind !== 'file' || (await this.vault.readFile(id)) !== null,
      };
    }
    const action = tombstoneAction(local);
    await this.vault.applyTombstone(id, kind, rev, ts, action);
    // A folder that only moved to the Trash here is a folder deletion that arrived: rule F1 brings
    // it back when this device has changes inside it that are not uploaded yet.
    if (action === 'trash' && kind === 'folder') arrived.deletedFolders.add(id);
  }

  /**
   * Queues a snapshot without waiting for it (it must be queued in the same synchronous step as
   * the write that follows). A failed snapshot is logged; it never stops sync.
   */
  private snapshot(id: string, text: string, reason: 'remote' | 'merge', force: boolean): void {
    this.vault.snapshot(id, text, reason, force).catch((error: unknown) => {
      void logEvent(
        this.vault.db,
        'warn',
        'snapshot-failed',
        error instanceof Error ? error.name : '',
      );
    });
  }

  /** Queues a file's bytes for download. */
  private queueBlob(id: string): void {
    this.blobQueue.push(id);
    this.pumpBlobs();
  }

  /** Downloads files' bytes in the background, two at a time (PLAN 6.3, "Pull" step 3). */
  private pumpBlobs(): void {
    if (!this.isOnline()) return;
    while (this.blobsRunning < BLOB_PARALLEL && this.blobQueue.length > 0) {
      const id = this.blobQueue.shift();
      if (id === undefined) return;
      // Counted as running from the moment it leaves the queue, so "nothing pending" is never
      // reported while a download is about to start.
      this.blobsRunning += 1;
      this.emit();
      void this.fetchBlob(id).finally(() => {
        this.blobsRunning -= 1;
        this.emit();
        this.pumpBlobs();
      });
    }
  }

  /** Downloads, opens and stores one file's bytes. A failure leaves it for the next session. */
  private async fetchBlob(id: string): Promise<void> {
    const item = this.vault.index.get(id);
    if (item === undefined || item.gone || (await this.vault.readFile(id)) !== null) return;
    try {
      const sealed = await this.rest.getBlob(id);
      if (sealed === null) return;
      const bytes = await openBlob(this.key, id, sealed, item.sha256);
      await this.vault.putFileBytes(id, new Blob([bytes], { type: item.mime ?? '' }));
    } catch (error) {
      void logEvent(
        this.vault.db,
        'warn',
        'blob-download-failed',
        `${id} ${error instanceof Error ? error.name : ''}`,
      );
    }
  }
}

/** Whether an item is a folder whose deletion (to the Trash) has not reached the database yet. */
function pendingFolderDeletion(item: ItemRecord | undefined): boolean {
  return (
    item !== undefined &&
    item.kind === 'folder' &&
    item.dirty &&
    item.deleted &&
    item.rev > 0 &&
    item.base?.deleted !== true
  );
}

/** An empty record of what a catch-up applied. */
function newArrived(): Arrived {
  return { items: new Set(), deletedFolders: new Set() };
}

/** The `ts` of a raw record, or 0. */
function tsOf(raw: unknown): number {
  return raw !== null && typeof raw === 'object' && typeof (raw as { ts?: unknown }).ts === 'number'
    ? (raw as { ts: number }).ts
    : 0;
}
