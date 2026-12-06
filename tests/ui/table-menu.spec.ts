/**
 * M10e UI tests of the table items of the right-click menu (PLAN-ADDENDUM-1 9.2): every operation
 * from a rendered table (the cell under the pointer), from the cell being edited in place (M10e
 * gate) and from the table's source in source mode (the cell under the cursor); the items appear only in a table and are disabled where they do not apply; sorting
 * is one undo step with a History snapshot first.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { newNote, startLocal } from '../support/app.ts';
import { coordsAt, editorText, nextFrames, setCursor, setText } from '../support/editor.ts';
import { gateShot } from '../support/look.ts';

const TABLE = [
  '| Name | Qty |',
  '| --- | ---: |',
  '| pear | 10 |',
  '| Água | 2 |',
  '| fig | -1,5 |',
];
const NOTE = ['Fruit:', '', ...TABLE, '', 'After.'].join('\n');

/** The table's lines after an operation, as the whole note would read. */
const note = (...table: string[]): string => ['Fruit:', '', ...table, '', 'After.'].join('\n');

/** Each operation on the cell "Água" (row 2, column 0), by its menu path, and the result. */
const CASES: readonly { path: string[]; after: string }[] = [
  {
    path: ['Row', 'Add row before'],
    after: note(
      '| Name | Qty |',
      '| --- | ---: |',
      '| pear | 10 |',
      '|  |  |',
      '| Água | 2 |',
      '| fig | -1,5 |',
    ),
  },
  {
    path: ['Row', 'Add row after'],
    after: note(
      '| Name | Qty |',
      '| --- | ---: |',
      '| pear | 10 |',
      '| Água | 2 |',
      '|  |  |',
      '| fig | -1,5 |',
    ),
  },
  {
    path: ['Row', 'Move row up'],
    after: note(
      '| Name | Qty |',
      '| --- | ---: |',
      '| Água | 2 |',
      '| pear | 10 |',
      '| fig | -1,5 |',
    ),
  },
  {
    path: ['Row', 'Move row down'],
    after: note(
      '| Name | Qty |',
      '| --- | ---: |',
      '| pear | 10 |',
      '| fig | -1,5 |',
      '| Água | 2 |',
    ),
  },
  {
    path: ['Row', 'Duplicate row'],
    after: note(
      '| Name | Qty |',
      '| --- | ---: |',
      '| pear | 10 |',
      '| Água | 2 |',
      '| Água | 2 |',
      '| fig | -1,5 |',
    ),
  },
  {
    path: ['Row', 'Delete row'],
    after: note('| Name | Qty |', '| --- | ---: |', '| pear | 10 |', '| fig | -1,5 |'),
  },
  {
    path: ['Column', 'Add column before'],
    after: note(
      '|  | Name | Qty |',
      '| --- | --- | ---: |',
      '|  | pear | 10 |',
      '|  | Água | 2 |',
      '|  | fig | -1,5 |',
    ),
  },
  {
    path: ['Column', 'Add column after'],
    after: note(
      '| Name |  | Qty |',
      '| --- | --- | ---: |',
      '| pear |  | 10 |',
      '| Água |  | 2 |',
      '| fig |  | -1,5 |',
    ),
  },
  {
    path: ['Column', 'Move column right'],
    after: note(
      '| Qty | Name |',
      '| ---: | --- |',
      '| 10 | pear |',
      '| 2 | Água |',
      '| -1,5 | fig |',
    ),
  },
  {
    path: ['Column', 'Align left'],
    after: note(
      '| Name | Qty |',
      '| :--- | ---: |',
      '| pear | 10 |',
      '| Água | 2 |',
      '| fig | -1,5 |',
    ),
  },
  {
    path: ['Column', 'Align centre'],
    after: note(
      '| Name | Qty |',
      '| :---: | ---: |',
      '| pear | 10 |',
      '| Água | 2 |',
      '| fig | -1,5 |',
    ),
  },
  {
    path: ['Column', 'Align right'],
    after: note(
      '| Name | Qty |',
      '| ---: | ---: |',
      '| pear | 10 |',
      '| Água | 2 |',
      '| fig | -1,5 |',
    ),
  },
  {
    path: ['Column', 'Duplicate column'],
    after: note(
      '| Name | Name | Qty |',
      '| --- | --- | ---: |',
      '| pear | pear | 10 |',
      '| Água | Água | 2 |',
      '| fig | fig | -1,5 |',
    ),
  },
  {
    path: ['Column', 'Delete column'],
    after: note('| Qty |', '| ---: |', '| 10 |', '| 2 |', '| -1,5 |'),
  },
  {
    path: ['Sort by column (A to Z)'],
    after: note(
      '| Name | Qty |',
      '| --- | ---: |',
      '| Água | 2 |',
      '| fig | -1,5 |',
      '| pear | 10 |',
    ),
  },
  {
    path: ['Sort by column (Z to A)'],
    after: note(
      '| Name | Qty |',
      '| --- | ---: |',
      '| pear | 10 |',
      '| fig | -1,5 |',
      '| Água | 2 |',
    ),
  },
  { path: ['Delete table'], after: ['Fruit:', '', '', 'After.'].join('\n') },
];

/** An entry of an open menu or submenu, by its exact name. */
function item(page: Page, name: string): Locator {
  return page
    .getByRole('menuitem', { name, exact: true })
    .or(page.getByRole('menuitemradio', { name, exact: true }));
}

/** Opens the note with the table, drawn (the cursor on the first line). */
async function open(page: Page): Promise<void> {
  await startLocal(page);
  await newNote(page, 'Fruit');
  await page.locator('.cm-content').click();
  await setText(page, NOTE, 0);
  await expect(page.locator('.cm-lp-table')).toBeVisible();
}

/** Right-clicks the rendered cell "Água". */
async function onRendered(page: Page): Promise<void> {
  await setCursor(page, 0);
  await page.locator('.cm-lp-table td', { hasText: 'Água' }).click({ button: 'right' });
}

/** Puts the cursor in the cell "Água", which is then edited in place, and opens the menu there. */
async function onEditedCell(page: Page): Promise<void> {
  await setCursor(page, NOTE.indexOf('Água') + 1);
  await nextFrames(page);
  await expect(page.locator('.cm-lp-table .cm-lp-cell-editing')).toHaveCount(1);
  await page.keyboard.press('Shift+F10');
}

/** In source mode: puts the cursor in the source's cell "Água" and opens the menu there. */
async function onSource(page: Page): Promise<void> {
  await setCursor(page, NOTE.indexOf('Água') + 1);
  await nextFrames(page);
  await expect(page.locator('.cm-lp-table')).toHaveCount(0);
  await page.keyboard.press('Shift+F10');
}

for (const [where, openMenu, source] of [
  ['rendered table', onRendered, false],
  ['cell being edited (M10e gate)', onEditedCell, false],
  ['table source in source mode', onSource, true],
] as const) {
  test(`every table operation from the ${where} (9.2)`, async ({ page }) => {
    await open(page);
    if (source) await page.keyboard.press('Control+e');
    for (const { path, after } of CASES) {
      await setText(page, NOTE, 0);
      await nextFrames(page);
      await openMenu(page);
      for (const name of path) await item(page, name).click();
      await expect(page.getByTestId('context-menu')).toHaveCount(0);
      await expect.poll(() => editorText(page), { message: path.join(' › ') }).toBe(after);
    }
  });
}

test('the table items show only in a table, and are disabled where they do not apply', async ({
  page,
}) => {
  await open(page);
  // Outside the table: none.
  const box = await coordsAt(page, 2);
  await page.mouse.click((box?.left ?? 0) + 1, (box?.top ?? 0) + 4, { button: 'right' });
  await expect(item(page, 'Row')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // On the header: nothing above it, and it does not move, duplicate or go.
  await setCursor(page, 0);
  await page.locator('.cm-lp-table th', { hasText: 'Name' }).click({ button: 'right' });
  await gateShot(page, 'm10e-menu-table', 'shell');
  await item(page, 'Row').click();
  await gateShot(page, 'm10e-menu-table-row', 'shell');
  for (const name of [
    'Add row before',
    'Move row up',
    'Move row down',
    'Duplicate row',
    'Delete row',
  ]) {
    await expect(item(page, name)).toBeDisabled();
  }
  await expect(item(page, 'Add row after')).toBeEnabled();
  await item(page, 'Column').click();
  await gateShot(page, 'm10e-menu-table-column', 'shell');
  await expect(item(page, 'Move column left')).toBeDisabled();
  await expect(item(page, 'Move column right')).toBeEnabled();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // On the last row of the right-aligned column: its alignment is ticked; it does not move down.
  await page.locator('.cm-lp-table td', { hasText: '-1,5' }).click({ button: 'right' });
  await item(page, 'Row').click();
  await expect(item(page, 'Move row down')).toBeDisabled();
  await item(page, 'Column').click();
  await expect(item(page, 'Align right')).toHaveAttribute('aria-checked', 'true');
  await expect(item(page, 'Align left')).toHaveAttribute('aria-checked', 'false');
  await expect(item(page, 'Move column right')).toBeDisabled();
});

test('sorting is one undo step, with History first (section 3, 9.2)', async ({ page }) => {
  await open(page);
  await onRendered(page);
  await item(page, 'Sort by column (A to Z)').click();
  await expect.poll(() => editorText(page)).not.toBe(NOTE);
  await page.keyboard.press('Control+z');
  await expect.poll(() => editorText(page)).toBe(NOTE);
  // History holds the text from before the sort.
  await page.getByRole('tab').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'History' }).click();
  await expect(page.getByTestId('history')).toContainText('after editing');
});

test('a cell’s text stays as typed through a rewrite', async ({ page }) => {
  await open(page);
  const odd = ['| a | `x \\| y` |', '|:-|-|', '| **b** | <span style="color:#dc322f">c</span> |'];
  await setText(page, odd.join('\n'), 0);
  await setCursor(page, odd.join('\n').length - 3);
  await page.keyboard.press('Shift+F10');
  await item(page, 'Row').click();
  await item(page, 'Add row after').click();
  await expect
    .poll(() => editorText(page))
    .toBe(
      [
        '| a | `x \\| y` |',
        '| :--- | --- |',
        '| **b** | <span style="color:#dc322f">c</span> |',
        '|  |  |',
      ].join('\n'),
    );
});
