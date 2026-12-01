/**
 * Named regression tests for the failures the simulation found while M3b was built (PLAN 8: "every
 * failure found becomes a named regression test"). Each replays the situation step by step on the
 * simulated database, so it stays meaningful when the generator's steps change.
 */

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openVault } from '../../src/lib/store/db.ts';
import { deriveKey, newSalt } from '../../src/lib/sync/crypto.ts';
import { SyncEngine, type EngineTiming } from '../../src/lib/sync/engine.ts';
import { RestFailure } from '../../src/lib/sync/rest.ts';
import { Vault } from '../../src/lib/vault/operations.ts';
import { SimDatabase, SimTransport } from './simdb.ts';

const TIMING: EngineTiming = {
  quiet: 0,
  maxWait: 0,
  openNoteCatchUp: 0,
  otherCatchUp: 0,
  retries: [0],
  hiddenClose: 0,
  ownMemory: 60_000,
};
const DAY = 24 * 60 * 60 * 1000;

let key: CryptoKey;
let db: SimDatabase;
let count = 0;

interface Device {
  vault: Vault;
  engine: SyncEngine;
  transport: SimTransport;
  cursor: number;
}

async function device(name: string): Promise<Device> {
  count += 1;
  const opened = await openVault(`regression-${name}-${String(count)}`);
  if (opened.kind !== 'ok') throw new Error(opened.kind);
  const vault = await Vault.load(
    opened.db,
    () => name,
    () => db.time,
  );
  const d = { vault, transport: new SimTransport(db), cursor: 0 } as Device;
  d.engine = engineFor(d);
  return d;
}

function engineFor(d: Device): SyncEngine {
  return new SyncEngine(
    d.vault,
    d.transport,
    key,
    {
      isOpen: () => false,
      flushNote: () => Promise.resolve(),
      editorText: () => null,
      setEditorText: () => undefined,
      saveCursor: (c) => {
        d.cursor = c;
        return Promise.resolve();
      },
      trashDays: () => 30,
      notify: () => undefined,
    },
    d.cursor,
    TIMING,
    () => db.time,
  );
}

/** Uploads everything this device has to upload. */
async function pushAll(d: Device): Promise<void> {
  while (await d.engine.pushNext()) {
    /* keep going */
  }
}

/** Catches up and uploads until nothing changes on any device. */
async function settle(...devices: Device[]): Promise<void> {
  for (let round = 0; round < 10; round += 1) {
    const before = db.writes;
    for (const d of devices) {
      await d.engine.catchUpNow();
      await pushAll(d);
    }
    if (db.writes === before && devices.every((d) => d.vault.dirtyItems().length === 0)) return;
  }
  throw new Error('did not settle');
}

function ok<T>(result: { ok: true; value: T } | { ok: false; problem: string }): T {
  if (!result.ok) throw new Error(result.problem);
  return result.value;
}

beforeAll(async () => {
  key = await deriveKey('regression passphrase', newSalt());
});

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  db = new SimDatabase();
});

describe('regressions found by the simulation (M3b)', () => {
  it('a new note uploaded just before the page closed keeps the edits made after (seed 5)', async () => {
    const b = await device('B');
    const n = ok(await b.vault.createNote('', 'n1'));
    await b.vault.saveText(n.id, 'first');
    b.transport.crashNextPut = true;
    await expect(b.engine.pushNext()).rejects.toBeInstanceOf(RestFailure);
    // The database has revision 1; this device still thinks the note was never uploaded.
    await b.vault.saveText(n.id, 'first\nwritten after the crash');
    await settle(b);
    expect(await b.vault.readText(n.id)).toBe('first\nwritten after the crash');
  });

  it('a folder a tombstone moved to the Trash still uploads when F2 cancels that (seeds 8, 142)', async () => {
    const a = await device('A');
    const b = await device('B');
    const c = await device('C');
    const f = ok(await a.vault.createFolder('', 'f1'));
    await settle(a, b, c);
    // B adds a note inside; A, which has not seen it, deletes the folder forever.
    const n = ok(await b.vault.createNote(f.id, 'from B'));
    await pushAll(b);
    ok(await a.vault.delete(f.id));
    await a.vault.deleteForever([f.id]);
    await pushAll(a);
    // C gets the tombstone, which moves its folder to the Trash as a change of C's, and B's note
    // in the same catch-up, so F2 cancels that change. The folder must not end "clean" at the
    // tombstone's revision: it uploads, live, and every device agrees.
    await settle(a, b, c);
    for (const d of [a, b, c]) {
      expect(d.vault.index.isLive(f.id)).toBe(true);
      expect(d.vault.index.isLive(n.id)).toBe(true);
    }
  });

  it('a purged folder holding a note not uploaded yet comes back (seed 13: F1 after a tombstone)', async () => {
    const a = await device('A');
    const b = await device('B');
    const f = ok(await a.vault.createFolder('', 'f1'));
    await settle(a, b);
    ok(await a.vault.delete(f.id));
    await settle(a, b);
    // Offline, B takes the folder out of the Trash and adds a note inside it.
    b.transport.online = false;
    ok(await b.vault.restore(f.id));
    const n = ok(await b.vault.createNote(f.id, 'new'));
    await b.vault.saveText(n.id, 'kept');
    // A purges the folder after its Trash time. On B the tombstone only moves the folder to the
    // Trash, and F1 then brings it back because of B's new note.
    db.advance(31 * DAY);
    // The cursor, this device's reading of the database's clock, moves only with a write (I9).
    ok(await a.vault.createNote('', 'later'));
    await pushAll(a);
    await a.engine.catchUpNow();
    await pushAll(a);
    expect(a.vault.index.get(f.id)?.gone).toBe(true);
    b.transport.online = true;
    await settle(a, b);
    for (const d of [a, b]) {
      expect(d.vault.index.isLive(n.id)).toBe(true);
      expect(await d.vault.readText(n.id)).toBe('kept');
    }
  });

  it('a folder deleted forever here, not uploaded, is kept when a note arrives inside (seed 731: F2)', async () => {
    const a = await device('A');
    const c = await device('C');
    const f = ok(await c.vault.createFolder('', 'f1'));
    await settle(a, c);
    c.transport.online = false;
    ok(await c.vault.delete(f.id));
    await c.vault.deleteForever([f.id]);
    const n = ok(await a.vault.createNote(f.id, 'from A'));
    await a.vault.saveText(n.id, 'new on A');
    await pushAll(a);
    c.transport.online = true;
    await settle(a, c);
    for (const d of [a, c]) {
      expect(d.vault.index.isLive(f.id)).toBe(true);
      expect(d.vault.index.isLive(n.id)).toBe(true);
    }
  });

  it('a deletion uploaded just after a change inside it, unseen, brings the folder back (seed 2545: F4)', async () => {
    const b = await device('B');
    const c = await device('C');
    const f = ok(await c.vault.createFolder('', 'f1'));
    await settle(b, c);
    // C deletes the folder; before C uploads, B adds a note inside and uploads it. C uploads its
    // deletion without having seen the note (no catch-up in between).
    ok(await c.vault.delete(f.id));
    const n = ok(await b.vault.createNote(f.id, 'n3'));
    await b.vault.saveText(n.id, 'B wrote this');
    await pushAll(b);
    await pushAll(c);
    await settle(b, c);
    for (const d of [b, c]) {
      expect(d.vault.index.isLive(n.id)).toBe(true);
      expect(await d.vault.readText(n.id)).toBe('B wrote this');
    }
  });

  it('a change that lands between the deleting catch-up and the deletion survives a purge (M3c)', async () => {
    const b = await device('B');
    const c = await device('C');
    const f = ok(await c.vault.createFolder('', 'f1'));
    await settle(b, c);
    ok(await c.vault.delete(f.id));
    const n = ok(await b.vault.createNote(f.id, 'n'));
    await b.vault.saveText(n.id, 'B wrote this');
    // B's upload lands after C's catch-up and before C's deletion, and C's network drops in the
    // same instant, before the catch-up that follows its upload (F4's blind spot); C then stays away.
    c.transport.beforeNextPut = async () => {
      await pushAll(b);
      c.transport.online = false;
    };
    await expect(c.engine.pushNext()).rejects.toBeInstanceOf(RestFailure);
    expect(db.items.get(f.id)?.deleted).toBe(true);
    expect(c.vault.index.get(f.id)?.deletionSeen).toBeLessThan(db.items.get(n.id)?.ts ?? 0);
    // Past the Trash time, B catches up: the deletion had not seen B's note, so B brings the
    // folder back (F3) before any purge.
    db.advance(31 * DAY);
    ok(await b.vault.createNote('', 'later'));
    await settle(b);
    expect(b.vault.index.isLive(f.id)).toBe(true);
    expect(await b.vault.readText(n.id)).toBe('B wrote this');
  });
});
