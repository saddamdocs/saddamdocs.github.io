/**
 * Unit tests of `app/openFiles.ts` (PLAN-ADDENDUM-1 10): reading a launch, turning a file into a
 * note by the import rules of PLAN 4.15, finding an earlier copy, naming a new one, and telling
 * whether a note links to images that could not come along.
 *
 * Talks to: `src/lib/app/openFiles.ts`.
 */

import { describe, expect, it } from 'vitest';
import {
  copyName,
  earlierCopies,
  linksLocalImages,
  noteFromFile,
  readLaunchFiles,
  type LaunchHandle,
} from '../../src/lib/app/openFiles.ts';
import type { Sibling } from '../../src/lib/vault/names.ts';

/** The UTF-8 bytes of a text. */
const bytes = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);

/** A note sibling. */
const note = (id: string, name: string): Sibling => ({ id, name, kind: 'note' });

describe('reading a launch', () => {
  it('reads each file, and keeps one that is a folder or cannot be read, with no bytes', async () => {
    const handles: LaunchHandle[] = [
      { kind: 'file', name: 'a.md', getFile: () => Promise.resolve(new File(['# A'], 'a.md')) },
      { kind: 'directory', name: 'folder' },
      { kind: 'file', name: 'gone.md', getFile: () => Promise.reject(new Error('NotFound')) },
    ];
    const files = await readLaunchFiles({ files: handles });
    expect(files.map((f) => f.name)).toEqual(['a.md', 'folder', 'gone.md']);
    expect(new TextDecoder().decode(files[0]?.bytes ?? new Uint8Array())).toBe('# A');
    expect(files[1]?.bytes).toBeNull();
    expect(files[2]?.bytes).toBeNull();
  });
});

describe('a file as a note (PLAN 4.15 rules)', () => {
  it('takes the name without the extension and the text with \\n line endings', () => {
    expect(noteFromFile('Diário.md', bytes('﻿# Olá\r\nmundo\r\n'))).toEqual({
      ok: true,
      file: 'Diário.md',
      name: 'Diário',
      text: '# Olá\nmundo\n',
    });
    expect(noteFromFile('notes.MARKDOWN', bytes('x'))).toMatchObject({ ok: true, name: 'notes' });
  });
  it('makes an invalid name valid', () => {
    expect(noteFromFile('a:b?.md', bytes(''))).toMatchObject({ ok: true, name: 'a_b_' });
    expect(noteFromFile('CON.md', bytes(''))).toMatchObject({ ok: true, name: 'CON_' });
  });
  it('refuses what is not UTF-8 Markdown, or could not be read', () => {
    expect(noteFromFile('a.txt', bytes('x'))).toEqual({
      ok: false,
      file: 'a.txt',
      problem: 'not-markdown',
    });
    expect(noteFromFile('a.md', new Uint8Array([0xff, 0xfe, 0x00]))).toMatchObject({
      ok: false,
      problem: 'not-utf8',
    });
    expect(noteFromFile('a.md', null)).toMatchObject({ ok: false, problem: 'unreadable' });
  });
});

describe('earlier copies and new names', () => {
  const siblings = [
    note('1', 'Plan'),
    note('2', 'plan (2)'),
    note('3', 'Plan (old)'),
    note('4', 'Planning'),
    { id: '5', name: 'Plan', kind: 'folder' } satisfies Sibling,
  ];
  it('lists the notes named as the file, or with (n), ignoring case, the plain name first', () => {
    expect(earlierCopies('Plan', siblings)).toEqual(['1', '2']);
    expect(earlierCopies('Other', siblings)).toEqual([]);
  });
  it('escapes the name, so its characters are not a pattern', () => {
    expect(earlierCopies('a.b', [note('1', 'a.b (2)'), note('2', 'axb (2)')])).toEqual(['1']);
  });
  it('names a new copy with the first free (n)', () => {
    expect(copyName('Fresh', siblings)).toBe('Fresh');
    expect(copyName('Plan', siblings)).toBe('Plan (3)');
  });
});

describe('images that could not come along', () => {
  it('is true for a relative image link, false for web images and code', () => {
    expect(linksLocalImages('![a](pics/a.png)')).toBe(true);
    expect(linksLocalImages('![a](https://example.org/a.png)')).toBe(false);
    expect(linksLocalImages('`![a](pics/a.png)`')).toBe(false);
    expect(linksLocalImages('No images.')).toBe(false);
  });
});
