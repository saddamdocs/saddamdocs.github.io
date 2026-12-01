/**
 * Unit tests for the vault operations that sync's merges and deletions use (M3b, PLAN 6.3): the
 * base text kept for merges, applying a merge with its conflict copy, tombstones, the folder rules'
 * restores and cancellations, and the cycle repair. In-memory IndexedDB (fake-indexeddb).
 */

import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { openVault } from '../../src/lib/store/db.ts';
import { mergeItem } from '../../src/lib/sync/merge.ts';
import { metaOf } from '../../src/lib/vault/records.ts';
import { Vault } from '../../src/lib/vault/operations.ts';

let vault: Vault;
let now: number;
let dbCount = 0;

function ok<T>(result: { ok: true; value: T } | { ok: false; problem: string }): T {
  if (!result.ok) throw new Error(`refused: ${result.problem}`);
  return result.value;
}

/** Marks an item uploaded as revision `rev`, as a finished push does. */
async function uploaded(id: string, rev = 1): Promise<void> {
  const source = await vault.readForUpload(id);
  if (source === null) throw new Error('no item');
  await vault.markUploaded(id, rev, source.item.seq, source);
  await vault.setSyncFields(id, { ts: 1000 * rev });
}

beforeEach(async () => {
  dbCount += 1;
  const opened = await openVault(`test-vault-sync-${String(dbCount)}`);
  if (opened.kind !== 'ok') throw new Error(opened.kind);
  now = Date.UTC(2026, 11, 1, 12);
  vault = await Vault.load(
    opened.db,
    () => 'Device A',
    () => now,
  );
});

describe('the base text kept for merges (PLAN 5.3)', () => {
  it('is captured on the first text change even when a rename came first', async () => {
    const n = ok(await vault.createNote('', 'plan'));
    await vault.saveText(n.id, 'synced text');
    await uploaded(n.id);
    ok(await vault.rename(n.id, 'renamed'));
    await vault.saveText(n.id, 'edited here');
    const stored = await vault.db.get('texts', n.id);
    expect(stored?.baseText).toBe('synced text');
  });
});

describe('applyMerge (PLAN 6.3, "Pull" step 5)', () => {
  it('stores a clean merge as the record, clean', async () => {
    const n = ok(await vault.createNote('', 'plan'));
    await vault.saveText(n.id, 'a\nb\nc');
    await uploaded(n.id);
    await vault.saveText(n.id, 'A\nb\nc');
    const item = vault.index.get(n.id);
    if (item === undefined) throw new Error('missing');
    const theirsMeta = metaOf(item);
    const outcome = mergeItem({
      kind: 'note',
      baseMeta: item.base,
      baseText: 'a\nb\nc',
      ours: { meta: metaOf(item), text: 'A\nb\nc' },
      oursGone: false,
      theirs: { meta: theirsMeta, text: 'A\nb\nc' },
    });
    await vault.applyMerge(
      n.id,
      { rev: 2, ts: 2000, meta: theirsMeta, text: 'A\nb\nc', size: 5 },
      outcome,
      null,
    );
    expect(vault.index.get(n.id)).toMatchObject({ rev: 2, ts: 2000, dirty: false, base: null });
  });

  it('keeps a merged result that differs from the record dirty, with the record as its base', async () => {
    const n = ok(await vault.createNote('', 'plan'));
    await vault.saveText(n.id, 'a\nb\nc');
    await uploaded(n.id);
    await vault.saveText(n.id, 'A\nb\nc');
    const item = vault.index.get(n.id);
    if (item === undefined) throw new Error('missing');
    const theirs = { meta: metaOf(item), text: 'a\nb\nC' };
    const outcome = mergeItem({
      kind: 'note',
      baseMeta: item.base,
      baseText: 'a\nb\nc',
      ours: { meta: metaOf(item), text: 'A\nb\nc' },
      oursGone: false,
      theirs,
    });
    await vault.applyMerge(n.id, { rev: 2, ts: 2000, ...theirs, size: 5 }, outcome, null);
    expect(await vault.readText(n.id)).toBe('A\nb\nC');
    expect(vault.index.get(n.id)).toMatchObject({ rev: 2, dirty: true });
    expect((await vault.db.get('texts', n.id))?.baseText).toBe('a\nb\nC');
  });

  it('creates the conflict copy beside the note, holding theirs, to upload as new', async () => {
    const f = ok(await vault.createFolder('', 'work'));
    const n = ok(await vault.createNote(f.id, 'plan'));
    await vault.saveText(n.id, 'line');
    await uploaded(n.id);
    await vault.saveText(n.id, 'ours');
    const item = vault.index.get(n.id);
    if (item === undefined) throw new Error('missing');
    const theirs = { meta: metaOf(item), text: 'theirs' };
    const outcome = mergeItem({
      kind: 'note',
      baseMeta: item.base,
      baseText: 'line',
      ours: { meta: metaOf(item), text: 'ours' },
      oursGone: false,
      theirs,
    });
    const copy = await vault.applyMerge(
      n.id,
      { rev: 2, ts: 2000, ...theirs, size: 6 },
      outcome,
      'plan (conflict 2026-12-01 1200, Device B)',
    );
    expect(await vault.readText(n.id)).toBe('ours');
    expect(copy).not.toBeNull();
    const copyItem = vault.index.get(copy ?? '');
    expect(copyItem).toMatchObject({
      name: 'plan (conflict 2026-12-01 1200, Device B)',
      parent: f.id,
      rev: 0,
      dirty: true,
    });
    expect(await vault.readText(copy ?? '')).toBe('theirs');
  });
});

describe('applyTombstone (PLAN 6.3, "Deleted forever")', () => {
  it('delete: drops the text and keeps a clean local tombstone at the record revision', async () => {
    const n = ok(await vault.createNote('', 'plan'));
    await vault.saveText(n.id, 'text');
    await uploaded(n.id);
    await vault.applyTombstone(n.id, 'note', 3, 3000, 'delete');
    expect(vault.index.get(n.id)).toMatchObject({ gone: true, rev: 3, ts: 3000, dirty: false });
    expect(await vault.readText(n.id)).toBeNull();
  });

  it('delete: creates a tombstone for an item this device never had', async () => {
    await vault.applyTombstone('unknown0000000000000', 'note', 2, 2000, 'delete');
    expect(vault.index.get('unknown0000000000000')).toMatchObject({ gone: true, rev: 2 });
    expect(vault.index.rows(new Set(), true)).toEqual([]);
  });

  it('trash: moves the item to the Trash as a change that uploads at the next revision', async () => {
    const n = ok(await vault.createNote('', 'plan'));
    await vault.saveText(n.id, 'kept');
    await uploaded(n.id);
    await vault.applyTombstone(n.id, 'note', 2, 2000, 'trash');
    expect(vault.index.get(n.id)).toMatchObject({
      deleted: true,
      gone: false,
      rev: 2,
      dirty: true,
    });
    expect(await vault.readText(n.id)).toBe('kept');
  });

  it('revive: a file keeps its edit and sends its bytes again', async () => {
    const [id] = await vault.importItems('', [
      {
        kind: 'file',
        name: 'map.png',
        parent: -1,
        bytes: new Uint8Array([1, 2, 3]),
        mime: 'image/png',
      },
    ]);
    if (id === undefined) throw new Error('no file');
    await uploaded(id);
    ok(await vault.rename(id, 'renamed.png'));
    await vault.applyTombstone(id, 'file', 2, 2000, 'revive');
    expect(vault.index.get(id)).toMatchObject({
      name: 'renamed.png',
      rev: 2,
      dirty: true,
      needsBlob: true,
    });
    expect((await vault.readForUpload(id))?.bytes).toEqual(new Uint8Array([1, 2, 3]));
  });
});

describe('folder rules and tree repair', () => {
  it('cancelDeletions: a folder whose only change was the deletion is clean again', async () => {
    const f = ok(await vault.createFolder('', 'work'));
    await uploaded(f.id);
    ok(await vault.delete(f.id));
    await vault.cancelDeletions([f.id]);
    expect(vault.index.get(f.id)).toMatchObject({ deleted: false, dirty: false, base: null });
  });

  it('cancelDeletions: other changes stay dirty', async () => {
    const f = ok(await vault.createFolder('', 'work'));
    await uploaded(f.id);
    ok(await vault.rename(f.id, 'renamed'));
    ok(await vault.delete(f.id));
    await vault.cancelDeletions([f.id]);
    expect(vault.index.get(f.id)).toMatchObject({ deleted: false, dirty: true, name: 'renamed' });
  });

  it('restoreFolders brings folders back as changes to upload', async () => {
    const f = ok(await vault.createFolder('', 'work'));
    ok(await vault.delete(f.id));
    await uploaded(f.id);
    await vault.restoreFolders([f.id]);
    expect(vault.index.get(f.id)).toMatchObject({ deleted: false, dirty: true });
    expect(vault.index.get(f.id)?.base?.deleted).toBe(true);
  });

  it('moveToRoot moves an item to the root as a change', async () => {
    const f = ok(await vault.createFolder('', 'work'));
    const n = ok(await vault.createNote(f.id, 'plan'));
    await uploaded(n.id);
    await vault.moveToRoot([n.id]);
    expect(vault.index.get(n.id)).toMatchObject({ parent: '', dirty: true });
  });
});

describe('reconcile (PLAN 6.3)', () => {
  it('resetSync sets every revision to 0, keeps the base, and drops local tombstones', async () => {
    const n = ok(await vault.createNote('', 'plan'));
    const gone = ok(await vault.createNote('', 'gone'));
    await uploaded(n.id);
    await uploaded(gone.id);
    await vault.deleteForever([gone.id]);
    await vault.resetSync();
    expect(vault.index.get(n.id)).toMatchObject({ rev: 0, ts: null });
    expect(vault.index.get(gone.id)).toBeUndefined();
  });

  it('prepareMissing uploads what the database lacks and deletes nothing', async () => {
    const kept = ok(await vault.createNote('', 'in the database'));
    const missing = ok(await vault.createNote('', 'not there'));
    await uploaded(kept.id);
    await uploaded(missing.id);
    await vault.prepareMissing(new Set([kept.id]));
    expect(vault.index.get(kept.id)).toMatchObject({ rev: 1, dirty: false });
    expect(vault.index.get(missing.id)).toMatchObject({ rev: 0, dirty: true, gone: false });
  });
});
