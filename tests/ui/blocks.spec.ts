/**
 * M5 UI tests of live preview's block rows (PLAN 4.2, 6.1): images from the vault, the missing
 * image box, rendered tables and their click-to-edit, and pasting and dropping images (PLAN 4.2
 * "Typing behaviour", 4.13), and the large-note fallback (PLAN 8). Paste and drop are dispatched as
 * real DOM events carrying files, as the browser would send them; a drop is preceded by the
 * `dragover` that decides whether the browser allows it, on the element under the pointer.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal, treeRow } from '../support/app.ts';
import { editorText, nextFrames, selection, setCursor, setText } from '../support/editor.ts';
import { largeNote } from '../support/largeNote.ts';

/** A 16 × 16 PNG (the import fixture's), as base64. */
const PNG = readFileSync(
  fileURLToPath(new URL('../fixtures/import/source/images/img.png', import.meta.url)),
).toString('base64');

/** Opens a new note in a fresh vault and puts the cursor in it. */
async function freshNote(page: Page, name = 'Pictures'): Promise<void> {
  await startLocal(page);
  await newNote(page, name);
  await page.locator('.cm-content').click();
}

/** Pastes files into the editor, as the browser does for a pasted image. */
async function pasteFiles(
  page: Page,
  files: { name: string; type: string; base64?: string; size?: number }[],
): Promise<void> {
  await page.locator('.cm-content').evaluate((content, list) => {
    const data = new DataTransfer();
    for (const f of list) {
      const bytes =
        f.base64 !== undefined
          ? Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0))
          : new Uint8Array(f.size ?? 1);
      data.items.add(new File([bytes], f.name, { type: f.type }));
    }
    content.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, files);
}

/** Pastes the PNG and waits for its link. */
async function pastePng(page: Page): Promise<string> {
  await pasteFiles(page, [{ name: 'image.png', type: 'image/png', base64: PNG }]);
  await expect.poll(() => editorText(page)).toMatch(/!\[\]\(pasted-\d{8}-\d{6}\.png\)/);
  return /pasted-\d{8}-\d{6}\.png/.exec(await editorText(page))?.[0] ?? '';
}

test('a pasted image is stored beside the note, linked, drawn, and Ctrl+Z removes the link @brave', async ({
  page,
}) => {
  await freshNote(page);
  await setText(page, 'Before\n\n\n\nAfter', 8);
  const name = await pastePng(page);
  expect(await editorText(page)).toBe(`Before\n\n![](${name})\n\nAfter`);
  // The cursor on another line: the image line is drawn as the image.
  await setCursor(page, 0);
  const img = page.locator('.cm-lp-image img');
  await expect(img).toBeVisible();
  expect(await img.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(16);
  // The file is in the note's folder (shown with "Show all files").
  await page.getByTestId('settings').click();
  await page
    .getByTestId('settings-dialog')
    .getByRole('button', { name: 'Files', exact: true })
    .click();
  await page.getByTestId('show-all-files').check();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
  // The tree shows a file's name without its extension, with the type beside it.
  await expect(treeRow(page, name.replace(/\.png$/, ''))).toBeVisible();
  // Undo takes the link out; the file stays, as in Obsidian.
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+z');
  await expect.poll(() => editorText(page)).toBe('Before\n\n\n\nAfter');
});

test('with "attachments" chosen, pasted images go to that subfolder, made when missing', async ({
  page,
}) => {
  await freshNote(page);
  await page.getByTestId('settings').click();
  await page
    .getByTestId('settings-dialog')
    .getByRole('button', { name: 'Files', exact: true })
    .click();
  await page.getByTestId('pasted-attachments').check();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
  await page.locator('.cm-content').click();
  await pasteFiles(page, [{ name: 'image.png', type: 'image/png', base64: PNG }]);
  await expect
    .poll(() => editorText(page))
    .toMatch(/^!\[\]\(attachments\/pasted-\d{8}-\d{6}\.png\)$/);
  await expect(treeRow(page, 'attachments')).toBeVisible();
  await setText(page, `${await editorText(page)}\n\nText`);
  await expect(page.locator('.cm-lp-image img')).toBeVisible();
});

test('an image over 7 MB and a file that is not an image are refused, and nothing changes', async ({
  page,
}) => {
  await freshNote(page);
  await setText(page, 'Text');
  await pasteFiles(page, [{ name: 'huge.png', type: 'image/png', size: 7_000_001 }]);
  await expect(page.getByTestId('snackbar')).toContainText(
    'huge.png is larger than 7 MB, the most an image can be.',
  );
  await pasteFiles(page, [{ name: 'doc.pdf', type: 'application/pdf', size: 10 }]);
  await expect(page.getByTestId('snackbar')).toContainText('Only PNG, JPEG, GIF, WebP and SVG');
  expect(await editorText(page)).toBe('Text');
});

/**
 * Drags files to a point and drops them there, as the browser does: `dragover` on the element
 * under the point, then `drop` only when the drag-over was accepted. Returns `allowed` when the
 * page accepted the drag and kept it from the document, `refused` when it reached the document,
 * whose guard sets the drop effect to `none` (the forbidden cursor, PLAN 5.10). Chrome ignores a
 * drop effect set on a DataTransfer made in script, so the test cannot read the effect itself.
 */
async function dragFilesTo(
  page: Page,
  point: { x: number; y: number },
  files: { name: string; type: string; base64?: string; size?: number }[],
): Promise<'allowed' | 'refused' | 'ignored'> {
  return page.evaluate(
    ({ x, y, list }) => {
      const target = document.elementFromPoint(x, y);
      if (target === null) throw new Error('nothing at the point');
      const data = new DataTransfer();
      for (const f of list) {
        const bytes =
          f.base64 !== undefined
            ? Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0))
            : new Uint8Array(f.size ?? 1);
        data.items.add(new File([bytes], f.name, { type: f.type }));
      }
      const init = { dataTransfer: data, clientX: x, clientY: y, bubbles: true, cancelable: true };
      let reached = false;
      const seen = (): void => {
        reached = true;
      };
      document.addEventListener('dragover', seen);
      const over = new DragEvent('dragover', init);
      target.dispatchEvent(over);
      document.removeEventListener('dragover', seen);
      if (reached) return 'refused';
      if (!over.defaultPrevented) return 'ignored';
      target.dispatchEvent(new DragEvent('drop', init));
      return 'allowed';
    },
    { ...point, list: files },
  );
}

test('a dropped image is linked where it was dropped @brave', async ({ page }) => {
  await freshNote(page);
  await setText(page, 'First line\n\nSecond line', 0);
  const box = await page.locator('.cm-line', { hasText: 'Second line' }).boundingBox();
  if (box === null) throw new Error('no line');
  const png = [{ name: 'photo.png', type: 'image/png', base64: PNG }];
  // F-M5-4: the drag over the text is accepted, not refused with the forbidden cursor.
  expect(
    await dragFilesTo(page, { x: box.x + box.width - 1, y: box.y + box.height / 2 }, png),
  ).toBe('allowed');
  await expect
    .poll(() => editorText(page))
    .toMatch(/^First line\n\nSecond line!\[\]\(pasted-\d{8}-\d{6}\.png\)$/);
  // Below the last line, in the empty part of the editor: linked at the end.
  const editor = await page.getByTestId('editor').boundingBox();
  if (editor === null) throw new Error('no editor');
  const below = { x: editor.x + 40, y: editor.y + editor.height - 20 };
  expect(await dragFilesTo(page, below, png)).toBe('allowed');
  await expect.poll(async () => (await editorText(page)).match(/pasted-/g)?.length ?? 0).toBe(2);
  // Linked at the end, under a name of its own: "-2" when both drops fell in the same second,
  // otherwise the later second's name.
  const names = (await editorText(page)).match(/pasted-\d{8}-\d{6}(?:-2)?\.png/g) ?? [];
  expect(await editorText(page)).toMatch(/\)!\[\]\(pasted-\d{8}-\d{6}(?:-2)?\.png\)$/);
  expect(new Set(names).size).toBe(2);
  // A file that is not an image is refused with the message, and the note is unchanged.
  const before = await editorText(page);
  expect(
    await dragFilesTo(page, below, [{ name: 'doc.pdf', type: 'application/pdf', size: 10 }]),
  ).toBe('allowed');
  await expect(page.getByTestId('snackbar')).toContainText('Only PNG, JPEG, GIF, WebP and SVG');
  expect(await editorText(page)).toBe(before);
  // Outside the editor a file is still refused (PLAN 5.10), so it never opens in the page.
  const tree = await page.getByTestId('sidebar').boundingBox();
  if (tree === null) throw new Error('no sidebar');
  expect(await dragFilesTo(page, { x: tree.x + 20, y: tree.y + tree.height - 20 }, png)).toBe(
    'refused',
  );
});

test('touching an image shows its source above it; typing elsewhere never redraws it', async ({
  page,
}) => {
  await freshNote(page);
  await setText(page, 'Intro\n\n\n\nEnd', 7);
  const name = await pastePng(page);
  await setCursor(page, 0);
  const img = page.locator('.cm-lp-image img');
  await expect(img).toBeVisible();
  await expect(page.locator('.cm-line', { hasText: name })).toHaveCount(0);
  // Mark the drawn element, type on another line, and check it is the same element.
  await img.evaluate((el) => el.setAttribute('data-probe', '1'));
  await page.keyboard.type('More ');
  await nextFrames(page);
  await expect(page.locator('.cm-lp-image img[data-probe="1"]')).toHaveCount(1);
  // A click on the image puts the cursor on its line: the source shows, the image stays below.
  await img.click();
  await expect(page.locator('.cm-line', { hasText: `![](${name})` })).toBeVisible();
  await expect(img).toBeVisible();
  const source = await page.locator('.cm-line', { hasText: name }).boundingBox();
  const picture = await img.boundingBox();
  expect((picture?.y ?? 0) > (source?.y ?? 0)).toBe(true);
});

test('a link to nothing shows a box that names the path; a web image is not loaded', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await freshNote(page);
  await setText(page, '![gone](pictures/missing.png)\n\n![web](https://example.org/a.png)\n\nEnd');
  await expect(page.locator('.cm-lp-image-missing').first()).toHaveText(
    'Missing image: pictures/missing.png',
  );
  await expect(page.locator('.cm-lp-image-missing').nth(1)).toHaveText(
    'Images from the internet are not shown: https://example.org/a.png',
  );
  expect(requests.some((u) => u.startsWith('https://example.org'))).toBe(false);
});

const TABLE = [
  'Above',
  '',
  '| Name | Count |',
  '| :--- | ----: |',
  '| **apples** | 3 |',
  '| pears | 12 |',
  '',
  'Below',
].join('\n');

test('a table renders with its header and alignment; a click on a cell edits it there', async ({
  page,
}) => {
  await freshNote(page);
  await setText(page, TABLE, 0);
  const table = page.locator('.cm-lp-table');
  await expect(table.locator('th')).toHaveText(['Name', 'Count']);
  await expect(table.locator('td').first()).toHaveText('apples');
  await expect(table.locator('td .cm-lp-strong')).toHaveText('apples');
  await expect(table.locator('td').nth(1)).toHaveCSS('text-align', 'right');
  // M10e gate: the table stays drawn; the cell is edited in place.
  await table.locator('td', { hasText: '12' }).click();
  await expect(table).toBeVisible();
  await expect(table.locator('.cm-lp-cell-editing')).toHaveText('12');
  const head = (await selection(page)).head;
  expect(head).toBeGreaterThanOrEqual(TABLE.indexOf('12'));
  expect(head).toBeLessThanOrEqual(TABLE.indexOf('12') + 2);
  // Leaving the table ends the editing; the table is still drawn.
  await setCursor(page, TABLE.length);
  await expect(table.locator('.cm-lp-cell-editing')).toHaveCount(0);
  await expect(page.locator('.cm-lp-table')).toBeVisible();
});

test('a code block is highlighted in its language and labelled', async ({ page }) => {
  await freshNote(page);
  await setText(page, '```python\ndef greet():\n    return "hi"\n```\n\nEnd');
  await expect(page.locator('.cm-lp-code-label')).toHaveText('python');
  await expect(page.locator('.cm-lp-codeblock span', { hasText: /^def$/ })).toHaveCSS(
    'font-weight',
    '700',
  );
  // Touching the block shows its fences and hides the label.
  await setCursor(page, 12);
  await expect(page.locator('.cm-line', { hasText: '```python' })).toBeVisible();
  await expect(page.locator('.cm-lp-code-label')).toHaveCount(0);
});

test('HTML and Markdown code blocks load their languages on demand', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await freshNote(page);
  await setText(page, 'Top\n\n```html\n<p>hi</p>\n```\n\n```md\n# Inside\n```\n\nEnd', 0);
  await expect(page.locator('.cm-lp-code-label')).toHaveText(['html', 'md']);
  // The tag name is a keyword: bold in Tamanduá Light.
  await expect(page.locator('.cm-lp-codeblock span', { hasText: /^p$/ }).first()).toHaveCSS(
    'font-weight',
    '700',
  );
  expect(errors).toEqual([]);
});

test('a note over the large-note threshold opens as plain text, with a notice', async ({
  page,
}) => {
  await freshNote(page, 'Big');
  // About 585,000 characters, over LARGE_NOTE_CHARS (500,000).
  await setText(page, largeNote(25_000), 0);
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
  // Open another note, then the long one again: the threshold applies when a note opens.
  await newNote(page, 'Other');
  await treeRow(page, 'Big').click();
  await expect(page.getByTestId('large-note')).toBeVisible();
  await expect(page.getByTestId('editor')).toHaveAttribute('data-mode', 'plain');
  await expect(page.locator('.cm-lp-table, .cm-lp-h2, .cm-lp-code-label')).toHaveCount(0);
  // Plain text: Enter at the end of a list item does not continue the list.
  const item = '- First item of the list';
  const text = await editorText(page);
  await setCursor(page, text.indexOf(item) + item.length);
  await page.keyboard.press('Enter');
  expect((await editorText(page)).slice(0, 400)).toContain(`${item}\n\n- Second item`);
  // Ctrl+E says why the mode does not change.
  await page.keyboard.press('Control+e');
  await expect(page.getByTestId('snackbar')).toContainText('This note is very long');
  await expect(page.getByTestId('editor')).toHaveAttribute('data-mode', 'plain');
  // An ordinary note is unaffected.
  await treeRow(page, 'Other').click();
  await expect(page.getByTestId('large-note')).toHaveCount(0);
  await expect(page.getByTestId('editor')).toHaveAttribute('data-mode', 'preview');
});
