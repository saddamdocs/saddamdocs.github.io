/**
 * Unit tests for pasted and dropped images (`src/lib/vault/pasted.ts`, PLAN 4.2, 4.13): names
 * without spaces, the `attachments` setting, the accepted types and the 7 MB limit.
 */

import { describe, expect, it } from 'vitest';
import type { ItemKind, ItemRecord } from '../../src/lib/store/schema.ts';
import { imageType, planPaste } from '../../src/lib/vault/pasted.ts';
import { VaultIndex } from '../../src/lib/vault/tree.ts';

function rec(id: string, kind: ItemKind, name: string, parent = ''): ItemRecord {
  return {
    id,
    kind,
    name,
    parent,
    created: 0,
    updated: 0,
    device: 't',
    deleted: false,
    deletedAt: null,
    mime: null,
    sha256: null,
    extra: {},
    size: 0,
    gone: false,
    rev: 0,
    ts: null,
    dirty: true,
    dirtySince: 0,
    seq: 1,
    base: null,
    unreadable: false,
  };
}

/** 18 November 2026, 10:15:00 local time. */
const NOW = new Date(2026, 10, 18, 10, 15, 0).getTime();
const png = (name = 'image.png', size = 100): { name: string; type: string; size: number } => ({
  name,
  type: 'image/png',
  size,
});

describe('pasted images (PLAN 4.2, 4.13)', () => {
  const index = new VaultIndex([
    rec('ideas', 'folder', 'ideas'),
    rec('plan', 'note', 'plan', 'ideas'),
    rec('taken', 'file', 'pasted-20261118-101500.png', 'ideas'),
    rec('docs', 'folder', 'docs'),
    rec('att', 'folder', 'Attachments', 'docs'),
    rec('guide', 'note', 'guide', 'docs'),
    rec('root', 'note', 'root note'),
  ]);

  it('names a pasted image by local time, in the note folder, without spaces', () => {
    const plan = planPaste(index, 'root', 'note-folder', [png()], NOW);
    expect(plan).toEqual({
      ok: true,
      folder: '',
      parent: '',
      images: [
        {
          index: 0,
          name: 'pasted-20261118-101500.png',
          mime: 'image/png',
          link: 'pasted-20261118-101500.png',
        },
      ],
    });
  });

  it('adds -2, -3 when the name is taken or two images come in the same second', () => {
    const plan = planPaste(index, 'plan', 'note-folder', [png(), png()], NOW);
    expect(plan.ok && plan.images.map((i) => i.name)).toEqual([
      'pasted-20261118-101500-2.png',
      'pasted-20261118-101500-3.png',
    ]);
  });

  it('uses an existing attachments folder, whatever its case, and links into it', () => {
    const plan = planPaste(index, 'guide', 'attachments', [png()], NOW);
    expect(plan.ok && plan.folder).toBe('att');
    expect(plan.ok && plan.images[0]?.link).toBe('Attachments/pasted-20261118-101500.png');
  });

  it('asks for an attachments folder when there is none', () => {
    const plan = planPaste(index, 'plan', 'attachments', [png()], NOW);
    expect(plan.ok && plan.folder).toBeNull();
    expect(plan.ok && plan.parent).toBe('ideas');
    expect(plan.ok && plan.images[0]?.link).toBe('attachments/pasted-20261118-101500.png');
  });

  it('gives each type its extension, and guesses a missing type from the name', () => {
    const files = [
      { name: 'a', type: 'image/jpeg', size: 1 },
      { name: 'b', type: 'image/gif', size: 1 },
      { name: 'c', type: 'image/webp', size: 1 },
      { name: 'd', type: 'image/svg+xml', size: 1 },
      { name: 'photo.JPEG', type: '', size: 1 },
    ];
    const plan = planPaste(index, 'root', 'note-folder', files, NOW);
    expect(plan.ok && plan.images.map((i) => i.name.slice(-4))).toEqual([
      '.jpg',
      '.gif',
      'webp',
      '.svg',
      '.jpg',
    ]);
  });

  it('refuses anything that is not an image, and stores nothing', () => {
    expect(imageType({ name: 'doc.pdf', type: 'application/pdf', size: 1 })).toBeNull();
    expect(imageType({ name: 'x.bmp', type: 'image/bmp', size: 1 })).toBeNull();
    const plan = planPaste(
      index,
      'root',
      'note-folder',
      [png(), { name: 'doc.pdf', type: 'application/pdf', size: 1 }],
      NOW,
    );
    expect(plan).toEqual({ ok: false, problem: 'not-an-image' });
  });

  it('refuses an image over 7 MB, naming it', () => {
    const plan = planPaste(index, 'root', 'note-folder', [png('big.png', 7_000_001)], NOW);
    expect(plan).toEqual({ ok: false, problem: 'too-large', name: 'big.png' });
    expect(planPaste(index, 'root', 'note-folder', [png('ok.png', 7_000_000)], NOW).ok).toBe(true);
  });
});
