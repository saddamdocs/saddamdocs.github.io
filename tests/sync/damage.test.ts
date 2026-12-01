/**
 * The "damage and refusals" tests of PLAN 8 against the emulator: records written without the
 * vault's key (a tombstone, garbage, an older revision with its `rev` raised, a `moved` marker),
 * "Overwrite with this device's copy", a real `moved` marker, statuses that stop sync, Retry, and
 * requests failing at random during many edits.
 *
 * Run with `npm run test:sync` (inside the emulator).
 */

import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { makeMovedCheck, newSalt, deriveKey, seal, AAD } from '../../src/lib/sync/crypto.ts';
import { MOVED_INVALID_MESSAGE, UNREADABLE_MESSAGE } from '../../src/lib/sync/engine.ts';
import { rest } from '../support/emulator.ts';
import { device, ok, sameEverywhere, settle, useSyncVault } from './devices.ts';

const vault = useSyncVault('damage');
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Writes a record directly, as anyone holding the key could (the emulator's owner token). */
async function forge(path: string, value: unknown): Promise<void> {
  const res = await rest('PUT', `/tamandua/${vault.key}/${path}`, value, {
    ns: vault.ns,
    owner: true,
  });
  expect(res.status).toBe(200);
}

/** The stored record of an item. */
async function record(id: string): Promise<Record<string, unknown>> {
  const res = await rest('GET', `/tamandua/${vault.key}/items/${id}`, undefined, {
    ns: vault.ns,
    owner: true,
  });
  return res.body as Record<string, unknown>;
}

/** A key derived from another passphrase: what someone without the vault's passphrase has. */
async function strangerKey(): Promise<CryptoKey> {
  return deriveKey('not the vault passphrase', newSalt());
}

describe('damage (PLAN 8, I7)', () => {
  it('a tombstone written without the key deletes nothing, written once or twice', async () => {
    const a = await device('A');
    const n = ok(await a.vault.createNote('', 'plan'));
    await a.vault.saveText(n.id, 'still here');
    await settle(a);
    const stranger = await strangerKey();
    for (const rev of [2, 3]) {
      const meta = await seal(
        stranger,
        new TextEncoder().encode('{"gone":true}'),
        AAD.meta(n.id, rev),
      );
      await forge(`items/${n.id}`, {
        rev,
        ts: Date.now(),
        kind: 'note',
        enc: 1,
        meta,
        deleted: true,
      });
      await a.engine.syncNow();
      expect(a.vault.index.isLive(n.id)).toBe(true);
      expect(await a.vault.readText(n.id)).toBe('still here');
      expect(a.engine.details.unreadable).toEqual([n.id]);
    }
    expect(a.engine.chip).toEqual({ kind: 'problem', message: UNREADABLE_MESSAGE });
  });

  it('garbage is never applied; "Overwrite with this device\'s copy" puts the local one back', async () => {
    const a = await device('A');
    const b = await device('B');
    const n = ok(await a.vault.createNote('', 'plan'));
    await a.vault.saveText(n.id, 'the good text');
    await settle(a, b);
    const good = await record(n.id);
    await forge(`items/${n.id}`, { ...good, rev: 2, ts: Date.now(), meta: 'AAAA', body: 'AAAA' });
    await b.engine.syncNow();
    expect(await b.vault.readText(n.id)).toBe('the good text');
    expect(b.engine.details.unreadable).toEqual([n.id]);
    await b.engine.overwriteWithLocal(n.id);
    await settle(a, b);
    expect(b.engine.details.unreadable).toEqual([]);
    expect(a.engine.details.unreadable).toEqual([]);
    expect(await record(n.id)).toMatchObject({ rev: 3 });
    await sameEverywhere(a, b);
    expect(await a.vault.readText(n.id)).toBe('the good text');
  });

  it('an older revision put back with its rev raised fails to open and is not applied', async () => {
    const a = await device('A');
    const b = await device('B');
    const n = ok(await a.vault.createNote('', 'plan'));
    await a.vault.saveText(n.id, 'version 1');
    await settle(a, b);
    const old = await record(n.id);
    await a.vault.saveText(n.id, 'version 2');
    await settle(a, b);
    await forge(`items/${n.id}`, { ...old, rev: 3, ts: Date.now() });
    await b.engine.syncNow();
    expect(await b.vault.readText(n.id)).toBe('version 2');
    expect(b.engine.details.unreadable).toEqual([n.id]);
  });

  it('a moved marker written without the key is reported and not believed', async () => {
    const a = await device('A');
    const stranger = await strangerKey();
    await forge('moved', { ts: Date.now(), check: await makeMovedCheck(stranger) });
    ok(await a.vault.createNote('', 'after'));
    await a.engine.syncNow();
    expect(a.engine.details.movedInvalid).toBe(true);
    expect(a.engine.chip).toEqual({ kind: 'problem', message: MOVED_INVALID_MESSAGE });
    // Sync carries on: the note went up.
    expect(a.vault.dirtyItems()).toEqual([]);
  });

  it('a moved marker that opens stops sync on this key', async () => {
    const a = await device('A');
    await settle(a);
    await forge('moved', { ts: Date.now(), check: await makeMovedCheck(vault.cryptoKey) });
    const n = ok(await a.vault.createNote('', 'too late'));
    await a.engine.syncNow();
    expect(a.engine.chip).toEqual({ kind: 'moved' });
    expect(a.vault.index.get(n.id)?.dirty).toBe(true);
    const res = await rest('GET', `/tamandua/${vault.key}/items/${n.id}`, undefined, {
      ns: vault.ns,
      owner: true,
    });
    expect(res.body).toBeNull();
  });
});

describe('refusals and failures (PLAN 5.8, 8)', () => {
  for (const status of [403, 413]) {
    it(`a ${String(status)} stops sync with its status, without a loop, and Retry recovers`, async () => {
      const a = await device('A');
      ok(await a.vault.createNote('', 'plan'));
      let calls = 0;
      globalThis.fetch = (input, init) => {
        if (init?.method === 'PATCH') {
          calls += 1;
          return Promise.resolve(new Response('{}', { status }));
        }
        return realFetch(input, init);
      };
      await a.engine.syncNow();
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(a.engine.chip.kind).toBe('problem');
      expect(a.engine.details.stopped).toBe(true);
      expect(a.engine.details.lastError).toContain(String(status));
      expect(calls).toBe(1);
      globalThis.fetch = realFetch;
      a.engine.retry();
      await a.engine.syncNow();
      expect(a.engine.details.stopped).toBe(false);
      expect(a.vault.dirtyItems()).toEqual([]);
    });
  }

  it('requests failing at random during 200 edits on two devices: both end identical', async () => {
    const a = await device('A');
    const b = await device('B');
    const notes = [
      ok(await a.vault.createNote('', 'one')),
      ok(await a.vault.createNote('', 'two')),
      ok(await a.vault.createNote('', 'three')),
    ];
    await settle(a, b);
    // A seeded generator: about one request in four fails, some after the database took them.
    let seed = 42;
    const random = (): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    globalThis.fetch = async (input, init) => {
      const r = random();
      if (r < 0.1) throw new TypeError('network error');
      if (r < 0.15) return new Response('', { status: 503 });
      const response = await realFetch(input, init);
      if (r < 0.25) throw new TypeError('the answer was lost');
      return response;
    };
    for (let i = 0; i < 200; i += 1) {
      const d = i % 2 === 0 ? a : b;
      const note = notes[i % notes.length];
      if (note === undefined) continue;
      const text = (await d.vault.readText(note.id)) ?? '';
      await d.vault.saveText(note.id, `${text}\nedit ${String(i)} by ${i % 2 === 0 ? 'A' : 'B'}`);
      if (i % 10 === 9) {
        await a.engine.syncNow();
        await b.engine.syncNow();
      }
    }
    globalThis.fetch = realFetch;
    await settle(a, b);
    await settle(a, b);
    await sameEverywhere(a, b);
    // No edit was lost (I5): every line is in a note or in a conflict copy.
    const all = (
      await Promise.all(
        [...a.vault.index.byId.values()]
          .filter((i) => i.kind === 'note' && !i.gone)
          .map((i) => a.vault.readText(i.id)),
      )
    ).join('\n');
    for (let i = 0; i < 200; i += 1)
      expect(all).toContain(`edit ${String(i)} by ${i % 2 === 0 ? 'A' : 'B'}`);
  });
});
