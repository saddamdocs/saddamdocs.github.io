/**
 * M10d UI tests of "Delete checked items" (PLAN 4.18, 4.20): the button sits left of Text
 * colour and Split, counts the checked tasks in its tooltip, is disabled when there are none or
 * the tab is not a note; deleting is one edit (Ctrl+Z restores everything, and only that),
 * History has the text from before, and the snackbar says what went and what was kept, with Undo.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal } from '../support/app.ts';
import { editorText, setText } from '../support/editor.ts';

const NOTE = [
  '# Shopping',
  '',
  '- [ ] bread',
  '- [x] milk',
  '- [x] eggs',
  '- [x] fruit',
  '  - [ ] apples',
  '',
  '```',
  '- [x] in code',
  '```',
].join('\n');

const AFTER = [
  '# Shopping',
  '',
  '- [ ] bread',
  '- [x] fruit',
  '  - [ ] apples',
  '',
  '```',
  '- [x] in code',
  '```',
].join('\n');

/** The tab bar's button. */
function button(page: Page): ReturnType<Page['getByTestId']> {
  return page.getByTestId('delete-checked');
}

/** Opens a note with the tasks above. */
async function taskNote(page: Page): Promise<void> {
  await startLocal(page);
  await newNote(page, 'Shopping');
  await page.locator('.cm-content').click();
  await setText(page, NOTE, NOTE.length);
}

test('the buttons at the right end: Delete checked items, Text colour, Split (PLAN 4.20)', async ({
  page,
}) => {
  await taskNote(page);
  const order = await page
    .getByTestId('tabbar')
    .locator('.actions button')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(order).toEqual(['delete-checked', 'text-color', 'split-button']);
  await expect(button(page)).toHaveAttribute('title', 'Delete checked items (3)');
  await expect(button(page)).toBeEnabled();
});

test('deleting is one edit, with History first and an Undo (PLAN 4.20)', async ({ page }) => {
  await taskNote(page);
  await expect(button(page)).toBeEnabled();
  await button(page).click();
  await expect.poll(() => editorText(page)).toBe(AFTER);
  await expect(page.getByTestId('snackbar')).toContainText(
    'Deleted 2 checked items. 1 kept because it has unchecked items under it',
  );
  // The parent with an unchecked task under it is the one left: the count follows.
  await expect(button(page)).toHaveAttribute('title', 'Delete checked items (1)');
  // Undo in the snackbar brings everything back at once.
  await page.getByTestId('snackbar').getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => editorText(page)).toBe(NOTE);
  // Again, and Ctrl+Z in the note: one step restores it all.
  await button(page).click();
  await expect.poll(() => editorText(page)).toBe(AFTER);
  await page.locator('.cm-content').press('Control+z');
  await expect.poll(() => editorText(page)).toBe(NOTE);
  // History holds the text from before the deletion.
  await page.getByRole('tab').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'History' }).click();
  await expect(page.getByTestId('history')).toContainText('after editing');
});

test('typing just before deleting stays when the deletion is undone (PLAN 4.20)', async ({
  page,
}) => {
  await taskNote(page);
  await expect(button(page)).toBeEnabled();
  // A key typed in a line that goes, then the button at once: inside the history's 500 ms
  // window, where CodeMirror joins a "delete" event to the edit it touches.
  const milk = NOTE.indexOf('milk') + 'milk'.length;
  await setText(page, NOTE, milk);
  await page.waitForTimeout(600);
  await page.keyboard.type('!');
  await button(page).click();
  await expect.poll(() => editorText(page)).toBe(AFTER);
  await page.locator('.cm-content').press('Control+z');
  await expect.poll(() => editorText(page)).toBe(NOTE.replace('milk', 'milk!'));
});

test('disabled with no checked tasks, and on the Calendar (PLAN 4.20)', async ({ page }) => {
  await startLocal(page);
  await newNote(page, 'Nothing done');
  await page.locator('.cm-content').click();
  await setText(page, '- [ ] one\n- [ ] two');
  await expect(button(page)).toBeDisabled();
  await expect(button(page)).toHaveAttribute('title', 'Delete checked items: this note has none');
  // Ticking one enables it, once typing pauses.
  await setText(page, '- [x] one\n- [ ] two');
  await expect(button(page)).toBeEnabled();
  await page.keyboard.press('Alt+C');
  await expect(page.getByTestId('calendar-view')).toBeVisible();
  await expect(button(page)).toBeDisabled();
});
