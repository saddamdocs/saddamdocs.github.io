/**
 * Unit tests of `app/openFiles.ts` (PLAN-ADDENDUM-1 10, as changed at the M10f gate): Markdown
 * names, the name a file shows, reading a file's text and writing it back in its own format
 * (`\r\n`, byte-order mark), whether a file can be written, and naming a copy in the vault.
 *
 * Talks to: `src/lib/app/openFiles.ts`.
 */

import { describe, expect, it } from 'vitest';
import {
  copyName,
  decodeText,
  earlierCopies,
  encodeText,
  isExternal,
  isMarkdownName,
  shownName,
  writeAccess,
  type LaunchHandle,
} from '../../src/lib/app/openFiles.ts';
import type { Sibling } from '../../src/lib/vault/names.ts';

/** The UTF-8 bytes of a text. */
const bytes = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);

/** A note sibling. */
const note = (id: string, name: string): Sibling => ({ id, name, kind: 'note' });

describe('names', () => {
  it('knows Markdown files and the ids of files outside the vault', () => {
    expect(isMarkdownName('a.md')).toBe(true);
    expect(isMarkdownName('b.MARKDOWN')).toBe(true);
    expect(isMarkdownName('c.txt')).toBe(false);
    expect(isExternal('ext:abc1')).toBe(true);
    expect(isExternal('0abc')).toBe(false);
  });
  it('shows a file without its extension, made valid as a note name', () => {
    expect(shownName('Diário.md')).toBe('Diário');
    expect(shownName('a:b?.markdown')).toBe('a_b_');
  });
});

describe('text and its format', () => {
  it('reads \\n text and remembers \\r\\n and a byte-order mark', () => {
    expect(decodeText(bytes('\uFEFF# Olá\r\nmundo\r\n'))).toEqual({
      text: '# Olá\nmundo\n',
      format: { crlf: true, bom: true },
    });
    expect(decodeText(bytes('plain\n'))).toEqual({
      text: 'plain\n',
      format: { crlf: false, bom: false },
    });
  });
  it('refuses what is not UTF-8', () => {
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x00]))).toBeNull();
  });
  it('writes the text back in the file’s format', () => {
    expect(encodeText('a\nb\n', { crlf: true, bom: true })).toBe('\uFEFFa\r\nb\r\n');
    expect(encodeText('a\nb\n', { crlf: false, bom: false })).toBe('a\nb\n');
    const round = decodeText(bytes('x\r\ny'));
    expect(round && encodeText(round.text, round.format)).toBe('x\r\ny');
  });
});

describe('write access', () => {
  const file: LaunchHandle = { kind: 'file', name: 'a.md' };
  const writable = { write: () => Promise.resolve(), close: () => Promise.resolve() };
  it('is none without the write method, and follows the permission otherwise', async () => {
    expect(await writeAccess(file)).toBe('none');
    const ask: LaunchHandle = {
      ...file,
      createWritable: () => Promise.resolve(writable),
      queryPermission: () => Promise.resolve('prompt'),
    };
    expect(await writeAccess(ask)).toBe('ask');
    const granted: LaunchHandle = { ...ask, queryPermission: () => Promise.resolve('granted') };
    expect(await writeAccess(granted)).toBe('granted');
    const broken: LaunchHandle = { ...ask, queryPermission: () => Promise.reject(new Error('x')) };
    expect(await writeAccess(broken)).toBe('ask');
  });
});

describe('copies in the vault', () => {
  const siblings = [
    note('1', 'Plan'),
    note('2', 'plan (2)'),
    note('3', 'Plan (old)'),
    note('4', 'Planning'),
    { id: '5', name: 'Plan', kind: 'folder' } satisfies Sibling,
  ];
  it('finds the notes named as the file, or with (n), ignoring case, the plain name first', () => {
    expect(earlierCopies('Plan', siblings)).toEqual(['1', '2']);
    expect(earlierCopies('Other', siblings)).toEqual([]);
    expect(earlierCopies('a.b', [note('1', 'a.b (2)'), note('2', 'axb (2)')])).toEqual(['1']);
  });
  it('names a new copy with the first free (n)', () => {
    expect(copyName('Fresh', siblings)).toBe('Fresh');
    expect(copyName('Plan', siblings)).toBe('Plan (3)');
  });
});
