/**
 * Simulated devices for the sync tests against the emulator (PLAN 8, "Sync tests"): each has its
 * own IndexedDB (fake-indexeddb), vault and engine, with its own on-line switch, clock offset and
 * Trash setting, and every device of a test shares one generated key and the test passphrase.
 *
 * `useSyncVault()` registers the hooks that load the rules and create a fresh vault (`info`) under
 * a new key before every test; `device()` then joins that vault.
 *
 * Talks to: the emulator, through `sync/rest.ts` and `support/emulator.ts`.
 */

import { beforeAll, beforeEach, expect } from 'vitest';
import { openVault } from '../../src/lib/store/db.ts';
import { deriveKey, makeCheck, newSalt, toBase64 } from '../../src/lib/sync/crypto.ts';
import { SV } from '../../src/lib/sync/format.ts';
import { SyncEngine, type EngineTiming, type SyncNotice } from '../../src/lib/sync/engine.ts';
import { Rest } from '../../src/lib/sync/rest.ts';
import { Vault } from '../../src/lib/vault/operations.ts';
import { EMULATOR_URL, RULES, loadRules, namespace, randomKey, rest } from '../support/emulator.ts';

/** Short delays, so tests run in seconds. */
export const FAST: EngineTiming = {
  quiet: 20,
  maxWait: 100,
  openNoteCatchUp: 10,
  otherCatchUp: 30,
  retries: [30, 60],
  hiddenClose: 1000,
  ownMemory: 60_000,
};

/** The test passphrase; never a real one. */
export const PASSPHRASE = 'test passphrase, not a real one';

/** The vault of the running test. */
export interface SyncVault {
  /** Emulator namespace of the test file. */
  readonly ns: string;
  /** The current test's sync key. */
  key: string;
  /** The current test's vault key. */
  cryptoKey: CryptoKey;
}

let current: SyncVault | null = null;
let dbCount = 0;

/**
 * Loads the rules into a namespace for this file and creates a new vault before every test.
 *
 * @param label - Names the namespace.
 * @returns The vault, filled in before each test.
 */
export function useSyncVault(label: string): SyncVault {
  const vault = { ns: namespace(label), key: '', cryptoKey: null } as unknown as SyncVault;
  current = vault;
  beforeAll(async () => {
    await loadRules(vault.ns, RULES);
  });
  beforeEach(async () => {
    vault.key = randomKey();
    const salt = newSalt();
    vault.cryptoKey = await deriveKey(PASSPHRASE, salt);
    const res = await rest(
      'PUT',
      `/tamandua/${vault.key}/info`,
      { format: 1, salt: toBase64(salt), check: await makeCheck(vault.cryptoKey), created: SV },
      { ns: vault.ns },
    );
    expect(res.status).toBe(200);
  });
  return vault;
}

/** One device. */
export interface Device {
  vault: Vault;
  engine: SyncEngine;
  rest: Rest;
  online: { value: boolean };
  notices: SyncNotice[];
  /** Added to the real clock: a device clock set wrong. */
  clock: { offset: number };
  /** The "Keep items in the Trash for" setting. */
  trash: { days: number };
}

/**
 * Makes a device on the current vault.
 *
 * @param name - The device's name.
 * @param cursor - The cursor it starts from: 0, or later to make it miss records (Repair sync).
 * @returns The device, its engine not started (tests call `syncNow`).
 */
export async function device(name: string, cursor = 0): Promise<Device> {
  const v = current;
  if (v === null) throw new Error('call useSyncVault() first');
  dbCount += 1;
  const opened = await openVault(`${v.ns}-${name}-${String(dbCount)}`);
  if (opened.kind !== 'ok') throw new Error(opened.kind);
  const clock = { offset: 0 };
  const now = (): number => Date.now() + clock.offset;
  const vault = await Vault.load(opened.db, () => name, now);
  const online = { value: true };
  const notices: SyncNotice[] = [];
  const trash = { days: 30 };
  const r = new Rest(
    { databaseUrl: EMULATOR_URL, namespace: v.ns, key: v.key },
    () => online.value,
  );
  const engine = new SyncEngine(
    vault,
    r,
    v.cryptoKey,
    {
      isOpen: () => false,
      flushNote: () => Promise.resolve(),
      editorText: () => null,
      setEditorText: () => undefined,
      saveCursor: (c) => {
        cursor = c;
        return Promise.resolve();
      },
      trashDays: () => trash.days,
      notify: (n) => notices.push(n),
    },
    cursor,
    FAST,
    now,
  );
  return { vault, engine, rest: r, online, notices, clock, trash };
}

/**
 * Unwraps an operation result, failing the test when it was refused.
 *
 * @param result - From a vault operation.
 * @returns The value.
 */
export function ok<T>(result: { ok: true; value: T } | { ok: false; problem: string }): T {
  if (!result.ok) throw new Error(result.problem);
  return result.value;
}

/**
 * Syncs every device in turn until nothing is left to upload anywhere (PLAN 6.3, I4).
 *
 * @param devices - The devices.
 */
export async function settle(...devices: Device[]): Promise<void> {
  for (let round = 0; round < 4; round += 1) {
    for (const d of devices) await d.engine.syncNow();
  }
  for (const d of devices) expect(d.vault.dirtyItems()).toEqual([]);
}

/**
 * What devices must agree on (I4): items, names, parents, texts, deletion states.
 *
 * @param vault - A device's vault.
 * @returns One sorted line per item.
 */
export async function state(vault: Vault): Promise<string[]> {
  const out: string[] = [];
  for (const item of vault.index.byId.values()) {
    if (item.kind === 'settings') continue;
    if (item.gone) {
      out.push(`${item.id}|gone`);
      continue;
    }
    const text = item.kind === 'note' ? await vault.readText(item.id) : '';
    out.push(`${vault.index.path(item.id)}|${String(vault.index.inTrash(item.id))}|${text ?? ''}`);
  }
  return out.sort();
}

/**
 * Expects every device to hold the same vault (I4).
 *
 * @param devices - The devices.
 */
export async function sameEverywhere(...devices: Device[]): Promise<void> {
  const [first, ...rest] = devices;
  if (first === undefined) return;
  const expected = await state(first.vault);
  for (const d of rest) expect(await state(d.vault)).toEqual(expected);
}
