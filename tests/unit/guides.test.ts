/**
 * The guide notes (PLAN 7, M11): the manual's shortcut table lists exactly the app's shortcuts,
 * the README lists every one too, and `Vault.addGuides` creates, keeps, restores and recreates the
 * guides as the plan says, with their fixed ids.
 */

import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { allShortcutLabels } from '../../src/lib/app/shortcuts.ts';
import { openVault } from '../../src/lib/store/db.ts';
import { isId } from '../../src/lib/vault/ids.ts';
import { loadGuides, MANUAL_ID, MARKDOWN_GUIDE_ID } from '../../src/lib/vault/guides/index.ts';
import { Vault } from '../../src/lib/vault/operations.ts';

const GUIDE_NOTES = await loadGuides();

/** The keys in the first column of the manual's "Every shortcut" table. */
function manualShortcuts(text: string): string[] {
  const section = text.split('\n## Every shortcut\n')[1]?.split('\n## ')[0] ?? '';
  const rows = section.split('\n').filter((l) => l.startsWith('| `'));
  return rows.flatMap((row) =>
    (row.split(' | ')[0] ?? '')
      .replace(/^\| /, '')
      .split(/, | or /)
      .map((k) => k.replace(/`/g, '').trim()),
  );
}

describe('the manual lists every shortcut (PLAN 7, M11)', () => {
  const manual = GUIDE_NOTES.find((g) => g.id === MANUAL_ID)?.text ?? '';

  it('has exactly the app’s shortcuts, each once', () => {
    const listed = manualShortcuts(manual);
    expect(listed.length).toBeGreaterThan(20);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual([...allShortcutLabels()].sort());
  });

  it('names Shift+right-click for the browser’s menu (PLAN 4.18)', () => {
    expect(manual).toContain('`Shift+right-click`');
  });
});

describe('the guides themselves', () => {
  it('have valid fixed ids and English names', () => {
    expect(GUIDE_NOTES.map((g) => g.id)).toEqual([MANUAL_ID, MARKDOWN_GUIDE_ID]);
    for (const g of GUIDE_NOTES) expect(isId(g.id)).toBe(true);
    expect(GUIDE_NOTES.map((g) => g.name)).toEqual(['Tamanduá manual', 'Writing in Markdown']);
  });

  it('use \\n line endings and start with text, not a title (the note title shows the name)', () => {
    for (const g of GUIDE_NOTES) {
      expect(g.text).not.toContain('\r');
      expect(g.text.startsWith('#')).toBe(false);
      expect(g.text.endsWith('\n')).toBe(true);
    }
  });

  it('the manual is about two printed pages', () => {
    const words = (GUIDE_NOTES[0]?.text ?? '').split(/\s+/).filter(Boolean).length;
    expect(words).toBeGreaterThan(900);
    expect(words).toBeLessThan(2000);
  });
});

describe('Vault.addGuides', () => {
  let vault: Vault;
  let count = 0;

  beforeEach(async () => {
    count += 1;
    const opened = await openVault(`guides-${String(count)}`);
    if (opened.kind !== 'ok') throw new Error(opened.kind);
    vault = await Vault.load(opened.db, () => 'Linux · Brave');
  });

  it('creates both at the root with their fixed ids and texts', async () => {
    expect(await vault.addGuides(GUIDE_NOTES)).toEqual([MANUAL_ID, MARKDOWN_GUIDE_ID]);
    const manual = vault.index.get(MANUAL_ID);
    expect(manual?.parent).toBe('');
    expect(manual?.name).toBe('Tamanduá manual');
    expect(manual?.dirty).toBe(true);
    expect(await vault.readText(MARKDOWN_GUIDE_ID)).toBe(GUIDE_NOTES[1]?.text);
  });

  it('leaves a live guide as it is, edited or moved', async () => {
    await vault.addGuides(GUIDE_NOTES);
    await vault.saveText(MANUAL_ID, 'my own notes now');
    const folder = await vault.createFolder('');
    if (!folder.ok) throw new Error(folder.problem);
    await vault.move(MARKDOWN_GUIDE_ID, folder.value.id);
    expect(await vault.addGuides(GUIDE_NOTES)).toEqual([MANUAL_ID, MARKDOWN_GUIDE_ID]);
    expect(await vault.readText(MANUAL_ID)).toBe('my own notes now');
    expect(vault.index.get(MARKDOWN_GUIDE_ID)?.parent).toBe(folder.value.id);
  });

  it('restores a guide from the Trash', async () => {
    await vault.addGuides(GUIDE_NOTES);
    await vault.delete(MANUAL_ID);
    expect(vault.index.inTrash(MANUAL_ID)).toBe(true);
    expect(await vault.addGuides(GUIDE_NOTES)).toEqual([MANUAL_ID, MARKDOWN_GUIDE_ID]);
    expect(vault.index.isLive(MANUAL_ID)).toBe(true);
  });

  it('creates a guide deleted forever again, with a new id', async () => {
    await vault.addGuides(GUIDE_NOTES);
    // As if uploaded, so deleting forever keeps a local tombstone (PLAN 5.5).
    await vault.markUploaded(
      MANUAL_ID,
      1,
      vault.index.get(MANUAL_ID)?.seq ?? 0,
      (await vault.readForUpload(MANUAL_ID))!,
    );
    await vault.delete(MANUAL_ID);
    await vault.deleteForever([MANUAL_ID]);
    expect(vault.index.get(MANUAL_ID)?.gone).toBe(true);
    const [manual] = await vault.addGuides(GUIDE_NOTES);
    expect(manual).not.toBe(MANUAL_ID);
    expect(isId(manual ?? '')).toBe(true);
    expect(vault.index.get(manual ?? '')?.name).toBe('Tamanduá manual');
  });

  it('takes " (2)" when another note at the root has the name', async () => {
    const other = await vault.createNote('', 'Tamanduá manual');
    if (!other.ok) throw new Error(other.problem);
    await vault.addGuides(GUIDE_NOTES);
    expect(vault.index.get(MANUAL_ID)?.name).toBe('Tamanduá manual (2)');
  });
});

describe('the README lists every shortcut (PLAN 2, definition of done)', () => {
  it('names each one', () => {
    const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
    const missing = allShortcutLabels().filter((label) => !readme.includes(label));
    expect(missing).toEqual([]);
  });
});
