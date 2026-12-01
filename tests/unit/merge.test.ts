/**
 * Unit tests for `sync/merge.ts`: every row of the merge table of PLAN 6.3 (text, name and parent,
 * unknown metadata fields, settings, the deleted mark, deleted forever) and the conflict copy's
 * name.
 */

import { describe, expect, it } from 'vitest';
import {
  conflictName,
  mergeField,
  mergeItem,
  mergeSettings,
  mergeText,
  tombstoneAction,
  type MergeInput,
} from '../../src/lib/sync/merge.ts';
import type { ItemMeta } from '../../src/lib/store/schema.ts';
import { MAX_NAME_LENGTH, nameProblem } from '../../src/lib/vault/names.ts';

function meta(patch: Partial<ItemMeta> = {}): ItemMeta {
  return {
    name: 'plan',
    parent: '',
    created: 1,
    updated: 1,
    device: 'A',
    deleted: false,
    deletedAt: null,
    mime: null,
    sha256: null,
    extra: {},
    ...patch,
  };
}

function note(
  base: { meta?: Partial<ItemMeta>; text: string },
  ours: { meta?: Partial<ItemMeta>; text: string },
  theirs: { meta?: Partial<ItemMeta>; text: string },
): MergeInput {
  return {
    kind: 'note',
    baseMeta: meta(base.meta),
    baseText: ours.text === base.text ? null : base.text,
    ours: { meta: meta(ours.meta), text: ours.text },
    oursGone: false,
    theirs: { meta: meta(theirs.meta), text: theirs.text },
  };
}

const LINES = Array.from({ length: 40 }, (_, i) => `line ${String(i + 1)}`);
const BASE = LINES.join('\n');
function withLine(n: number, text: string): string {
  return LINES.map((l, i) => (i === n - 1 ? text : l)).join('\n');
}

describe('text (PLAN 6.3)', () => {
  it('takes theirs when ours equals the base, and ours when theirs does', () => {
    expect(mergeText('a', 'a', 'b')).toEqual({ text: 'b', conflict: false });
    expect(mergeText('a', 'b', 'a')).toEqual({ text: 'b', conflict: false });
    expect(mergeText('a', 'b', 'b')).toEqual({ text: 'b', conflict: false });
  });

  it('merges edits to different lines without a conflict', () => {
    const ours = withLine(2, 'ours on line 2');
    const theirs = withLine(40, 'theirs on line 40');
    const merged = mergeText(BASE, ours, theirs);
    expect(merged.conflict).toBe(false);
    expect(merged.text).toBe(
      LINES.map((l, i) => (i === 1 ? 'ours on line 2' : i === 39 ? 'theirs on line 40' : l)).join(
        '\n',
      ),
    );
  });

  it('keeps ours and reports a conflict when both changed the same line', () => {
    const merged = mergeText(BASE, withLine(5, 'ours'), withLine(5, 'theirs'));
    expect(merged).toEqual({ text: withLine(5, 'ours'), conflict: true });
  });

  it('merges lines, not words', () => {
    // Two edits on one line are a conflict even though they touch different words.
    expect(mergeText('one two three', 'ONE two three', 'one two THREE').conflict).toBe(true);
  });

  it('through mergeItem, a conflict keeps ours in the note and hands theirs to the copy', () => {
    const outcome = mergeItem(
      note({ text: BASE }, { text: withLine(5, 'ours') }, { text: withLine(5, 'theirs') }),
    );
    expect(outcome.text).toBe(withLine(5, 'ours'));
    expect(outcome.conflictText).toBe(withLine(5, 'theirs'));
  });

  it('when only the metadata changed here, baseText is null and the text is theirs', () => {
    const outcome = mergeItem(
      note({ text: 'old' }, { meta: { name: 'renamed' }, text: 'old' }, { text: 'new' }),
    );
    expect(outcome).toMatchObject({ text: 'new', conflictText: null });
    expect(outcome.meta.name).toBe('renamed');
  });
});

describe('name and parent (PLAN 6.3)', () => {
  it('takes the side that changed a field', () => {
    expect(mergeField('a', 'b', 'a')).toBe('b');
    expect(mergeField('a', 'a', 'c')).toBe('c');
  });

  it('takes theirs when both changed a field differently, or when the base is unknown', () => {
    expect(mergeField('a', 'b', 'c')).toBe('c');
    expect(mergeField(undefined, 'b', 'c')).toBe('c');
  });

  it('merges name and parent independently', () => {
    const outcome = mergeItem(
      note(
        { text: 'x' },
        { meta: { name: 'ours name' }, text: 'x' },
        { meta: { parent: 'folder00000000000001' }, text: 'x' },
      ),
    );
    expect(outcome.meta).toMatchObject({ name: 'ours name', parent: 'folder00000000000001' });
  });
});

describe('unknown metadata fields (PLAN 6.3)', () => {
  it('keeps the union, and theirs wins a clash', () => {
    const outcome = mergeItem(
      note(
        { text: 'x' },
        { meta: { extra: { colour: 'red', mine: 1 } }, text: 'x' },
        { meta: { extra: { colour: 'blue', yours: 2 } }, text: 'x' },
      ),
    );
    expect(outcome.meta.extra).toEqual({ colour: 'blue', mine: 1, yours: 2 });
  });
});

describe('settings (PLAN 6.3)', () => {
  const base = JSON.stringify({ fontSize: 16, theme: 'light', trashDays: 30 });

  it('merges per key with the name-and-parent rule', () => {
    const ours = JSON.stringify({ fontSize: 18, theme: 'light', trashDays: 30, onlyOurs: true });
    const theirs = JSON.stringify({ fontSize: 16, theme: 'solarized', trashDays: 7 });
    expect(JSON.parse(mergeSettings(base, ours, theirs))).toEqual({
      fontSize: 18,
      theme: 'solarized',
      trashDays: 7,
      onlyOurs: true,
    });
  });

  it('takes theirs for a key both changed', () => {
    const ours = JSON.stringify({ fontSize: 18, theme: 'light', trashDays: 30 });
    const theirs = JSON.stringify({ fontSize: 20, theme: 'light', trashDays: 30 });
    expect(JSON.parse(mergeSettings(base, ours, theirs))).toMatchObject({ fontSize: 20 });
  });

  it('compares nested values as JSON and survives a damaged text', () => {
    const b = JSON.stringify({ list: [1, 2] });
    expect(JSON.parse(mergeSettings(b, JSON.stringify({ list: [1, 2] }), b))).toEqual({
      list: [1, 2],
    });
    expect(JSON.parse(mergeSettings('{', '{"a":1}', '{"b":2}'))).toEqual({ a: 1, b: 2 });
  });

  it('is used for the settings item in mergeItem', () => {
    const outcome = mergeItem({
      kind: 'settings',
      baseMeta: meta({ name: 'settings' }),
      baseText: base,
      ours: {
        meta: meta({ name: 'settings' }),
        text: JSON.stringify({ fontSize: 18, theme: 'light', trashDays: 30 }),
      },
      oursGone: false,
      theirs: {
        meta: meta({ name: 'settings' }),
        text: JSON.stringify({ fontSize: 16, theme: 'solarized', trashDays: 30 }),
      },
    });
    expect(JSON.parse(outcome.text ?? '')).toEqual({
      fontSize: 18,
      theme: 'solarized',
      trashDays: 30,
    });
    expect(outcome.conflictText).toBeNull();
  });
});

describe('the deleted mark (PLAN 6.3)', () => {
  const trashed = { deleted: true, deletedAt: 50 };

  it('takes a deletion when only that side changed anything', () => {
    expect(
      mergeItem(note({ text: 'x' }, { text: 'x' }, { meta: trashed, text: 'x' })).meta,
    ).toMatchObject({ deleted: true, deletedAt: 50 });
    expect(
      mergeItem(note({ text: 'x' }, { meta: trashed, text: 'x' }, { text: 'x' })).meta,
    ).toMatchObject({ deleted: true, deletedAt: 50 });
  });

  it('takes a restore when only that side changed anything', () => {
    const base = { meta: trashed, text: 'x' };
    expect(mergeItem(note(base, { meta: trashed, text: 'x' }, { text: 'x' })).meta.deleted).toBe(
      false,
    );
    expect(mergeItem(note(base, { text: 'x' }, { meta: trashed, text: 'x' })).meta.deleted).toBe(
      false,
    );
  });

  it('a text change on one side beats a deletion on the other, and is kept', () => {
    const theirsDeleted = mergeItem(
      note({ text: 'x' }, { text: 'edited' }, { meta: trashed, text: 'x' }),
    );
    expect(theirsDeleted.meta.deleted).toBe(false);
    expect(theirsDeleted.text).toBe('edited');
    const oursDeleted = mergeItem(
      note({ text: 'x' }, { meta: trashed, text: 'x' }, { text: 'edited' }),
    );
    expect(oursDeleted.meta).toMatchObject({ deleted: false, deletedAt: null });
    expect(oursDeleted.text).toBe('edited');
  });

  it('a rename or a move on one side beats a deletion on the other', () => {
    expect(
      mergeItem(
        note({ text: 'x' }, { meta: { name: 'new' }, text: 'x' }, { meta: trashed, text: 'x' }),
      ).meta,
    ).toMatchObject({ deleted: false, name: 'new' });
    expect(
      mergeItem(
        note({ text: 'x' }, { meta: trashed, text: 'x' }, { meta: { parent: 'f' }, text: 'x' }),
      ).meta,
    ).toMatchObject({ deleted: false, parent: 'f' });
  });

  it('both deleted: deleted', () => {
    expect(
      mergeItem(note({ text: 'x' }, { meta: trashed, text: 'x' }, { meta: trashed, text: 'x' }))
        .meta.deleted,
    ).toBe(true);
  });

  it('works for folders, which have no text', () => {
    const outcome = mergeItem({
      kind: 'folder',
      baseMeta: meta(),
      baseText: null,
      ours: { meta: meta({ name: 'renamed' }), text: null },
      oursGone: false,
      theirs: { meta: meta(trashed), text: null },
    });
    expect(outcome.meta).toMatchObject({ deleted: false, name: 'renamed' });
    expect(outcome.text).toBeNull();
  });
});

describe('the deletion seen time (M3c)', () => {
  it('follows the side whose deletion stands', () => {
    const outcome = mergeItem(
      note({ text: 'x' }, { text: 'x' }, { meta: { deleted: true, deletionSeen: 42 }, text: 'x' }),
    );
    expect(outcome.meta).toMatchObject({ deleted: true, deletionSeen: 42 });
    const restored = mergeItem(
      note(
        { text: 'x' },
        { text: 'edited' },
        { meta: { deleted: true, deletionSeen: 42 }, text: 'x' },
      ),
    );
    expect(restored.meta).toMatchObject({ deleted: false, deletionSeen: null });
  });
});

describe('deleted forever on this device, not uploaded (PLAN 6.3, I8)', () => {
  function gone(theirs: Partial<ItemMeta>, base: Partial<ItemMeta> = { deleted: true }) {
    return mergeItem({
      kind: 'note',
      baseMeta: meta(base),
      baseText: null,
      ours: { meta: meta({ ...base }), text: null },
      oursGone: true,
      theirs: { meta: meta(theirs), text: 'their text' },
    });
  }

  it('a restore on the other side brings the item back as the database has it', () => {
    expect(gone({ deleted: false })).toMatchObject({ result: 'keep', text: 'their text' });
  });

  it('a change made while it was live on the other side brings it back', () => {
    expect(gone({ deleted: false }, { deleted: false })).toMatchObject({ result: 'keep' });
    expect(gone({ deleted: true, name: 'renamed' })).toMatchObject({ result: 'keep' });
  });

  it('stays gone when the other side also has it in the Trash', () => {
    expect(gone({ deleted: true })).toMatchObject({ result: 'gone', text: null });
    expect(gone({ deleted: true }, { deleted: false })).toMatchObject({ result: 'gone' });
  });
});

describe('a tombstone from the database (PLAN 6.3, "Deleted forever"; I2)', () => {
  const local = {
    kind: 'note' as const,
    gone: false,
    edited: false,
    inTrash: false,
    hasBytes: true,
  };

  it('an edit not uploaded yet wins: the item uploads again', () => {
    expect(tombstoneAction({ ...local, edited: true })).toBe('revive');
    expect(tombstoneAction({ ...local, edited: true, inTrash: true })).toBe('revive');
  });

  it('a clean item outside the Trash only moves to the Trash', () => {
    expect(tombstoneAction(local)).toBe('trash');
  });

  it('an item in the Trash, absent, or already gone is deleted forever', () => {
    expect(tombstoneAction({ ...local, inTrash: true })).toBe('delete');
    expect(tombstoneAction(undefined)).toBe('delete');
    expect(tombstoneAction({ ...local, gone: true })).toBe('delete');
  });

  it('a file whose bytes never arrived is simply removed', () => {
    expect(tombstoneAction({ ...local, kind: 'file', hasBytes: false })).toBe('delete');
    expect(tombstoneAction({ ...local, kind: 'file', hasBytes: false, edited: true })).toBe(
      'delete',
    );
    expect(tombstoneAction({ ...local, kind: 'file', hasBytes: true })).toBe('trash');
  });
});

describe('the conflict copy name (PLAN 4.5)', () => {
  const when = new Date(2026, 10, 17, 21, 40);

  it('follows `<name> (conflict YYYY-MM-DD HHmm, <device>)`', () => {
    expect(conflictName('plan', when, 'Linux · Brave')).toBe(
      'plan (conflict 2026-11-17 2140, Linux · Brave)',
    );
  });

  it('stays a valid name: shortened to the limit, device characters fixed', () => {
    const long = conflictName('x'.repeat(MAX_NAME_LENGTH), when, 'my: device?');
    expect([...long].length).toBeLessThanOrEqual(MAX_NAME_LENGTH);
    expect(long).toContain('(conflict 2026-11-17 2140, my_ device_)');
    expect(nameProblem(long, 'note')).toBeNull();
  });
});
