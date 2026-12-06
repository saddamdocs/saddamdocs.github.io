/**
 * M8 UI tests for appearance and settings (PLAN 4.9, 4.13; PLAN 7, M8 acceptance): the theme, the
 * font for notes, the size, the line height and the line width apply at once and survive a
 * reload; the font-size shortcuts step, clamp and reset, from the editor, the tree and the open
 * Settings dialog, and cancel the browser's own action; no dark styling appears when the system is
 * in dark mode; a font id from a newer version draws as the default without being overwritten;
 * and the Editor, Files and Data settings act. That settings reach another device is tested in
 * `sync.spec.ts`.
 */

import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal, treeRow } from '../support/app.ts';

/** A CSS variable on the document root. */
async function rootVar(page: Page, name: string): Promise<string> {
  return page.evaluate(
    (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(),
    name,
  );
}

/** A computed style of the first element matching a selector. */
async function styleOf(page: Page, selector: string, property: string): Promise<string> {
  return page
    .locator(selector)
    .first()
    .evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);
}

/** Opens Settings on a section with Ctrl+,. */
async function openSettings(page: Page, section = 'appearance'): Promise<void> {
  await page.keyboard.press('Control+Comma');
  await expect(page.getByTestId('settings-dialog')).toBeVisible();
  await page.getByTestId(`settings-section-${section}`).click();
}

/**
 * The settings as saved on this device. A change applies at once and is saved just after it
 * (PLAN 4.13), so a test waits for the save before it reloads.
 */
async function savedSettings(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(async () => {
    const open = indexedDB.open('tamandua-next');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(new Error('open failed'));
    });
    const get = db.transaction('texts').objectStore('texts').get('settings000000000000');
    const record = await new Promise<{ text: string } | undefined>((resolve, reject) => {
      get.onsuccess = () => resolve(get.result as { text: string } | undefined);
      get.onerror = () => reject(new Error('read failed'));
    });
    db.close();
    return record === undefined ? {} : (JSON.parse(record.text) as Record<string, unknown>);
  });
}

/** Waits until a setting is saved with a value. */
async function waitForSaved(page: Page, key: string, value: unknown): Promise<void> {
  await expect.poll(async () => (await savedSettings(page))[key]).toEqual(value);
}

/** Closes the Settings dialog. */
async function closeSettings(page: Page): Promise<void> {
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByTestId('settings-dialog')).not.toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await startLocal(page);
});

test('theme, font, size, line height and width apply at once and survive a reload', async ({
  page,
}) => {
  await newNote(page, 'Look');
  await page.locator('.cm-content').click();
  await page.keyboard.type('Ação e coração');

  // Ctrl+, opens Settings on Appearance, with the defaults chosen.
  await page.keyboard.press('Control+Comma');
  const dialog = page.getByTestId('settings-dialog');
  await expect(dialog.getByTestId('settings-section-appearance')).toHaveClass(/active/);
  await expect(dialog.getByTestId('theme-solarized').locator('input')).toBeChecked();
  await expect(dialog.getByTestId('font-inter')).toBeChecked();
  await expect(dialog.getByTestId('font-size-value')).toHaveText('16 px');

  // The bright theme, named Tamanduá Light since the M10f gate.
  await dialog.getByTestId('theme-tamandua').click();
  expect(await rootVar(page, '--paper')).toBe('#FCFCFD');
  expect(await styleOf(page, '.cm-editor', 'background-color')).toBe('rgb(252, 252, 253)');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#E9EBEE');

  await dialog.getByTestId('font-literata').check();
  expect(await styleOf(page, '.cm-scroller', 'font-family')).toContain('Literata Variable');
  // The interface keeps its own font.
  expect(await styleOf(page, '[data-testid="sidebar"]', 'font-family')).toContain('Inter');

  await dialog.getByTestId('font-size').fill('20');
  await expect(dialog.getByTestId('font-size-value')).toHaveText('20 px');
  expect(await styleOf(page, '.cm-editor', 'font-size')).toBe('20px');

  await dialog.getByTestId('line-height').fill('2');
  await expect(dialog.getByTestId('line-height-value')).toHaveText('2.0');
  expect(await styleOf(page, '.cm-scroller', 'line-height')).toBe('40px');

  await dialog.getByTestId('readable-width').uncheck();
  expect(await styleOf(page, '.cm-content', 'max-width')).toBe('none');
  await closeSettings(page);
  await waitForSaved(page, 'readableLineWidth', false);

  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('Ação e coração');
  expect(await rootVar(page, '--paper')).toBe('#FCFCFD');
  expect(await styleOf(page, '.cm-scroller', 'font-family')).toContain('Literata Variable');
  expect(await styleOf(page, '.cm-editor', 'font-size')).toBe('20px');
  expect(await styleOf(page, '.cm-scroller', 'line-height')).toBe('40px');
  expect(await styleOf(page, '.cm-content', 'max-width')).toBe('none');

  // And back: Solarized Light (the cream theme, the default), readable width.
  await openSettings(page);
  await dialog.getByTestId('theme-solarized').click();
  await dialog.getByTestId('readable-width').check();
  expect(await rootVar(page, '--paper')).toBe('#FCF9F3');
  expect(await styleOf(page, '.cm-content', 'max-width')).toBe('750px');
});

test('Alt+=, Alt+- and Alt+0 step and reset the font size, within 10 to 32 px', async ({
  page,
}) => {
  await newNote(page, 'Sizes');
  const editor = page.locator('.cm-editor');
  await page.locator('.cm-content').click();
  await page.evaluate(() => {
    const seen: Record<string, boolean> = {};
    (window as unknown as { cancelled: Record<string, boolean> }).cancelled = seen;
    window.addEventListener('keydown', (e) => (seen[e.code] = e.defaultPrevented));
  });
  const cancelled = (code: string) =>
    page.evaluate(
      (c) => (window as unknown as { cancelled: Record<string, boolean> }).cancelled[c],
      code,
    );

  // From the editor: no character is typed, and the browser does nothing of its own.
  await page.keyboard.press('Alt+Equal');
  await page.keyboard.press('Alt+Equal');
  await expect.poll(() => styleOf(page, '.cm-editor', 'font-size')).toBe('18px');
  expect(await cancelled('Equal')).toBe(true);
  await page.keyboard.press('Alt+Minus');
  await expect.poll(() => styleOf(page, '.cm-editor', 'font-size')).toBe('17px');
  expect(await cancelled('Minus')).toBe(true);
  await expect(page.locator('.cm-content')).toHaveText('');

  // From the tree.
  await treeRow(page, 'Sizes').focus();
  await page.keyboard.press('Alt+Digit0');
  await expect.poll(() => styleOf(page, '.cm-editor', 'font-size')).toBe('16px');
  expect(await cancelled('Digit0')).toBe(true);

  // With Settings open, which shows the new size; the sizes stop at the ends of the range.
  await openSettings(page);
  const value = page.getByTestId('font-size-value');
  await page.getByTestId('font-size').fill('31');
  await page.keyboard.press('Alt+Equal');
  await page.keyboard.press('Alt+Equal');
  await expect(value).toHaveText('32 px');
  await page.getByTestId('font-size').fill('11');
  await page.keyboard.press('Alt+Minus');
  await page.keyboard.press('Alt+Minus');
  await expect(value).toHaveText('10 px');
  await page.keyboard.press('Alt+Digit0');
  await expect(value).toHaveText('16 px');
  await closeSettings(page);
  await expect(editor).toHaveCSS('font-size', '16px');
});

test.describe('in dark mode', () => {
  test.use({ colorScheme: 'dark' });

  test('the system dark mode changes nothing (PLAN 4.9)', async ({ page }) => {
    await newNote(page, 'Dark mode');
    expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(
      true,
    );
    expect(await styleOf(page, ':root', 'color-scheme')).toBe('light');
    expect(await styleOf(page, '.cm-editor', 'background-color')).toBe('rgb(252, 249, 243)');
    expect(await styleOf(page, '[data-testid="sidebar"]', 'background-color')).toBe(
      'rgb(248, 241, 229)',
    );
    await openSettings(page, 'data');
    const dialog = page.getByTestId('settings-dialog');
    expect(await styleOf(page, '[data-testid="settings-dialog"]', 'background-color')).toBe(
      'rgb(252, 249, 243)',
    );
    // Form controls draw in their light form: a field's text is dark, not the dark scheme's white.
    expect(await styleOf(page, '[data-testid="reminder-days"]', 'color')).toBe('rgb(31, 58, 52)');
    expect(
      await dialog
        .locator('select')
        .evaluate((el) => getComputedStyle(el).getPropertyValue('color-scheme')),
    ).toBe('light');
  });
});

test('a font from a newer version draws as the default and is kept (PLAN 4.9)', async ({
  page,
}) => {
  await newNote(page, 'Font');
  // A newer version saved a font this version does not know.
  await page.evaluate(async () => {
    const open = indexedDB.open('tamandua-next');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(new Error('open failed'));
    });
    const tx = db.transaction('texts', 'readwrite');
    const store = tx.objectStore('texts');
    const id = 'settings000000000000';
    const record = await new Promise<{ text: string }>((resolve, reject) => {
      const get = store.get(id);
      get.onsuccess = () => resolve(get.result as { text: string });
      get.onerror = () => reject(new Error('read failed'));
    });
    store.put({
      ...record,
      text: JSON.stringify({ ...JSON.parse(record.text), noteFont: 'future-font' }),
    });
    await new Promise<void>((resolve) => (tx.oncomplete = () => resolve()));
    db.close();
  });
  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  expect(await styleOf(page, '.cm-scroller', 'font-family')).toContain('Inter');

  await openSettings(page);
  await expect(page.getByTestId('unknown-font')).toBeVisible();
  for (const id of ['inter', 'atkinson-hyperlegible-next', 'literata', 'merriweather', 'system'])
    await expect(page.getByTestId(`font-${id}`)).not.toBeChecked();
  // Changing another setting keeps the saved font.
  await page.getByTestId('font-size').fill('18');
  await closeSettings(page);
  await waitForSaved(page, 'fontSize', 18);
  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  expect(await styleOf(page, '.cm-editor', 'font-size')).toBe('18px');
  await openSettings(page);
  await expect(page.getByTestId('unknown-font')).toBeVisible();
});

test('the Editor, Files and Data settings act (PLAN 4.13)', async ({ page }) => {
  await newNote(page, 'One');
  await newNote(page, 'Two');

  // New tabs start in source mode; every click opens a new tab.
  await openSettings(page, 'editor');
  await page.getByTestId('new-tab-source').check();
  await page.getByTestId('always-new-tab').check();
  await closeSettings(page);
  await treeRow(page, 'One').click();
  await expect(page.getByRole('tab')).toHaveCount(2);
  await expect(page.getByTestId('editor')).toHaveAttribute('data-mode', 'source');

  // Delete forever without the question.
  await openSettings(page, 'files');
  await page.getByTestId('confirm-delete').uncheck();
  // A number out of range is put back; one within is kept.
  const days = page.getByTestId('trash-days');
  await days.fill('3');
  await days.press('Enter');
  await days.blur();
  await expect(days).toHaveValue('30');
  await days.fill('60');
  await days.blur();
  await expect(days).toHaveValue('60');
  await closeSettings(page);
  await treeRow(page, 'Two').focus();
  await treeRow(page, 'Two').press('Delete');
  await page.getByTestId('trash-button').click();
  await expect(page.getByText('Items are deleted forever after 60 days.')).toBeVisible();
  await page.getByRole('button', { name: 'Delete forever Two' }).click();
  await expect(page.getByTestId('confirm')).not.toBeVisible();
  await expect(page.getByTestId('trash-entry')).toHaveCount(0);

  // The export reminder can be turned off, and on again at 7 days.
  await openSettings(page, 'data');
  await page.getByTestId('reminder-never').check();
  await expect(page.getByTestId('reminder-days')).toBeDisabled();
  await waitForSaved(page, 'exportReminderDays', 0);
  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  await openSettings(page, 'data');
  await expect(page.getByTestId('reminder-never')).toBeChecked();
  await page.getByTestId('reminder-never').uncheck();
  await expect(page.getByTestId('reminder-days')).toHaveValue('7');
  await openSettings(page, 'files');
  await expect(page.getByTestId('trash-days')).toHaveValue('60');
});
