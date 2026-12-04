/**
 * M10 UI tests for text colour (PLAN 4.14): the tab bar's button (disabled with nothing selected),
 * the palette with its eight colours, the custom field and "Remove colour", Alt+T, one undo step,
 * and the colour drawn in live preview with its tags hidden.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal } from '../support/app.ts';
import { editorText, setCursor, setText } from '../support/editor.ts';

const button = (page: Page) => page.getByTestId('text-color');
const palette = (page: Page) => page.getByTestId('color-palette');

test.beforeEach(async ({ page }) => {
  await startLocal(page);
  await newNote(page, 'Colours');
});

test('the button is disabled until text is selected', async ({ page }) => {
  await setText(page, 'A red word', 5);
  await expect(button(page)).toBeDisabled();
  await setCursor(page, 2, 5);
  await expect(button(page)).toBeEnabled();
  await setCursor(page, 3);
  await expect(button(page)).toBeDisabled();
});

test('a colour from the palette wraps the selection and draws it in that colour', async ({
  page,
}) => {
  await setText(page, 'A red word', 0);
  await setCursor(page, 2, 5);
  await button(page).click();
  await expect(palette(page)).toBeVisible();
  await expect(palette(page).locator('.swatch')).toHaveCount(8);
  await palette(page).locator('[data-color="red"]').click();
  await expect(palette(page)).toBeHidden();
  expect(await editorText(page)).toBe('A <span style="color:#dc322f">red</span> word');
  // Away from the span, the tags hide and the word shows in red.
  await setCursor(page, 0);
  const red = page.locator('.cm-content .cm-lp-color');
  await expect(red).toHaveText('red');
  await expect(red).toHaveCSS('color', 'rgb(220, 50, 47)');
  await expect(page.locator('.cm-content')).not.toContainText('<span');
});

test('Alt+T opens the palette from the keyboard; Escape closes it into the note', async ({
  page,
}) => {
  await setText(page, 'A red word', 0);
  await setCursor(page, 2, 5);
  await page.keyboard.press('Alt+T');
  await expect(palette(page)).toBeVisible();
  // The first swatch has the focus; the arrows move along the row.
  await expect(palette(page).locator('[data-color="yellow"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(palette(page).locator('[data-color="red"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(palette(page)).toBeHidden();
  await expect(page.locator('.cm-content')).toBeFocused();
  expect(await editorText(page)).toBe('A red word');
  await page.keyboard.press('Alt+T');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  expect(await editorText(page)).toBe('A <span style="color:#859900">red</span> word');
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('Alt+T with nothing selected opens nothing, and the browser keeps out', async ({ page }) => {
  await setText(page, 'A red word', 3);
  await page.evaluate(() => {
    window.addEventListener('keydown', (e) => {
      (window as unknown as { altT: boolean }).altT = e.defaultPrevented;
    });
  });
  await page.keyboard.press('Alt+T');
  await expect(palette(page)).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { altT: boolean }).altT)).toBe(true);
  expect(await editorText(page)).toBe('A red word');
});

test('the custom field takes six hex digits and previews them', async ({ page }) => {
  await setText(page, 'A blue word', 0);
  await setCursor(page, 2, 6);
  await button(page).click();
  const field = page.getByTestId('color-custom');
  await field.fill('#12');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(palette(page).getByRole('button', { name: 'Apply' })).toBeDisabled();
  await field.fill('268BD2');
  await expect(palette(page).locator('.preview')).toHaveCSS(
    'background-color',
    'rgb(38, 139, 210)',
  );
  await field.press('Enter');
  expect(await editorText(page)).toBe('A <span style="color:#268bd2">blue</span> word');
});

test('a new colour replaces the old one, and "Remove colour" unwraps it', async ({ page }) => {
  await setText(page, 'A <span style="color:#dc322f">red</span> word', 0);
  // The cursor inside the coloured word, selecting part of it.
  await setCursor(page, 30, 32);
  await button(page).click();
  await palette(page).locator('[data-color="violet"]').click();
  expect(await editorText(page)).toBe('A <span style="color:#6c71c4">red</span> word');
  await button(page).click();
  await page.getByTestId('color-remove').click();
  expect(await editorText(page)).toBe('A red word');
});

test('one Ctrl+Z undoes the colour', async ({ page }) => {
  await setText(page, 'A red word', 0);
  await setCursor(page, 2, 5);
  await button(page).click();
  await palette(page).locator('[data-color="red"]').click();
  await page.keyboard.press('Control+Z');
  expect(await editorText(page)).toBe('A red word');
});

test('a selection over several lines is coloured line by line', async ({ page }) => {
  await setText(page, '# Title\n\n- one\n- two', 0);
  await setCursor(page, 2, 20);
  await page.keyboard.press('Alt+T');
  await palette(page).locator('[data-color="blue"]').click();
  expect(await editorText(page)).toBe(
    [
      '# <span style="color:#268bd2">Title</span>',
      '',
      '- <span style="color:#268bd2">one</span>',
      '- <span style="color:#268bd2">two</span>',
    ].join('\n'),
  );
});
