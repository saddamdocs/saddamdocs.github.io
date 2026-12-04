/**
 * M7 UI tests for find and replace in the note (PLAN 4.7, 4.12): Ctrl+F and Ctrl+H, the match
 * count, Enter and Shift+Enter, the three options, replace and replace all, Escape, and the same
 * keys from outside the editor, where they open the bar of the focused pane's note.
 */

import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal, treeRow } from '../support/app.ts';
import { editorText, selection, setCursor, setText } from '../support/editor.ts';

/** The text of the note most tests search. */
const TEXT = [
  'Plano de ação',
  'A ação começa. Outra Ação, e AÇÃO no fim.',
  'Dedo, de, pede: de.',
].join('\n');

/** The offset of the n-th occurrence (from 0) of a string in the text. */
function nth(text: string, needle: string, n: number): number {
  let at = -1;
  for (let i = 0; i <= n; i += 1) at = text.indexOf(needle, at + 1);
  return at;
}

/** The selected text in the editor. */
async function selected(page: Page): Promise<string> {
  const { anchor, head } = await selection(page);
  return (await editorText(page)).slice(Math.min(anchor, head), Math.max(anchor, head));
}

test.beforeEach(async ({ page }) => {
  await startLocal(page);
  await newNote(page, 'Note');
  await setText(page, TEXT, 0);
  await page.locator('.cm-content').focus();
});

test('Ctrl+F finds, counts, and steps with Enter and Shift+Enter; Escape closes', async ({
  page,
}) => {
  const input = page.getByTestId('find-input');
  const count = page.getByTestId('find-count');
  await page.keyboard.press('Control+f');
  await expect(input).toBeFocused();
  await input.fill('ação');
  await expect(count).toHaveText('4 matches');
  await expect(page.locator('.cm-searchMatch')).toHaveCount(4);

  await input.press('Enter');
  await expect(count).toHaveText('1 of 4');
  expect((await selection(page)).anchor).toBe(nth(TEXT, 'ação', 0));
  await input.press('Enter');
  await expect(count).toHaveText('2 of 4');
  await input.press('Shift+Enter');
  await input.press('Shift+Enter');
  // From the first match back to the last: the search wraps.
  await expect(count).toHaveText('4 of 4');
  expect(await selected(page)).toBe('AÇÃO');
  // The focus stays in the field while stepping.
  await expect(input).toBeFocused();

  await input.press('Escape');
  await expect(page.getByTestId('find-bar')).toHaveCount(0);
  await expect(page.locator('.cm-content')).toBeFocused();
  expect(await selected(page)).toBe('AÇÃO');
  await expect(page.locator('.cm-searchMatch')).toHaveCount(0);
});

test('the options: match case, whole word, regular expression', async ({ page }) => {
  const input = page.getByTestId('find-input');
  const count = page.getByTestId('find-count');
  await page.keyboard.press('Control+f');
  await input.fill('ação');
  await expect(count).toHaveText('4 matches');
  await page.getByTestId('find-case').click();
  await expect(page.getByTestId('find-case')).toHaveAttribute('aria-pressed', 'true');
  await expect(count).toHaveText('2 matches');
  await page.getByTestId('find-case').click();

  await input.fill('de');
  await expect(count).toHaveText('5 matches');
  await page.getByTestId('find-word').click();
  await expect(count).toHaveText('3 matches');
  await page.getByTestId('find-word').click();

  await page.getByTestId('find-regexp').click();
  await input.fill('^\\w+');
  await expect(count).toHaveText('3 matches');
  await input.fill('a(b');
  await expect(count).toHaveText('Not a valid regular expression');
  await input.fill('nothing here');
  await expect(count).toHaveText('No results');
});

test('Ctrl+H replaces one match, then all; each is one undo step', async ({ page }) => {
  await page.keyboard.press('Control+h');
  const replace = page.getByTestId('replace-input');
  await expect(replace).toBeVisible();
  await expect(page.getByTestId('find-input')).toBeFocused();
  await page.getByTestId('find-input').fill('de');
  // Tab goes from the find field straight to the replace field, and Shift+Tab back.
  await page.keyboard.press('Tab');
  await expect(replace).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('find-input')).toBeFocused();
  await page.getByTestId('find-word').click();
  await replace.fill('do');

  // The first Enter selects the first match; the second replaces it and selects the next.
  await replace.press('Enter');
  await replace.press('Enter');
  await expect.poll(() => editorText(page)).toBe(TEXT.replace('Plano de', 'Plano do'));
  await expect(page.getByTestId('find-count')).toHaveText('1 of 2');

  await page.getByTestId('replace-all').click();
  await expect
    .poll(() => editorText(page))
    .toBe(
      TEXT.replace('Plano de', 'Plano do').replace('Dedo, de, pede: de.', 'Dedo, do, pede: do.'),
    );
  await expect(page.getByTestId('find-count')).toHaveText('No results');

  await page.locator('.cm-content').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(() => editorText(page)).toBe(TEXT.replace('Plano de', 'Plano do'));
  await page.keyboard.press('Control+z');
  await expect.poll(() => editorText(page)).toBe(TEXT);
});

test('Ctrl+F takes the selected words as its query, and hides the replace row', async ({
  page,
}) => {
  await page.keyboard.press('Control+h');
  await expect(page.getByTestId('replace-input')).toBeVisible();
  await page.keyboard.press('Escape');
  const start = nth(TEXT, 'Outra', 0);
  await setCursor(page, start, start + 'Outra Ação'.length);
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Control+f');
  await expect(page.getByTestId('find-input')).toHaveValue('Outra Ação');
  await expect(page.getByTestId('find-count')).toHaveText('1 of 1');
  await expect(page.getByTestId('replace-input')).toHaveCount(0);
});

test('a regular expression replacement can use the groups it matched', async ({ page }) => {
  await page.keyboard.press('Control+h');
  await page.getByTestId('find-regexp').click();
  await page.getByTestId('find-input').fill('(\\w+), (\\w+),');
  await page.getByTestId('replace-input').fill('$2 $1');
  await page.getByTestId('replace-all').click();
  await expect.poll(() => editorText(page)).toContain('de Dedo pede: de.');
});

test('Ctrl+F and Ctrl+H from outside the editor open the bar of the note shown', async ({
  page,
}) => {
  await treeRow(page, 'Note').focus();
  await page.keyboard.press('Control+f');
  await expect(page.getByTestId('find-input')).toBeFocused();
  await page.keyboard.press('Escape');
  await treeRow(page, 'Note').focus();
  await page.keyboard.press('Control+h');
  await expect(page.getByTestId('replace-input')).toBeVisible();
  await expect(page.getByTestId('find-input')).toBeFocused();
});
