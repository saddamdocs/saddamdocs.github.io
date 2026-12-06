/**
 * "Move to a new key" against the emulator (PLAN 4.5; PLAN 6.3, "Move to a new key"): the moving
 * device uploads everything under the new key and marks the old one; another device sees "Moved",
 * stops writing under the old key, and connects with the new key, which merges the edits it made
 * meanwhile; a marker already there, uploads that cannot finish, and a new vault that cannot be
 * created.
 *
 * Run with `npm run test:sync` (inside the emulator).
 */

import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { makeMovedCheck } from '../../src/lib/sync/crypto.ts';
import { SyncEngine } from '../../src/lib/sync/engine.ts';
import { markOldKey, moveToNewKey, type MoveHost } from '../../src/lib/sync/moveKey.ts';
import { Rest, RestFailure } from '../../src/lib/sync/rest.ts';
import type { Unlocked } from '../../src/lib/sync/keys.ts';
import { EMULATOR_URL, rest } from '../support/emulator.ts';
import {
  FAST,
  PASSPHRASE,
  device,
  ok,
  sameEverywhere,
  settle,
  useSyncVault,
  type Device,
} from './devices.ts';

const vault = useSyncVault('move');
const NEW_PASSPHRASE = 'another test passphrase, not real';

/** A REST client of a key in this file's namespace, online while the device is. */
function restOf(d: Device, key: string): Rest {
  return new Rest({ databaseUrl: EMULATOR_URL, namespace: vault.ns, key }, () => d.online.value);
}

/** An engine of a device on another key, like `attachSync` makes (not started). */
function engineOn(d: Device, key: string, cryptoKey: CryptoKey): SyncEngine {
  return new SyncEngine(
    d.vault,
    restOf(d, key),
    cryptoKey,
    {
      isOpen: () => false,
      flushNote: () => Promise.resolve(),
      editorText: () => null,
      setEditorText: () => undefined,
      saveCursor: () => Promise.resolve(),
      trashDays: () => d.trash.days,
      notify: (n) => d.notices.push(n),
    },
    0,
    FAST,
  );
}

/** The move's host for a test device: its engine is replaced by one on the new key. */
function hostOf(d: Device, forgotten: { value: boolean }): MoveHost {
  return {
    rest: (key) => restOf(d, key),
    stopOld: () => d.engine.stopAndWait(),
    switchTo: (key: string, unlocked: Unlocked) => {
      d.engine = engineOn(d, key, unlocked.key);
      return Promise.resolve(d.engine);
    },
    forgetOld: () => {
      forgotten.value = true;
      return Promise.resolve();
    },
  };
}

/** The records stored under a key (owner read). */
async function remote(key: string, path: string): Promise<unknown> {
  return (await rest('GET', `/tamandua/${key}/${path}`, undefined, { ns: vault.ns, owner: true }))
    .body;
}

/** Connects a device to the new key as Settings → Sync does: revisions reset, then reconcile. */
async function connectTo(d: Device, key: string, passphrase: string): Promise<void> {
  const r = restOf(d, key);
  const { unlockVault } = await import('../../src/lib/sync/keys.ts');
  const unlocked = await unlockVault(r, passphrase);
  if ('problem' in unlocked) throw new Error(unlocked.problem);
  await d.engine.stopAndWait();
  await d.vault.resetSync();
  d.engine = engineOn(d, key, unlocked.key);
  await d.engine.reconcile();
}

describe('move to a new key (PLAN 6.3)', () => {
  it('uploads everything under the new key, marks the old one, and B connects and merges', async () => {
    const a = await device('A');
    const b = await device('B');
    const folder = ok(await a.vault.createFolder('', 'projects'));
    const n1 = ok(await a.vault.createNote(folder.id, 'plan'));
    await a.vault.saveText(n1.id, 'one\ntwo\nthree\n');
    const n2 = ok(await a.vault.createNote('', 'diary'));
    await a.vault.saveText(n2.id, 'monday');
    const gone = ok(await a.vault.createNote('', 'old'));
    await settle(a, b);
    ok(await a.vault.delete(gone.id));
    await settle(a, b);
    await a.vault.deleteForever([gone.id]);
    await settle(a, b);
    const oldKey = vault.key;
    const oldCrypto = vault.cryptoKey;

    // B edits plan offline in the meantime; its edit must reach the new vault.
    b.online.value = false;
    await b.vault.saveText(n1.id, 'one\ntwo\nthree\nfrom B\n');

    const forgotten = { value: false };
    const progress: [number, number][] = [];
    const moved = await moveToNewKey(
      a.vault,
      { rest: restOf(a, oldKey), key: oldCrypto },
      NEW_PASSPHRASE,
      hostOf(a, forgotten),
      (done, total) => progress.push([done, total]),
    );
    expect(moved.old).toBe('marked');
    expect(forgotten.value).toBe(true);
    expect(moved.key).not.toBe(oldKey);
    expect(a.vault.dirtyItems()).toEqual([]);
    expect(progress.at(-1)?.[0]).toBe(progress.at(-1)?.[1]);

    // Every live item of A is under the new key at revision 1; the tombstone did not move.
    const items = (await remote(moved.key, 'items')) as Record<string, { rev: number }>;
    expect(Object.keys(items).sort()).toEqual(
      [...a.vault.index.byId.values()]
        .filter((i) => !i.gone)
        .map((i) => i.id)
        .sort(),
    );
    expect(Object.values(items).every((r) => r.rev === 1)).toBe(true);
    expect(items[gone.id]).toBeUndefined();
    expect(a.vault.index.get(gone.id)).toBeUndefined();
    // The old key carries a marker that opens with the old vault's key.
    const marker = (await remote(oldKey, 'moved')) as { check: string; ts: number };
    expect(typeof marker.check).toBe('string');
    expect(typeof marker.ts).toBe('number');

    // B comes back online: it sees the move and writes nothing more under the old key.
    b.online.value = true;
    const oldHead = await remote(oldKey, 'head');
    await b.engine.syncNow();
    expect(b.engine.chip).toEqual({ kind: 'moved' });
    expect(await remote(oldKey, 'head')).toEqual(oldHead);
    expect(b.vault.dirtyItems().map((i) => i.id)).toContain(n1.id);

    // B connects with the new key and passphrase: its offline edit merges in.
    await connectTo(b, moved.key, NEW_PASSPHRASE);
    await settle(a, b);
    await sameEverywhere(a, b);
    expect(await a.vault.readText(n1.id)).toBe('one\ntwo\nthree\nfrom B\n');
    // The old passphrase does not open the new vault.
    await expect(
      (async () => {
        const { unlockVault } = await import('../../src/lib/sync/keys.ts');
        return unlockVault(restOf(a, moved.key), PASSPHRASE);
      })(),
    ).resolves.toEqual({ problem: 'wrong-passphrase' });
  });

  it('a marker already there: the move finishes and says the other devices must be told', async () => {
    const a = await device('A');
    const n = ok(await a.vault.createNote('', 'note'));
    await a.vault.saveText(n.id, 'text');
    await settle(a);
    await rest(
      'PUT',
      `/tamandua/${vault.key}/moved`,
      { ts: { '.sv': 'timestamp' }, check: await makeMovedCheck(vault.cryptoKey) },
      { ns: vault.ns },
    );
    const moved = await moveToNewKey(
      a.vault,
      { rest: restOf(a, vault.key), key: vault.cryptoKey },
      NEW_PASSPHRASE,
      hostOf(a, { value: false }),
    );
    expect(moved.old).toBe('already');
    expect(a.vault.dirtyItems()).toEqual([]);
  });

  it('uploads that cannot finish leave the old key unmarked until they do', async () => {
    const a = await device('A');
    for (let i = 0; i < 5; i += 1) {
      const n = ok(await a.vault.createNote('', `n${String(i)}`));
      await a.vault.saveText(n.id, `text ${String(i)}`);
    }
    await settle(a);
    // The new vault is created, then the connection drops before the uploads.
    const base = hostOf(a, { value: false });
    const host: MoveHost = {
      ...base,
      switchTo: async (key, unlocked) => {
        const engine = await base.switchTo(key, unlocked);
        a.online.value = false;
        return engine;
      },
    };
    const moved = await moveToNewKey(
      a.vault,
      { rest: restOf(a, vault.key), key: vault.cryptoKey },
      NEW_PASSPHRASE,
      host,
    );
    expect(moved.old).toBe('pending');
    expect(a.vault.dirtyItems().length).toBeGreaterThanOrEqual(5);
    expect(await remote(vault.key, 'moved')).toBeNull();

    a.online.value = true;
    await a.engine.syncNow();
    expect(a.vault.dirtyItems()).toEqual([]);
    const forgotten = { value: false };
    expect(
      await markOldKey({ rest: restOf(a, vault.key), key: vault.cryptoKey }, hostOf(a, forgotten)),
    ).toBe('marked');
    expect(forgotten.value).toBe(true);
    expect(await remote(vault.key, 'moved')).not.toBeNull();
  });

  it('a new vault that cannot be created changes nothing here', async () => {
    const a = await device('A');
    const n = ok(await a.vault.createNote('', 'note'));
    await a.vault.saveText(n.id, 'text');
    await settle(a);
    const before = a.vault.index.get(n.id)?.rev;
    a.online.value = false;
    await expect(
      moveToNewKey(
        a.vault,
        { rest: restOf(a, vault.key), key: vault.cryptoKey },
        NEW_PASSPHRASE,
        hostOf(a, { value: false }),
      ),
    ).rejects.toBeInstanceOf(RestFailure);
    expect(a.vault.index.get(n.id)?.rev).toBe(before);
    expect(a.vault.dirtyItems()).toEqual([]);
    a.online.value = true;
    await a.engine.syncNow();
    expect(a.engine.chip.kind).not.toBe('problem');
  });
});
