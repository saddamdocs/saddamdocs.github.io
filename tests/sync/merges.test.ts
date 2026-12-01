/**
 * The merge and deletion tests of PLAN 8 ("Sync tests") for M3b, against the Realtime Database
 * emulator: two or three devices, each with its own IndexedDB (fake-indexeddb), vault and engine,
 * sharing one test key. The tests that need an open editor (an in-place merge, the conflict
 * banner, Ctrl+Z) are in `tests/ui/sync.spec.ts`.
 *
 * Run with `npm run test:sync` (inside the emulator).
 */

import 'fake-indexeddb/auto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openVault } from '../../src/lib/store/db.ts';
import { deriveKey, makeCheck, newSalt, toBase64 } from '../../src/lib/sync/crypto.ts';
import { SV } from '../../src/lib/sync/format.ts';
import { SyncEngine, type EngineTiming, type SyncNotice } from '../../src/lib/sync/engine.ts';
import { Rest } from '../../src/lib/sync/rest.ts';
import { Vault } from '../../src/lib/vault/operations.ts';
import { EMULATOR_URL, RULES, loadRules, namespace, randomKey, rest } from '../support/emulator.ts';

const FAST: EngineTiming = {
  quiet: 20,
  maxWait: 100,
  openNoteCatchUp: 10,
  otherCatchUp: 30,
  retries: [30, 60],
  hiddenClose: 1000,
  ownMemory: 60_000,
};
const MINUTE = 60_000;
const YEAR = 365 * 24 * 60 * MINUTE;

const ns = namespace('merges');
const PASSPHRASE = 'test passphrase, not a real one';
let key: string;
let cryptoKey: CryptoKey;
let dbCount = 0;

/** One device. `offset` shifts its clock; `trashDays` is its Trash setting. */
interface Device {
  vault: Vault;
  engine: SyncEngine;
  online: { value: boolean };
  notices: SyncNotice[];
  clock: { offset: number };
  trash: { days: number };
}

async function device(name: string): Promise<Device> {
  dbCount += 1;
  const opened = await openVault(`merges-${name}-${String(dbCount)}`);
  if (opened.kind !== 'ok') throw new Error(opened.kind);
  const clock = { offset: 0 };
  const now = (): number => Date.now() + clock.offset;
  const vault = await Vault.load(opened.db, () => name, now);
  const online = { value: true };
  const notices: SyncNotice[] = [];
  const trash = { days: 30 };
  let cursor = 0;
  const engine = new SyncEngine(
    vault,
    new Rest({ databaseUrl: EMULATOR_URL, namespace: ns, key }, () => online.value),
    cryptoKey,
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
  return { vault, engine, online, notices, clock, trash };
}

function ok<T>(result: { ok: true; value: T } | { ok: false; problem: string }): T {
  if (!result.ok) throw new Error(result.problem);
  return result.value;
}

/** Syncs every device in turn until nothing is left to upload anywhere (PLAN 6.3, I4). */
async function settle(...devices: Device[]): Promise<void> {
  for (let round = 0; round < 4; round += 1) {
    for (const d of devices) await d.engine.syncNow();
  }
  for (const d of devices) expect(d.vault.dirtyItems()).toEqual([]);
}

/** What devices must agree on (I4): items, names, parents, texts, deletion states. */
async function state(vault: Vault): Promise<string[]> {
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

async function sameEverywhere(...devices: Device[]): Promise<void> {
  const first = await state(devices[0]?.vault as Vault);
  for (const d of devices.slice(1)) expect(await state(d.vault)).toEqual(first);
}

/** Notes whose name starts with a prefix. */
function named(d: Device, prefix: string): string[] {
  return [...d.vault.index.byId.values()]
    .filter((i) => i.kind === 'note' && !i.gone && i.name.startsWith(prefix))
    .map((i) => i.id);
}

const LINES = Array.from({ length: 40 }, (_, i) => `line ${String(i + 1)}`);
const withLine = (text: string, n: number, line: string): string =>
  text
    .split('\n')
    .map((l, i) => (i === n - 1 ? line : l))
    .join('\n');

beforeAll(async () => {
  await loadRules(ns, RULES);
});

beforeEach(async () => {
  key = randomKey();
  const salt = newSalt();
  cryptoKey = await deriveKey(PASSPHRASE, salt);
  const res = await rest(
    'PUT',
    `/tamandua/${key}/info`,
    { format: 1, salt: toBase64(salt), check: await makeCheck(cryptoKey), created: SV },
    { ns },
  );
  expect(res.status).toBe(200);
});

describe('edits and merges (PLAN 8)', () => {
  it('both offline, edits to line 2 and line 40 merge, with no conflict copy', async () => {
    const a = await device('A');
    const b = await device('B');
    const n = ok(await a.vault.createNote('', 'plan'));
    await a.vault.saveText(n.id, LINES.join('\n'));
    await settle(a, b);
    a.online.value = false;
    b.online.value = false;
    await a.vault.saveText(n.id, withLine(LINES.join('\n'), 2, 'A wrote line 2'));
    await b.vault.saveText(n.id, withLine(LINES.join('\n'), 40, 'B wrote line 40'));
    a.online.value = true;
    b.online.value = true;
    await settle(a, b);
    const both = withLine(withLine(LINES.join('\n'), 2, 'A wrote line 2'), 40, 'B wrote line 40');
    expect(await a.vault.readText(n.id)).toBe(both);
    expect(await b.vault.readText(n.id)).toBe(both);
    expect(named(a, 'plan (conflict')).toEqual([]);
    await sameEverywhere(a, b);
  });

  it('both offline, the same line: one version in the note, the other in a copy, on both (I5)', async () => {
    const a = await device('A');
    const b = await device('B');
    const n = ok(await a.vault.createNote('', 'plan'));
    await a.vault.saveText(n.id, LINES.join('\n'));
    await settle(a, b);
    a.online.value = false;
    b.online.value = false;
    await a.vault.saveText(n.id, withLine(LINES.join('\n'), 5, 'A'));
    await b.vault.saveText(n.id, withLine(LINES.join('\n'), 5, 'B'));
    a.online.value = true;
    b.online.value = true;
    await settle(a, b);
    await sameEverywhere(a, b);
    const copies = named(a, 'plan (conflict');
    expect(copies).toHaveLength(1);
    const texts = [await a.vault.readText(n.id), await a.vault.readText(copies[0] ?? '')].sort();
    expect(texts).toEqual(
      [withLine(LINES.join('\n'), 5, 'A'), withLine(LINES.join('\n'), 5, 'B')].sort(),
    );
    expect([...a.notices, ...b.notices].some((x) => x.kind === 'conflict')).toBe(true);
  });

  it('three devices offline, the same line: one note, two copies, identical vaults', async () => {
    const devices = [await device('A'), await device('B'), await device('C')];
    const [a] = devices as [Device, Device, Device];
    const n = ok(await a.vault.createNote('', 'plan'));
    await a.vault.saveText(n.id, 'shared line');
    await settle(...devices);
    for (const d of devices) d.online.value = false;
    for (const [i, d] of devices.entries()) await d.vault.saveText(n.id, `version ${String(i)}`);
    for (const d of devices) d.online.value = true;
    await settle(...devices);
    await sameEverywhere(...devices);
    const copies = named(a, 'plan (conflict');
    expect(copies).toHaveLength(2);
    const texts = await Promise.all([n.id, ...copies].map((id) => a.vault.readText(id)));
    expect(texts.sort()).toEqual(['version 0', 'version 1', 'version 2']);
  });

  it('A renames a folder while B moves a note into it: both survive', async () => {
    const a = await device('A');
    const b = await device('B');
    const f = ok(await a.vault.createFolder('', 'work'));
    const n = ok(await a.vault.createNote('', 'plan'));
    await settle(a, b);
    a.online.value = false;
    b.online.value = false;
    ok(await a.vault.rename(f.id, 'projects'));
    ok(await b.vault.move(n.id, f.id));
    a.online.value = true;
    b.online.value = true;
    await settle(a, b);
    await sameEverywhere(a, b);
    expect(a.vault.index.path(n.id)).toBe('projects/plan.md');
  });

  it('A moves X into Y while B moves Y into X: no cycle, identical vaults (I4)', async () => {
    const a = await device('A');
    const b = await device('B');
    const x = ok(await a.vault.createFolder('', 'X'));
    const y = ok(await a.vault.createFolder('', 'Y'));
    await settle(a, b);
    a.online.value = false;
    b.online.value = false;
    ok(await a.vault.move(x.id, y.id));
    ok(await b.vault.move(y.id, x.id));
    a.online.value = true;
    b.online.value = true;
    await settle(a, b);
    await sameEverywhere(a, b);
    // The smallest id of the loop went to the root; the other stays inside it.
    const [first, second] = [x.id, y.id].sort();
    expect(a.vault.index.get(first ?? '')?.parent).toBe('');
    expect(a.vault.index.get(second ?? '')?.parent).toBe(first);
  });

  it("B only receives A's typing for half an hour: at most one snapshot per 10 minutes", async () => {
    const a = await device('A');
    const b = await device('B');
    const n = ok(await a.vault.createNote('', 'diary'));
    await settle(a, b);
    let text = '';
    for (let minute = 0; minute < 30; minute += 1) {
      text += `minute ${String(minute)}\n`;
      await a.vault.saveText(n.id, text);
      await a.engine.syncNow();
      await b.engine.syncNow();
      a.clock.offset += MINUTE;
      b.clock.offset += MINUTE;
    }
    expect(await b.vault.readText(n.id)).toBe(text);
    expect((await b.vault.listSnapshots(n.id)).length).toBeLessThanOrEqual(3);
  });
});

describe('deletions (PLAN 8)', () => {
  it('F1: A deletes a folder while B, offline, edits a note inside: both come back', async () => {
    const a = await device('A');
    const b = await device('B');
    const f = ok(await a.vault.createFolder('', 'work'));
    const n = ok(await a.vault.createNote(f.id, 'plan'));
    await settle(a, b);
    b.online.value = false;
    await b.vault.saveText(n.id, 'B edited this offline');
    ok(await a.vault.delete(f.id));
    await a.engine.syncNow();
    b.online.value = true;
    await settle(a, b);
    for (const d of [a, b]) {
      expect(d.vault.index.isLive(f.id)).toBe(true);
      expect(await d.vault.readText(n.id)).toBe('B edited this offline');
    }
    expect(b.notices.some((x) => x.kind === 'folders-restored')).toBe(true);
  });

  it("F2: A deletes a folder offline and reconnects after B's edit is in: both stay", async () => {
    const a = await device('A');
    const b = await device('B');
    const f = ok(await a.vault.createFolder('', 'work'));
    const n = ok(await a.vault.createNote(f.id, 'plan'));
    await settle(a, b);
    a.online.value = false;
    ok(await a.vault.delete(f.id));
    await b.vault.saveText(n.id, 'B edited this');
    await b.engine.syncNow();
    a.online.value = true;
    await settle(a, b);
    for (const d of [a, b]) {
      expect(d.vault.index.isLive(f.id)).toBe(true);
      expect(await d.vault.readText(n.id)).toBe('B edited this');
    }
    expect(a.notices).toContainEqual({ kind: 'deletion-cancelled', folderId: f.id, itemId: n.id });
  });

  it("F3: B's upload leaves before B has seen A's deletion: the folder comes back", async () => {
    const a = await device('A');
    const b = await device('B');
    const f = ok(await a.vault.createFolder('', 'work'));
    const n = ok(await a.vault.createNote(f.id, 'plan'));
    await settle(a, b);
    ok(await a.vault.delete(f.id));
    await a.engine.syncNow();
    // A goes away, so F4 on A cannot help; B uploads without catching up first, then catches up
    // and sees a deletion older than its own change.
    a.online.value = false;
    await b.vault.saveText(n.id, 'B, not having seen the deletion');
    await b.engine.pushNext();
    await b.engine.syncNow();
    expect(b.vault.index.isLive(f.id)).toBe(true);
    a.online.value = true;
    await settle(a, b);
    for (const d of [a, b]) {
      expect(d.vault.index.isLive(f.id)).toBe(true);
      expect(await d.vault.readText(n.id)).toBe('B, not having seen the deletion');
    }
  });

  it('F4: a deletion uploaded just after a change inside it that A had not seen: it comes back', async () => {
    const a = await device('A');
    const b = await device('B');
    const f = ok(await a.vault.createFolder('', 'work'));
    await settle(a, b);
    ok(await a.vault.delete(f.id));
    const n = ok(await b.vault.createNote(f.id, 'new on B'));
    await b.vault.saveText(n.id, 'B wrote this');
    await b.engine.pushNext();
    // A uploads its deletion without catching up first; B's note is older than the deletion.
    await a.engine.pushNext();
    await settle(a, b);
    for (const d of [a, b]) {
      expect(d.vault.index.isLive(f.id)).toBe(true);
      expect(await d.vault.readText(n.id)).toBe('B wrote this');
    }
  });

  it('A edits a note and then deletes its folder, both offline: the folder stays deleted', async () => {
    const a = await device('A');
    const b = await device('B');
    const f = ok(await a.vault.createFolder('', 'work'));
    const n = ok(await a.vault.createNote(f.id, 'plan'));
    await settle(a, b);
    a.online.value = false;
    b.online.value = false;
    await a.vault.saveText(n.id, 'last words');
    ok(await a.vault.delete(f.id));
    a.online.value = true;
    b.online.value = true;
    await settle(a, b);
    await sameEverywhere(a, b);
    for (const d of [a, b]) {
      expect(d.vault.index.inTrash(f.id)).toBe(true);
      expect(await d.vault.readText(n.id)).toBe('last words');
    }
  });

  it('I8: A deletes a note while B, offline, edits it; and the other way round', async () => {
    for (const aOffline of [false, true]) {
      const a = await device('A');
      const b = await device('B');
      const n = ok(await a.vault.createNote('', 'plan'));
      await settle(a, b);
      (aOffline ? a : b).online.value = false;
      ok(await a.vault.delete(n.id));
      await b.vault.saveText(n.id, 'B edited this');
      await a.engine.syncNow();
      await b.engine.syncNow();
      a.online.value = true;
      b.online.value = true;
      await settle(a, b);
      for (const d of [a, b]) {
        expect(d.vault.index.isLive(n.id)).toBe(true);
        expect(await d.vault.readText(n.id)).toBe('B edited this');
      }
    }
  });

  it('I2: deleted forever on A, unchanged and outside the Trash on B: it only moves to the Trash', async () => {
    const a = await device('A');
    const b = await device('B');
    const n = ok(await a.vault.createNote('', 'plan'));
    await a.vault.saveText(n.id, 'kept on B');
    await settle(a, b);
    b.online.value = false;
    ok(await a.vault.delete(n.id));
    await a.vault.deleteForever([n.id]);
    await a.engine.syncNow();
    b.online.value = true;
    await b.engine.syncNow();
    expect(b.vault.index.inTrash(n.id)).toBe(true);
    expect(await b.vault.readText(n.id)).toBe('kept on B');
    await settle(a, b);
    await sameEverywhere(a, b);
  });

  it('deleted forever on A while B has an edit not uploaded: it comes back live on both', async () => {
    const a = await device('A');
    const b = await device('B');
    const n = ok(await a.vault.createNote('', 'plan'));
    await settle(a, b);
    b.online.value = false;
    await b.vault.saveText(n.id, 'B edited this offline');
    ok(await a.vault.delete(n.id));
    await a.vault.deleteForever([n.id]);
    await a.engine.syncNow();
    b.online.value = true;
    await settle(a, b);
    for (const d of [a, b]) {
      expect(d.vault.index.isLive(n.id)).toBe(true);
      expect(await d.vault.readText(n.id)).toBe('B edited this offline');
    }
  });

  it('a folder with notes and an image is purged with everything, its blob gone, nothing at the root', async () => {
    const a = await device('A');
    const b = await device('B');
    const f = ok(await a.vault.createFolder('', 'old'));
    const sub = ok(await a.vault.createFolder(f.id, 'deeper'));
    const n = ok(await a.vault.createNote(sub.id, 'note'));
    const [img] = await a.vault.importItems(f.id, [
      {
        kind: 'file',
        name: 'map.png',
        parent: -1,
        bytes: new Uint8Array([1, 2, 3]),
        mime: 'image/png',
      },
    ]);
    await settle(a, b);
    ok(await a.vault.delete(f.id));
    await settle(a, b);
    // "Past its time": a setting of 0 days stands in for 30 days of database time, which the
    // emulator cannot skip.
    a.trash.days = 0;
    b.trash.days = 0;
    await settle(a, b);
    for (const d of [a, b]) {
      for (const id of [f.id, sub.id, n.id, img ?? ''])
        expect(d.vault.index.get(id)?.gone).toBe(true);
      expect(d.vault.index.rows(new Set(), true)).toEqual([]);
    }
    const blob = await rest('GET', `/tamandua/${key}/blobs/${img ?? ''}`, undefined, {
      ns,
      owner: true,
    });
    expect(blob.body).toBeNull();
  });

  it('I9: a device clock a year ahead or behind purges nothing early', async () => {
    for (const offset of [YEAR, -YEAR]) {
      const a = await device('A');
      const n = ok(await a.vault.createNote('', 'plan'));
      await a.engine.syncNow();
      ok(await a.vault.delete(n.id));
      await a.engine.syncNow();
      a.clock.offset = offset;
      await a.engine.syncNow();
      await a.engine.syncNow();
      expect(a.vault.index.get(n.id)?.gone).toBe(false);
      // The purge still happens when the database's time says so.
      a.trash.days = 0;
      await a.engine.syncNow();
      await a.engine.syncNow();
      expect(a.vault.index.get(n.id)?.gone).toBe(true);
    }
  });
});
