/**
 * Unit tests for `sync/folders.ts` (rules F1 to F3, cycle repair, the upload order around deleted
 * folders) and `sync/purge.ts` (emptying the Trash by the database's time, I9).
 */

import { describe, expect, it } from 'vitest';
import type { ItemRecord } from '../../src/lib/store/schema.ts';
import {
  cycleBreaks,
  f1Restores,
  f2Cancels,
  f3Restores,
  f4Restores,
  folderMustWait,
} from '../../src/lib/sync/folders.ts';
import { DAY_MS, expiredBySync } from '../../src/lib/sync/purge.ts';
import { metaOf, newRecord } from '../../src/lib/vault/records.ts';
import { VaultIndex } from '../../src/lib/vault/tree.ts';

/** A synced, clean item; `patch` overrides any field. */
function item(
  id: string,
  kind: ItemRecord['kind'],
  parent: string,
  patch: Partial<ItemRecord> = {},
) {
  const r = newRecord({ id: id.padEnd(20, '0'), kind, name: id, parent }, 1, 'A');
  return { ...r, rev: 1, ts: 100, dirty: false, dirtySince: null, ...patch };
}
const F = 'f'.padEnd(20, '0');
const G = 'g'.padEnd(20, '0');
const N = 'n'.padEnd(20, '0');
const all = (): true => true;

describe('F1: a folder deletion arrives while changes inside wait here', () => {
  it('brings the folder back, with every deleted folder between it and the change', () => {
    const index = new VaultIndex([
      item('f', 'folder', '', { deleted: true, ts: 200 }),
      item('g', 'folder', F, { deleted: true }),
      item('n', 'note', G, { dirty: true }),
    ]);
    expect(f1Restores(index, [F])).toEqual(new Set([F, G]));
  });

  it('does nothing when nothing inside is dirty, or the dirty item is itself deleted', () => {
    const clean = new VaultIndex([
      item('f', 'folder', '', { deleted: true }),
      item('n', 'note', F),
    ]);
    expect(f1Restores(clean, [F]).size).toBe(0);
    const trashed = new VaultIndex([
      item('f', 'folder', '', { deleted: true }),
      item('n', 'note', F, { dirty: true, deleted: true }),
    ]);
    expect(f1Restores(trashed, [F]).size).toBe(0);
  });
});

describe('F2: this device deleted a folder, not uploaded, and an item inside arrives', () => {
  it('cancels the deletion and names the item', () => {
    const folder = item('f', 'folder', '');
    const deleted = { ...folder, deleted: true, dirty: true, base: metaOf(folder) };
    const index = new VaultIndex([deleted, item('n', 'note', F, { rev: 2 })]);
    expect(f2Cancels(index, [N])).toEqual(new Map([[F, N]]));
  });

  it('leaves an uploaded deletion alone (that is F3)', () => {
    const index = new VaultIndex([
      item('f', 'folder', '', { deleted: true }),
      item('n', 'note', F, { rev: 2 }),
    ]);
    expect(f2Cancels(index, [N]).size).toBe(0);
  });
});

describe('F3: an item inside a deleted folder is newer than the deletion', () => {
  it('brings the folder back by comparing the two database times', () => {
    const later = new VaultIndex([
      item('f', 'folder', '', { deleted: true, ts: 200 }),
      item('n', 'note', F, { ts: 300 }),
    ]);
    expect(f3Restores(later)).toEqual(new Set([F]));
    const earlier = new VaultIndex([
      item('f', 'folder', '', { deleted: true, ts: 200 }),
      item('n', 'note', F, { ts: 150 }),
    ]);
    expect(f3Restores(earlier).size).toBe(0);
  });

  it('ignores a deletion not uploaded yet and items deleted themselves', () => {
    const folder = item('f', 'folder', '', { ts: 200 });
    const index = new VaultIndex([
      { ...folder, deleted: true, dirty: true, base: metaOf(folder) },
      item('n', 'note', F, { ts: 300 }),
    ]);
    expect(f3Restores(index).size).toBe(0);
    const selfDeleted = new VaultIndex([
      item('f', 'folder', '', { deleted: true, ts: 200 }),
      item('n', 'note', F, { ts: 300, deleted: true }),
    ]);
    expect(f3Restores(selfDeleted).size).toBe(0);
  });
});

describe('F4: a deletion this device uploaded meets a change inside it, unseen', () => {
  it('brings the folder back, also when it was deleted forever here', () => {
    const trashed = new VaultIndex([
      item('f', 'folder', '', { deleted: true, deletedHere: true }),
      item('n', 'note', F, { rev: 1 }),
    ]);
    expect(f4Restores(trashed, [N])).toEqual(new Set([F]));
    const gone = new VaultIndex([
      item('f', 'folder', '', { deleted: true, gone: true, deletedHere: true }),
      item('n', 'note', F, { rev: 1 }),
    ]);
    expect(f4Restores(gone, [N])).toEqual(new Set([F]));
  });

  it("leaves another device's deletion alone (that one is F3's)", () => {
    const index = new VaultIndex([
      item('f', 'folder', '', { deleted: true }),
      item('n', 'note', F, { rev: 1 }),
    ]);
    expect(f4Restores(index, [N]).size).toBe(0);
  });
});

describe('F3 with the time the deletion had seen (M3c)', () => {
  it('compares with deletionSeen rather than the deletion time', () => {
    const index = new VaultIndex([
      item('f', 'folder', '', { deleted: true, ts: 300, deletionSeen: 100 }),
      item('n', 'note', F, { ts: 200 }),
    ]);
    // Older than the deletion, but not seen by the deleting device: the folder comes back.
    expect(f3Restores(index)).toEqual(new Set([F]));
    const seen = new VaultIndex([
      item('f', 'folder', '', { deleted: true, ts: 300, deletionSeen: 250 }),
      item('n', 'note', F, { ts: 200 }),
    ]);
    expect(f3Restores(seen).size).toBe(0);
  });
});

describe('tree repair: cycles', () => {
  it('moves the smallest id of a loop to the root, the same on every device', () => {
    const index = new VaultIndex([
      item('g', 'folder', F),
      item('f', 'folder', G),
      item('n', 'note', F),
    ]);
    expect(cycleBreaks(index)).toEqual([F]);
  });

  it('finds no loop in an ordinary tree', () => {
    const index = new VaultIndex([item('f', 'folder', ''), item('g', 'folder', F)]);
    expect(cycleBreaks(index)).toEqual([]);
  });
});

describe('upload order around deleted folders (PLAN 5.8)', () => {
  it('a deletion waits for changes inside to upload', () => {
    const folder = item('f', 'folder', '');
    const deleted = { ...folder, deleted: true, dirty: true, base: metaOf(folder) };
    const index = new VaultIndex([deleted, item('n', 'note', F, { dirty: true })]);
    expect(folderMustWait(index, deleted, all)).toBe(true);
    expect(folderMustWait(index, deleted, () => false)).toBe(false);
  });

  it("a purged folder's tombstone waits for the tombstones of its contents", () => {
    const gone = (r: ItemRecord): ItemRecord => ({ ...r, gone: true, deleted: true, dirty: true });
    const folder = gone(item('f', 'folder', '', { deleted: true }));
    const index = new VaultIndex([
      folder,
      gone(item('g', 'folder', F)),
      gone(item('n', 'note', G)),
    ]);
    expect(folderMustWait(index, folder, all)).toBe(true);
    const contentsDone = new VaultIndex([
      folder,
      item('n', 'note', F, { gone: true, deleted: true }),
    ]);
    expect(folderMustWait(contentsDone, folder, all)).toBe(false);
  });
});

describe('purge by the database time (PLAN 6.3, I9)', () => {
  it('purges a Trash entry once the cursor is past its deletion time plus the setting', () => {
    const index = new VaultIndex([item('n', 'note', '', { deleted: true, ts: 1000 })]);
    expect(expiredBySync(index, 1000 + 30 * DAY_MS - 1, 30)).toEqual([]);
    expect(expiredBySync(index, 1000 + 30 * DAY_MS, 30)).toEqual([N]);
  });

  it('never purges a deletion not uploaded yet, nor by the device clock', () => {
    const note = item('n', 'note', '', { ts: 1000 });
    const pending = { ...note, deleted: true, dirty: true, base: metaOf(note), deletedAt: 0 };
    expect(expiredBySync(new VaultIndex([pending]), 1000 + 400 * DAY_MS, 30)).toEqual([]);
  });

  it('lists a deleted folder as one entry, not its contents', () => {
    const index = new VaultIndex([
      item('f', 'folder', '', { deleted: true, ts: 1000 }),
      item('n', 'note', F, { ts: 900 }),
    ]);
    expect(expiredBySync(index, 1000 + 30 * DAY_MS, 30)).toEqual([F]);
  });
});
