/**
 * The whole-vault flows of PLAN 8 against the emulator: a device that already has notes connects
 * to a vault (reconcile), "Repair sync" brings back what a device missed, and a page closed in the
 * middle of uploading 50 notes finishes later without duplicates, and two vaults that both started
 * with the guide notes (PLAN 7, M11) join without copies of them.
 *
 * Run with `npm run test:sync` (inside the emulator).
 */

import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { rest } from '../support/emulator.ts';
import { device, ok, sameEverywhere, settle, useSyncVault } from './devices.ts';
import { SyncEngine } from '../../src/lib/sync/engine.ts';
import { FAST } from './devices.ts';
import { loadGuides, MANUAL_ID, MARKDOWN_GUIDE_ID } from '../../src/lib/vault/guides/index.ts';

const vault = useSyncVault('whole');
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

/** The item records in the database. */
async function remoteIds(): Promise<string[]> {
  const res = await rest('GET', `/tamandua/${vault.key}/items`, undefined, {
    ns: vault.ns,
    owner: true,
  });
  return Object.keys(res.body ?? {});
}

function notes(d: {
  vault: { index: { byId: ReadonlyMap<string, { kind: string; gone: boolean }> } };
}): number {
  return [...d.vault.index.byId.values()].filter((i) => i.kind === 'note' && !i.gone).length;
}

describe('whole-vault flows (PLAN 8)', () => {
  it('a device with 30 notes of its own connects to a vault of 100: both end with 130', async () => {
    const a = await device('A');
    for (let i = 0; i < 100; i += 1) ok(await a.vault.createNote('', `vault ${String(i)}`));
    await settle(a);
    const b = await device('B');
    for (let i = 0; i < 30; i += 1) {
      const n = ok(await b.vault.createNote('', `local ${String(i)}`));
      await b.vault.saveText(n.id, `only on B, ${String(i)}`);
    }
    await b.engine.reconcile();
    await settle(a, b);
    expect(notes(a)).toBe(130);
    expect(notes(b)).toBe(130);
    expect(await remoteIds()).toHaveLength(130);
    await sameEverywhere(a, b);
  });

  it('two new vaults join: one copy of each guide; an edited guide keeps both texts', async () => {
    const guides = await loadGuides();
    const GUIDE_NOTES = guides.notes;
    const a = await device('A');
    await a.vault.addGuides(guides);
    await settle(a);
    // B started on its own, also with the guides, and changed the manual before connecting.
    const b = await device('B');
    await b.vault.addGuides(guides);
    await b.vault.saveText(MANUAL_ID, `${GUIDE_NOTES[0]?.text ?? ''}\nMy own line.\n`);
    await b.engine.reconcile();
    await settle(a, b);
    // The untouched guide merged into one note, with no conflict copy.
    expect(notes(a)).toBeGreaterThanOrEqual(2);
    expect(await a.vault.readText(MARKDOWN_GUIDE_ID)).toBe(GUIDE_NOTES[1]?.text);
    const named = (d: typeof a, name: string): number =>
      [...d.vault.index.byId.values()].filter(
        (i) => !i.gone && i.kind === 'note' && i.name.startsWith(name),
      ).length;
    expect(named(a, 'Writing in Markdown')).toBe(1);
    // B's line is not lost, and neither is A's version.
    const texts = await Promise.all(
      [...a.vault.index.byId.values()]
        .filter((i) => !i.gone && i.kind === 'note')
        .map((i) => a.vault.readText(i.id)),
    );
    expect(texts.some((t) => t?.includes('My own line.'))).toBe(true);
    // It is the manual itself (B's version, with no common ancestor); A's text is the copy (I5).
    expect(await a.vault.readText(MANUAL_ID)).toContain('My own line.');
    expect(texts.filter((t) => t === GUIDE_NOTES[0]?.text)).toHaveLength(1);
    // The manual's pictures and their folder merged too (M11 gate): one of each, the same bytes.
    const live = (d: typeof a, kind: 'file' | 'folder'): string[] =>
      [...d.vault.index.byId.values()]
        .filter((i) => !i.gone && i.kind === kind && d.vault.index.isLive(i.id))
        .map((i) => d.vault.index.path(i.id))
        .sort();
    expect(live(a, 'folder')).toEqual(['attachments']);
    expect(live(a, 'file')).toEqual(guides.files.map((f) => `attachments/${f.name}`).sort());
    for (const file of guides.files) {
      const blob = await b.vault.readFile(file.id);
      expect(blob?.size).toBe(file.bytes.byteLength);
    }
    await sameEverywhere(a, b);
  });

  it('Repair sync brings back what a device missed, and deletes nothing', async () => {
    const a = await device('A');
    for (let i = 0; i < 5; i += 1) ok(await a.vault.createNote('', `note ${String(i)}`));
    await settle(a);
    // B's cursor is a day ahead, so its catch-ups miss everything already there.
    const b = await device('B', Date.now() + 24 * 60 * 60 * 1000);
    const own = ok(await b.vault.createNote('', 'B only'));
    await b.engine.syncNow();
    expect(notes(b)).toBe(1);
    await b.engine.reconcile();
    await settle(a, b);
    expect(notes(b)).toBe(6);
    expect(b.vault.index.isLive(own.id)).toBe(true);
    await sameEverywhere(a, b);
  });

  it('a page closed in the middle of uploading 50 notes: everything uploads once, no duplicates', async () => {
    const a = await device('A');
    const ids: string[] = [];
    for (let i = 0; i < 50; i += 1) {
      const n = ok(await a.vault.createNote('', `note ${String(i)}`));
      await a.vault.saveText(n.id, `text ${String(i)}`);
      ids.push(n.id);
    }
    // The 26th upload reaches the database and the page dies before its local commit; nothing
    // after it is sent.
    let patches = 0;
    globalThis.fetch = async (input, init) => {
      if (init?.method === 'PATCH') {
        patches += 1;
        if (patches > 26) throw new TypeError('the page is gone');
        const response = await realFetch(input, init);
        if (patches === 26) throw new TypeError('the page is gone');
        return response;
      }
      return realFetch(input, init);
    };
    await a.engine.syncNow();
    a.engine.stop();
    globalThis.fetch = realFetch;
    expect(await remoteIds()).toHaveLength(26);
    // The next session: a new engine on the same storage.
    const again = new SyncEngine(
      a.vault,
      a.rest,
      vault.cryptoKey,
      {
        isOpen: () => false,
        flushNote: () => Promise.resolve(),
        editorText: () => null,
        setEditorText: () => undefined,
        saveCursor: () => Promise.resolve(),
        trashDays: () => 30,
        notify: () => undefined,
      },
      0,
      FAST,
    );
    await again.syncNow();
    await again.syncNow();
    expect(a.vault.dirtyItems()).toEqual([]);
    const remote = await remoteIds();
    expect(remote.sort()).toEqual([...ids].sort());
    const b = await device('B');
    await b.engine.reconcile();
    for (const [i, id] of ids.entries())
      expect(await b.vault.readText(id)).toBe(`text ${String(i)}`);
  });
});
