/**
 * M10e gate UI tests of editing a table where it is drawn (Felipe: tables "should always be
 * rendered, except when on Source code mode. Even if the user clicks on it."): a click on a cell
 * edits it in place with the table still drawn; typing (spaces between words, a pipe, accents) goes
 * into the note's source; Tab, Enter and the arrows move between cells and out of the table and
 * add rows past the end; Ctrl+Z undoes; Ctrl+B works in a cell; the strips along the edges add a
 * row and a column; empty rows are as tall as full ones; a table without a header draws none;
 * source mode shows the text.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { newNote, startLocal } from '../support/app.ts';
import { editorText, nextFrames, setCursor, setText } from '../support/editor.ts';
import { gateShot } from '../support/look.ts';

const TABLE = ['| Name | Qty |', '| --- | --- |', '| pear | 10 |', '| fig | 2 |'];
const NOTE = ['Fruit:', '', ...TABLE, '', 'After.'].join('\n');

/** The note with these table lines in place of the table. */
const note = (...table: string[]): string => ['Fruit:', '', ...table, '', 'After.'].join('\n');

/** A drawn cell by its text. */
function cell(page: Page, text: string): Locator {
  return page.locator('.cm-lp-table :is(th, td)', { hasText: new RegExp(`^${text}$`) });
}

/** The cell being edited. */
function editing(page: Page): Locator {
  return page.locator('.cm-lp-table .cm-lp-cell-editing');
}

/** Opens a note with the table, the cursor on the first line. */
async function open(page: Page, text = NOTE): Promise<void> {
  await startLocal(page);
  await newNote(page, 'Fruit');
  await page.locator('.cm-content').first().click();
  await setText(page, text, 0);
  await expect(page.locator('.cm-lp-table')).toBeVisible();
}

test('a click edits the cell in place; typing goes into the source', async ({ page }) => {
  await open(page);
  await cell(page, 'pear').click();
  await expect(editing(page)).toHaveCount(1);
  // The table stays drawn: no source line of it is shown.
  await expect(page.locator('.cm-lp-table')).toBeVisible();
  await expect(page.locator('.cm-line', { hasText: '| pear |' })).toHaveCount(0);
  await page.keyboard.press('End');
  await page.keyboard.type(' and apple');
  await expect
    .poll(() => editorText(page))
    .toBe(note('| Name | Qty |', '| --- | --- |', '| pear and apple | 10 |', '| fig | 2 |'));
  await gateShot(page, 'm10e-gate-table-editing', 'shell');
  // A pipe is escaped; accents typed as usual.
  await page.keyboard.type(' | maçã');
  await expect
    .poll(() => editorText(page))
    .toBe(
      note('| Name | Qty |', '| --- | --- |', '| pear and apple \\| maçã | 10 |', '| fig | 2 |'),
    );
  // Ctrl+Z undoes the typing, in the cell.
  await page.keyboard.press('Control+z');
  await expect.poll(() => editorText(page)).not.toContain('maçã');
  await expect(editing(page)).toHaveCount(1);
});

test('Tab, Shift+Tab and Enter move between cells; past the end they add a row', async ({
  page,
}) => {
  await open(page);
  await cell(page, '10').click();
  await page.keyboard.press('Tab');
  await page.keyboard.type('x');
  await expect.poll(() => editorText(page)).toContain('| figx | 2 |');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.type('y');
  await expect.poll(() => editorText(page)).toContain('| pear | 10y |');
  await page.keyboard.press('Enter');
  await page.keyboard.type('z');
  await expect.poll(() => editorText(page)).toContain('| figx | 2z |');
  // Enter in the last row: a new row, in the same column.
  await page.keyboard.press('Enter');
  await page.keyboard.type('new');
  await expect
    .poll(() => editorText(page))
    .toBe(note('| Name | Qty |', '| --- | --- |', '| pear | 10y |', '| figx | 2z |', '|  | new |'));
  // Tab in the last cell: another row, its first cell.
  await page.keyboard.press('Tab');
  await page.keyboard.type('more');
  await expect.poll(() => editorText(page)).toContain('|  | new |\n| more |  |');
});

test('the arrows leave the table at its edges; Escape leaves it below', async ({ page }) => {
  await open(page);
  await cell(page, 'Name').click();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  await expect(editing(page)).toHaveCount(0);
  await page.keyboard.type('!');
  await expect.poll(() => editorText(page)).toBe(NOTE.replace('Fruit:\n\n', 'Fruit:\n!\n'));
  await setText(page, NOTE, 0);
  await cell(page, 'fig').click();
  await page.keyboard.press('Escape');
  await expect(editing(page)).toHaveCount(0);
  await page.keyboard.type('#');
  await expect.poll(() => editorText(page)).toBe(NOTE.replace('\n\nAfter.', '\n#\nAfter.'));
  // Down from the line above enters the first cell; Left at a cell's start goes to the previous.
  await setText(page, NOTE, 0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(editing(page)).toHaveCount(1);
  await page.keyboard.type('A');
  await expect.poll(() => editorText(page)).toContain('| AName | Qty |');
});

test('a space between words stays; Ctrl+B makes the selection bold', async ({ page }) => {
  await open(page);
  await cell(page, 'fig').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' tree leaf');
  await expect.poll(() => editorText(page)).toContain('| fig tree leaf | 2 |');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Control+b');
  await expect.poll(() => editorText(page)).toContain('| fig tree **leaf** | 2 |');
});

test('the strips add a row below and a column to the right', async ({ page }) => {
  await open(page);
  const strip = (kind: string): Locator => page.locator(`.cm-lp-table-add-${kind}`);
  await expect(strip('row')).toHaveAttribute('title', 'Add row below');
  await expect(strip('column')).toHaveAttribute('title', 'Add column to the right');
  await strip('row').hover();
  await gateShot(page, 'm10e-gate-table-add-row', 'shell');
  await strip('row').click();
  await expect.poll(() => editorText(page)).toBe(note(...TABLE, '|  |  |'));
  await page.keyboard.type('kiwi');
  await expect.poll(() => editorText(page)).toBe(note(...TABLE, '| kiwi |  |'));
  await strip('column').click();
  await page.keyboard.type('Colour');
  await expect
    .poll(() => editorText(page))
    .toBe(
      note(
        '| Name | Qty | Colour |',
        '| --- | --- | --- |',
        '| pear | 10 |  |',
        '| fig | 2 |  |',
        '| kiwi |  |  |',
      ),
    );
});

test('an empty row is as tall as one with text', async ({ page }) => {
  await open(page, note(...TABLE, '|  |  |'));
  const heights = await page
    .locator('.cm-lp-table tbody tr')
    .evaluateAll((rows) => rows.map((r) => r.getBoundingClientRect().height));
  expect(heights).toHaveLength(3);
  expect(Math.abs((heights[2] ?? 0) - (heights[0] ?? 0))).toBeLessThan(1);
});

test('a table without a header draws none; the menu takes the header away and back', async ({
  page,
}) => {
  await open(page);
  await cell(page, 'pear').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Remove header', exact: true }).click();
  await expect
    .poll(() => editorText(page))
    .toBe(note('|  |  |', '| --- | --- |', '| Name | Qty |', '| pear | 10 |', '| fig | 2 |'));
  await expect(page.locator('.cm-lp-table thead')).toHaveCount(0);
  await expect(page.locator('.cm-lp-table tbody tr')).toHaveCount(3);
  await gateShot(page, 'm10e-gate-table-headerless', 'shell');
  await cell(page, 'Name').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Use first row as header', exact: true }).click();
  await expect.poll(() => editorText(page)).toBe(NOTE);
  await expect(page.locator('.cm-lp-table thead')).toHaveCount(1);
});

test('source mode shows the table as text; back in live preview it is drawn', async ({ page }) => {
  await open(page);
  await cell(page, 'pear').click();
  await page.keyboard.press('Control+e');
  await expect(page.locator('.cm-lp-table')).toHaveCount(0);
  await expect(page.locator('.cm-line', { hasText: '| pear | 10 |' })).toHaveCount(1);
  await expect(page.locator('.cm-content').first()).toBeFocused();
  await page.keyboard.press('Control+e');
  await expect(page.locator('.cm-lp-table')).toBeVisible();
  await setCursor(page, 0);
  await nextFrames(page);
  await expect(page.locator('.cm-lp-table')).toBeVisible();
});
