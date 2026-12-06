/**
 * Start-up (PLAN 4.1, 4.16, 5.3): opens the database, decides between the welcome screen and the
 * vault, and builds the running session.
 *
 * Order: open IndexedDB (refusing data from a newer version), read this device's vault mode,
 * then load metadata, settings and the workspace (start-up never reads note texts other than those
 * of open tabs), apply the appearance, and purge Trash items past their time.
 *
 * Also the flows of the welcome screen and of Settings → Sync: start a synced vault (with the guide
 * notes of PLAN 7 M11, as "Use only on this device" has), connect, resume, check or forget the
 * passphrase, disconnect, move to a new key, and remove all data.
 *
 * Talks to: `store/db.ts`, `vault/operations.ts`, `vault/guides/`, `settings/store.ts`,
 * `settings/apply.ts`, `workspace/store.ts`, `autosave/controller.ts`, `device.ts`, `store/log.ts`,
 * `sync/` (keys, REST, engine, moving to a new key).
 */

import { SaveRegistry } from '../autosave/controller.ts';
import { PURGE_INTERVAL_MS } from '../config.ts';
import { defaultDeviceName } from '../device.ts';
import { applyAppearance } from '../settings/apply.ts';
import { SettingsStore } from '../settings/store.ts';
import { deleteDB } from 'idb';
import { DB_NAME, openVault, writeTx, type VaultDb } from '../store/db.ts';
import { logEvent } from '../store/log.ts';
import { requestPersistence } from '../store/persist.ts';
import { readNumber, writeState } from '../store/state.ts';
import { SyncEngine } from '../sync/engine.ts';
import {
  createVault,
  keyFingerprint,
  newSyncKey,
  unlockVault,
  type Unlocked,
  type UnlockProblem,
} from '../sync/keys.ts';
import { Rest, channelEndpoint } from '../sync/rest.ts';
import { markOldKey, moveToNewKey, type MoveHost, type OldKeyState } from '../sync/moveKey.ts';
import { SCHEMA_VERSION } from '../config.ts';
import { newId } from '../vault/ids.ts';
import { loadGuides } from '../vault/guides/index.ts';
import { Vault } from '../vault/operations.ts';
import { loadWorkspace, WorkspaceSaver } from '../workspace/store.ts';
import type { Notices } from './notices.svelte.ts';
import { Session } from './session.svelte.ts';

/** Where start-up ended. */
export type BootResult =
  | { readonly kind: 'welcome'; readonly db: VaultDb }
  | { readonly kind: 'ready'; readonly session: Session }
  | { readonly kind: 'newer' }
  | { readonly kind: 'unavailable'; readonly error: string };

/** How this device uses its vault (`state.vaultMode`, PLAN 4.5). */
export type VaultMode = 'local' | 'synced';

/**
 * Opens the database and, if this device already has a vault, the session.
 *
 * @param notices - The snackbar.
 * @returns What to show.
 */
export async function boot(notices: Notices): Promise<BootResult> {
  const opened = await openVault();
  if (opened.kind === 'newer') return { kind: 'newer' };
  if (opened.kind === 'unavailable') return { kind: 'unavailable', error: opened.error };
  const db = opened.db;
  const mode = (await db.get('state', 'vaultMode'))?.value;
  if (mode === undefined) return { kind: 'welcome', db };
  return { kind: 'ready', session: await startSession(db, notices) };
}

/**
 * "Use only on this device for now" (PLAN 4.5): records this device's id, name and vault mode,
 * then starts the session.
 *
 * @param db - The open database.
 * @param notices - The snackbar.
 * @returns The running session.
 */
export async function startLocalVault(db: VaultDb, notices: Notices): Promise<Session> {
  const deviceName = await defaultDeviceName();
  const tx = writeTx(db, ['state']);
  const state = tx.objectStore('state');
  await Promise.all([
    state.put({ name: 'deviceId', value: newId() }),
    state.put({ name: 'deviceName', value: deviceName }),
    state.put({ name: 'schemaVersion', value: SCHEMA_VERSION }),
    state.put({ name: 'vaultMode', value: 'local' satisfies VaultMode }),
    tx.done,
  ]);
  await logEvent(db, 'info', 'vault-created', 'local');
  return startSession(db, notices, true);
}

/**
 * Loads the vault, the settings and the workspace, and applies the appearance.
 *
 * @param db - The open database.
 * @param notices - The snackbar.
 * @param newVault - A vault just started from the welcome screen: it gets the guide notes
 *   (PLAN 7, M11) before sync starts, so they upload with it.
 * @returns The running session.
 */
async function startSession(db: VaultDb, notices: Notices, newVault = false): Promise<Session> {
  const stored = (await db.get('state', 'deviceName'))?.value;
  // A holder, so a rename in Settings → Sync applies to every later change (PLAN 4.13).
  const device = {
    name: typeof stored === 'string' && stored !== '' ? stored : await defaultDeviceName(),
  };
  const vault = await Vault.load(db, () => device.name);
  if (newVault) await vault.addGuides(await loadGuides());
  const settings = await SettingsStore.load(vault);
  applyAppearance(settings.current, document.documentElement);
  settings.subscribe((s) => applyAppearance(s, document.documentElement));
  const session = new Session(
    vault,
    settings,
    new WorkspaceSaver(db),
    new SaveRegistry(),
    await loadWorkspace(db),
    notices,
    device,
  );
  // PLAN 4.3, 6.3: purge at start and once a day while open. With sync off, by the device clock;
  // with sync on (paused included), the engine purges by the database's time and the device clock
  // is never used (I9).
  const synced = (await db.get('state', 'vaultMode'))?.value === 'synced';
  const purge = (): void => {
    if (session.syncKey !== null || session.sync !== null) return;
    vault.purgeExpired(settings.current.trashDays).catch((error: unknown) => {
      void logEvent(db, 'error', 'purge-failed', error instanceof Error ? error.name : '');
    });
  };
  if (!synced) purge();
  setInterval(purge, PURGE_INTERVAL_MS);
  await session.loadExportState();
  session.pendingMove = (await db.get('state', 'movedFrom')) !== undefined;
  if (synced) await attachSync(session, db, true);
  // PLAN 4.16: at every start until granted. Never awaited: start-up does not wait for it.
  void requestPersistence(db).then((state) => (session.persistState = state));
  return session;
}

/**
 * Starts the sync engine of a synced vault (PLAN 6.3): reads the key, the salt, the derived key
 * and the cursor of this device, and connects the engine to the session.
 *
 * @param session - The running session.
 * @param db - The open database.
 * @param start - Start at once (catch up and upload); false when the caller downloads first.
 * @returns The engine, or null when this device has no derived key (the passphrase was forgotten
 *   on this device, PLAN 4.5: sync pauses until it is typed again, from M3c).
 */
export async function attachSync(
  session: Session,
  db: VaultDb,
  start: boolean,
): Promise<SyncEngine | null> {
  const key = (await db.get('state', 'key'))?.value;
  const salt = (await db.get('state', 'salt'))?.value;
  if (typeof key !== 'string' || typeof salt !== 'string') return null;
  const stored = await db.get('keys', salt);
  if (stored === undefined) {
    // PLAN 4.5: the passphrase was forgotten on this device; sync pauses until it is typed again.
    session.syncKey = key;
    session.chip = { kind: 'paused' };
    return null;
  }
  const cursor = await readNumber(db, 'cursor');
  const engine = new SyncEngine(
    session.vault,
    new Rest(channelEndpoint(key)),
    stored.key,
    {
      isOpen: (id) => session.isOpenInEditor(id),
      flushNote: (id) => session.flushNote(id),
      editorText: (id) => session.editorText(id),
      setEditorText: (id, text) => session.setEditorText(id, text),
      saveCursor: (value) => writeState(db, 'cursor', value),
      trashDays: () => session.settings.trashDays,
      notify: (notice) => session.onSyncNotice(notice),
    },
    cursor ?? 0,
  );
  session.attachSync(engine, key);
  if (start) engine.start();
  return engine;
}

/**
 * Stores what a synced device keeps (PLAN 5.3, 5.4): key, salt, derived key, mode, name; after a
 * move to a new key, also the old key and salt whose `moved` marker is still to be written.
 */
async function storeSyncState(
  db: VaultDb,
  key: string,
  unlocked: Unlocked,
  deviceName: string,
  movedFrom?: { readonly key: string; readonly salt: string },
): Promise<void> {
  // Hashed before the transaction: a transaction closes if the page awaits anything else.
  const fingerprint = await keyFingerprint(key);
  const tx = writeTx(db, ['state', 'keys']);
  const state = tx.objectStore('state');
  const existingId = await state.get('deviceId');
  await Promise.all([
    existingId === undefined ? state.put({ name: 'deviceId', value: newId() }) : Promise.resolve(),
    state.put({ name: 'deviceName', value: deviceName }),
    state.put({ name: 'schemaVersion', value: SCHEMA_VERSION }),
    state.put({ name: 'key', value: key }),
    state.put({ name: 'lastKeyHash', value: fingerprint }),
    state.put({ name: 'salt', value: unlocked.salt }),
    state.put({ name: 'cursor', value: 0 }),
    state.put({ name: 'vaultMode', value: 'synced' satisfies VaultMode }),
    tx.objectStore('keys').put({ salt: unlocked.salt, key: unlocked.key }),
    movedFrom === undefined
      ? Promise.resolve()
      : state.put({ name: 'movedFrom', value: movedFrom }),
    tx.done,
  ]);
}

/** The choices of the sync forms. */
export interface SyncChoice {
  readonly deviceName: string;
  readonly passphrase: string;
}

/**
 * "Start a new synced vault" (PLAN 4.5): makes a key, writes `info`, and uploads every note
 * already on this device. Works from the welcome screen (no session yet) and from Settings → Sync
 * (a local vault already open).
 *
 * @param db - The open database.
 * @param notices - The snackbar.
 * @param choice - Device name and passphrase.
 * @param session - The running session, when starting from Settings.
 * @returns The session and the new key, to show with Copy.
 * @throws RangeError for a short passphrase; RestFailure when the database cannot be reached.
 */
export async function startSyncedVault(
  db: VaultDb,
  notices: Notices,
  choice: SyncChoice,
  session?: Session,
): Promise<{ session: Session; key: string }> {
  const key = newSyncKey();
  const unlocked = await createVault(new Rest(channelEndpoint(key)), choice.passphrase);
  await storeSyncState(db, key, unlocked, choice.deviceName);
  await logEvent(db, 'info', 'vault-created', 'synced');
  if (session !== undefined) {
    await attachSync(session, db, true);
    return { session, key };
  }
  // startSession attaches and starts the engine, because the mode is now `synced`; the new
  // vault's guide notes upload with it.
  return { session: await startSession(db, notices, true), key };
}

/**
 * "Connect to my vault" from the welcome screen, for a device with no vault yet (PLAN 4.5; a device
 * with notes connects from Settings → Sync, `connectHere`): checks the passphrase against `info`
 * first, then downloads the vault with progress.
 *
 * @param db - The open database.
 * @param notices - The snackbar.
 * @param key - The sync key, as read by `readSyncKey`.
 * @param choice - Device name and passphrase.
 * @param progress - Bytes downloaded so far, and the total when known.
 * @returns The running session, or why the vault could not be opened.
 * @throws RestFailure when the database cannot be reached.
 */
export async function connectVault(
  db: VaultDb,
  notices: Notices,
  key: string,
  choice: SyncChoice,
  progress: (done: number, total: number | null) => void,
): Promise<Session | { problem: UnlockProblem }> {
  const unlocked = await unlockVault(new Rest(channelEndpoint(key)), choice.passphrase);
  if ('problem' in unlocked) return unlocked;
  await storeSyncState(db, key, unlocked, choice.deviceName);
  await writeState(db, 'vaultMode', 'local' satisfies VaultMode);
  const session = await startSession(db, notices);
  await writeState(db, 'vaultMode', 'synced' satisfies VaultMode);
  const engine = await attachSync(session, db, false);
  await engine?.reconcile(progress);
  engine?.start();
  return session;
}

/**
 * "Connect to my vault" from Settings → Sync on a device that already has notes (PLAN 4.5, 6.3),
 * and connecting with the new key after the vault moved to it on another device (the old key's
 * engine is stopped first): checks the passphrase against `info` first; a key other than the one
 * this device last used
 * resets every item's revision; then reconcile merges the vault with the notes here, uploads what
 * the vault lacks, and deletes nothing.
 *
 * @param session - The running session (sync off, or moved).
 * @param db - The open database.
 * @param key - The sync key, as read by `readSyncKey`.
 * @param choice - Device name and passphrase.
 * @param progress - Bytes downloaded so far, and the total when known.
 * @returns Null when connected, or why the vault could not be opened.
 * @throws RestFailure when the database cannot be reached.
 */
export async function connectHere(
  session: Session,
  db: VaultDb,
  key: string,
  choice: SyncChoice,
  progress: (done: number, total: number | null) => void,
): Promise<{ problem: UnlockProblem } | null> {
  const unlocked = await unlockVault(new Rest(channelEndpoint(key)), choice.passphrase);
  if ('problem' in unlocked) return unlocked;
  // A device whose vault moved to a new key still has the old key's engine, stopped for good
  // (PLAN 6.3, "Move to a new key" step 5): it goes before the new key's revisions are reset.
  if (session.sync !== null) {
    await session.sync.stopAndWait();
    session.detachSync();
  }
  const last = (await db.get('state', 'lastKeyHash'))?.value;
  if (last !== (await keyFingerprint(key))) await session.vault.resetSync();
  await storeSyncState(db, key, unlocked, choice.deviceName);
  await logEvent(db, 'info', 'vault-connected', 'from settings');
  const engine = await attachSync(session, db, false);
  await engine?.reconcile(progress);
  engine?.start();
  return null;
}

/** The old key of this device, read for "Move to a new key", or null when it cannot be used. */
async function currentKey(
  db: VaultDb,
): Promise<{ key: string; salt: string; cryptoKey: CryptoKey } | null> {
  const key = (await db.get('state', 'key'))?.value;
  const salt = (await db.get('state', 'salt'))?.value;
  if (typeof key !== 'string' || typeof salt !== 'string') return null;
  const stored = await db.get('keys', salt);
  return stored === undefined ? null : { key, salt, cryptoKey: stored.key };
}

/** The move's host (`sync/moveKey.ts`) for the running session. */
function moveHost(
  session: Session,
  db: VaultDb,
  old: { readonly key: string; readonly salt: string },
): MoveHost {
  return {
    rest: (key) => new Rest(channelEndpoint(key)),
    stopOld: async () => {
      await session.sync?.stopAndWait();
      session.detachSync();
    },
    switchTo: async (key, unlocked) => {
      await storeSyncState(db, key, unlocked, session.deviceName, old);
      session.pendingMove = true;
      const engine = await attachSync(session, db, false);
      if (engine === null) throw new Error('the new key was not stored');
      return engine;
    },
    forgetOld: () => forgetOldKey(session, db, old.salt),
  };
}

/** Forgets the old key after its marker is written: its state and its derived key. */
async function forgetOldKey(session: Session, db: VaultDb, oldSalt: string): Promise<void> {
  const tx = writeTx(db, ['state', 'keys']);
  await Promise.all([
    tx.objectStore('state').delete('movedFrom'),
    tx.objectStore('keys').delete(oldSalt),
    tx.done,
  ]);
  session.pendingMove = false;
}

/**
 * "Move to a new key" in Settings → Sync (PLAN 4.5, 6.3): a new key and passphrase, everything on
 * this device uploaded under it, and the old key marked as moved.
 *
 * @param session - The running session, syncing.
 * @param db - The open database.
 * @param passphrase - The new passphrase.
 * @param progress - Items uploaded so far, and how many in all.
 * @returns The new key, to show with Copy, and what became of the old key's marker.
 * @throws RangeError for a short passphrase; Error when sync is paused here (no derived key, so
 *   the marker could not be sealed); RestFailure when the database cannot be reached before
 *   anything changed.
 */
export async function moveVaultToNewKey(
  session: Session,
  db: VaultDb,
  passphrase: string,
  progress: (done: number, total: number) => void,
): Promise<{ key: string; old: OldKeyState }> {
  const old = await currentKey(db);
  if (old === null) throw new Error('sync is paused on this device');
  await session.saves.flushAll();
  await logEvent(db, 'info', 'key-move-started', '');
  const result = await moveToNewKey(
    session.vault,
    { rest: new Rest(channelEndpoint(old.key)), key: old.cryptoKey },
    passphrase,
    moveHost(session, db, old),
    progress,
  );
  await logEvent(db, 'info', 'key-moved', result.old);
  return { key: result.key, old: result.old };
}

/**
 * Writes the old key's `moved` marker when the move could not do it (PLAN 6.3 step 4): the
 * uploads under the new key had not finished. Offered in Settings → Sync while it is pending.
 *
 * @param session - The running session.
 * @param db - The open database.
 * @returns The marker's state; `pending` while this device still has changes to upload.
 * @throws RestFailure when the database cannot be reached.
 */
export async function finishKeyMove(session: Session, db: VaultDb): Promise<OldKeyState> {
  const from = (await db.get('state', 'movedFrom'))?.value as
    { key?: unknown; salt?: unknown } | undefined;
  if (typeof from?.key !== 'string' || typeof from.salt !== 'string') {
    session.pendingMove = false;
    return 'marked';
  }
  await session.sync?.syncNow();
  if (session.vault.dirtyItems().length > 0) return 'pending';
  const stored = await db.get('keys', from.salt);
  const old = { key: from.key, salt: from.salt };
  if (stored === undefined) {
    // Without the old vault's key the marker cannot be sealed; nothing more can be done for it.
    await forgetOldKey(session, db, old.salt);
    return 'already';
  }
  const state = await markOldKey(
    { rest: new Rest(channelEndpoint(old.key)), key: stored.key },
    moveHost(session, db, old),
  );
  await logEvent(db, 'info', 'key-moved', state);
  return state;
}

/**
 * "Check passphrase" in Settings → Sync (PLAN 4.5): opens `info.check` with a typed passphrase.
 *
 * @param key - The sync key in use.
 * @param passphrase - The passphrase to check.
 * @returns Null when it is right, or why not.
 * @throws RestFailure when the database cannot be reached.
 */
export async function checkPassphrase(
  key: string,
  passphrase: string,
): Promise<UnlockProblem | null> {
  const result = await unlockVault(new Rest(channelEndpoint(key)), passphrase);
  return 'problem' in result ? result.problem : null;
}

/**
 * "Forget the passphrase on this device" (PLAN 4.5): removes the derived key; sync pauses until
 * the passphrase is typed again, and the notes stay readable here.
 *
 * @param session - The running session.
 * @param db - The open database.
 * @returns Resolves when the key is gone.
 */
export async function forgetPassphrase(session: Session, db: VaultDb): Promise<void> {
  const salt = (await db.get('state', 'salt'))?.value;
  session.sync?.stop();
  session.detachSync();
  if (typeof salt === 'string') await db.delete('keys', salt);
  session.syncKey = ((await db.get('state', 'key'))?.value as string | undefined) ?? null;
  session.chip = { kind: 'paused' };
  await logEvent(db, 'info', 'passphrase-forgotten', '');
}

/**
 * Resumes sync after the passphrase was forgotten (PLAN 4.5): checks it, keeps the derived key
 * again, and starts the engine.
 *
 * @param session - The running session.
 * @param db - The open database.
 * @param passphrase - The passphrase.
 * @returns Null when sync runs again, or why the passphrase was refused.
 * @throws RestFailure when the database cannot be reached.
 */
export async function resumeSync(
  session: Session,
  db: VaultDb,
  passphrase: string,
): Promise<UnlockProblem | null> {
  const key = (await db.get('state', 'key'))?.value;
  if (typeof key !== 'string') return 'no-vault';
  const unlocked = await unlockVault(new Rest(channelEndpoint(key)), passphrase);
  if ('problem' in unlocked) return unlocked.problem;
  await db.put('keys', { salt: unlocked.salt, key: unlocked.key });
  await attachSync(session, db, true);
  return null;
}

/**
 * "Disconnect this device" (PLAN 4.5): stops sync and forgets the key and the derived key; the
 * notes stay on this device, and only a fingerprint of the key is kept, to know it again.
 *
 * @param session - The running session.
 * @param db - The open database.
 * @returns Resolves when disconnected.
 */
export async function disconnectDevice(session: Session, db: VaultDb): Promise<void> {
  session.sync?.stop();
  session.detachSync();
  const tx = writeTx(db, ['state', 'keys']);
  const state = tx.objectStore('state');
  await Promise.all([
    state.delete('key'),
    state.delete('salt'),
    state.delete('cursor'),
    state.delete('movedFrom'),
    state.put({ name: 'vaultMode', value: 'local' satisfies VaultMode }),
    tx.objectStore('keys').clear(),
    tx.done,
  ]);
  session.pendingMove = false;
  await logEvent(db, 'info', 'device-disconnected', '');
}

/**
 * "Remove all data from this device" (PLAN 4.5, Settings → Data): deletes this channel's database
 * from the browser and reloads, which shows the welcome screen. With sync on, nothing is deleted
 * from the database.
 *
 * @param session - The running session.
 * @returns Resolves just before the page reloads.
 * @throws When the browser refuses to delete the database.
 */
export async function removeAllData(session: Session): Promise<void> {
  session.sync?.stop();
  await session.saves.flushAll();
  session.vault.db.close();
  await deleteDB(DB_NAME);
  location.reload();
}
