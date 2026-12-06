/**
 * "Move to a new key" (PLAN 4.5; PLAN 6.3, "Move to a new key"): a new key, salt and passphrase,
 * everything on this device uploaded under the new key, and the old key marked as moved, so other
 * devices stop syncing and ask for the new key.
 *
 * The steps, in the plan's order:
 * 1. Generate a key, derive the new vault key from the new passphrase, `PUT info` under it.
 * 2. Stop the old key's engine (waiting for an upload in flight), then set every local item's
 *    `rev` to 0, keeping `base` and `baseText`, and mark everything dirty.
 * 3. Switch this device to the new key (the host stores it, with the old key still remembered as
 *    "to be marked"), and upload everything, with progress.
 * 4. `PUT moved` under the old key, sealed with the old vault's key. A marker already there means
 *    the rules refuse it: the other devices will not be told by themselves.
 * 5. The caller shows the new key with Copy.
 *
 * When the uploads cannot finish (offline, a sync problem), step 4 waits: the old key stays
 * remembered on this device and `markOldKey` is offered again in Settings → Sync. Writing the
 * marker before this device's copy is in the new vault would send other devices to an incomplete
 * vault.
 *
 * Talks to: `sync/keys.ts`, `sync/crypto.ts`, `sync/rest.ts`, `sync/engine.ts`,
 * `vault/operations.ts`. The orchestration with the session is in `app/boot.ts`.
 */

import { makeMovedCheck } from './crypto.ts';
import { createVault, newSyncKey, type Unlocked } from './keys.ts';
import { RestFailure, type Rest } from './rest.ts';
import type { SyncEngine } from './engine.ts';
import type { Vault } from '../vault/operations.ts';

/** What became of the old key's `moved` marker (step 4). */
export type OldKeyState =
  /** Written: other devices will show "Moved · new key needed". */
  | 'marked'
  /** A marker was already there; other devices must be given the new key by hand. */
  | 'already'
  /** Not written yet: this device's uploads did not finish. */
  | 'pending';

/** What the move needs from its caller. */
export interface MoveHost {
  /** The REST client of a key. */
  rest(key: string): Rest;
  /** Stops the old key's engine and waits for its run in progress to end. */
  stopOld(): Promise<void>;
  /**
   * Stores the new key on this device (key, salt, derived key, a cursor of 0) and remembers the
   * old key as not yet marked; returns an engine on the new key, not started.
   */
  switchTo(key: string, unlocked: Unlocked): Promise<SyncEngine>;
  /** Forgets the old key once its marker is written or refused. */
  forgetOld(): Promise<void>;
}

/** The old key's REST client and vault key, which seal and write its `moved` marker. */
export interface OldKey {
  readonly rest: Rest;
  readonly key: CryptoKey;
}

/** Uploads done so far, out of the items to upload. */
export type MoveProgress = (done: number, total: number) => void;

/**
 * Moves this device's vault to a new key (PLAN 6.3, steps 1 to 4).
 *
 * @param vault - The vault on this device.
 * @param old - The old key's REST client and vault key, to seal and write the marker.
 * @param passphrase - The new passphrase, at least 12 characters.
 * @param host - Stops, stores and switches (see `MoveHost`).
 * @param progress - Called as uploads finish.
 * @returns The new key, its engine (started), and the old key's state.
 * @throws RangeError for a short passphrase; RestFailure when the new `info` cannot be written,
 *   before anything on this device has changed.
 */
export async function moveToNewKey(
  vault: Vault,
  old: OldKey,
  passphrase: string,
  host: MoveHost,
  progress: MoveProgress = () => undefined,
): Promise<{ key: string; engine: SyncEngine; old: OldKeyState }> {
  // Step 1. Nothing local changes until the new vault exists, so a failure here leaves the device
  // syncing with its old key as before.
  const key = newSyncKey();
  const unlocked = await createVault(host.rest(key), passphrase);
  // Step 2.
  await host.stopOld();
  await vault.resetSync();
  await vault.prepareMissing(new Set());
  // Step 3.
  const engine = await host.switchTo(key, unlocked);
  const total = vault.dirtyItems().length;
  const report = (): void => progress(total - vault.dirtyItems().length, total);
  const unsubscribe = engine.subscribe(report);
  report();
  try {
    engine.start();
    await engine.syncNow();
  } finally {
    unsubscribe();
  }
  // Step 4, only once this device's copy is complete under the new key.
  const done = engine.chip.kind === 'synced' || engine.chip.kind === 'syncing';
  if (!done || vault.dirtyItems().length > 0) return { key, engine, old: 'pending' };
  return { key, engine, old: await markOldKey(old, host) };
}

/**
 * Step 4 of the move: writes the old key's `moved` marker, sealed with the old vault's key, and
 * forgets the old key on this device. Also offered again later when the uploads had not finished.
 *
 * @param old - The old key's REST client and vault key.
 * @param host - Forgets the old key.
 * @returns `marked`, or `already` when the rules refused a second marker.
 * @throws RestFailure when the database cannot be reached (the old key stays remembered).
 */
export async function markOldKey(
  old: OldKey,
  host: Pick<MoveHost, 'forgetOld'>,
): Promise<OldKeyState> {
  let state: OldKeyState = 'marked';
  try {
    await old.rest.putMoved(await makeMovedCheck(old.key));
  } catch (error) {
    // PLAN 6.3 step 4: the rules refuse a marker when one is already there.
    if (!(error instanceof RestFailure && error.kind === 'refused')) throw error;
    state = 'already';
  }
  await host.forgetOld();
  return state;
}
