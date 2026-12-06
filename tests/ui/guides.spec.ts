/**
 * M11 UI tests for the guide notes (PLAN 7, M11): a new vault starts with "Tamanduá manual" and
 * "Writing in Markdown"; Settings → About → "Add the guide notes" restores them from the Trash or
 * creates them again, and opens them; and "Writing in Markdown" is pinned by a screenshot in both
 * themes, so every element it shows is seen drawn.
 */

import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { SOLARIZED_LIGHT, TAMANDUA_LIGHT, type Theme } from '../../src/lib/settings/themes.ts';
import { startLocal, trashGuides, treeRow } from '../support/app.ts';
import { nextFrames } from '../support/editor.ts';

/** Applies a theme's colours to the page, as `settings/apply.ts` does. */
async function applyThemeColours(page: Page, theme: Theme): Promise<void> {
  await page.evaluate((values) => {
    for (const [name, value] of Object.entries(values))
      document.documentElement.style.setProperty(`--${name}`, value);
  }, theme);
}

test('a new vault starts with the two guide notes', async ({ page }) => {
  await startLocal(page);
  await expect(treeRow(page, 'Tamanduá manual')).toBeVisible();
  await expect(treeRow(page, 'Writing in Markdown')).toBeVisible();
  await treeRow(page, 'Tamanduá manual').click();
  await expect(page.locator('.cm-content')).toContainText('Tamanduá is a notebook');
  // At the end of the note, the table of shortcuts is drawn (CodeMirror draws what is in view).
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+End');
  await expect(
    page.locator('table.cm-lp-table').filter({ hasText: 'Quick switcher' }),
  ).toBeVisible();
});

test('Add the guide notes restores them from the Trash and opens them', async ({ page }) => {
  await startLocal(page);
  await trashGuides(page);
  await page.keyboard.press('Control+Comma');
  await page.getByTestId('settings-section-about').click();
  await page.getByTestId('add-guides').click();
  await expect(page.getByTestId('settings-dialog')).toBeHidden();
  await expect(treeRow(page, 'Tamanduá manual')).toBeVisible();
  await expect(treeRow(page, 'Writing in Markdown')).toBeVisible();
  // Both open, the manual in front.
  const tabs = page.getByRole('tab');
  await expect(tabs.filter({ hasText: 'Tamanduá manual' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(tabs.filter({ hasText: 'Writing in Markdown' })).toHaveCount(1);
  await expect(page.locator('.cm-content')).toContainText('Tamanduá is a notebook');
});

for (const [name, theme] of [
  ['solarized', SOLARIZED_LIGHT],
  ['tamandua', TAMANDUA_LIGHT],
] as const) {
  test(`"Writing in Markdown" screenshot in ${name} (PLAN 7, M11)`, async ({ page }) => {
    // Tall enough that CodeMirror draws the whole note.
    await page.setViewportSize({ width: 1100, height: 8000 });
    await startLocal(page);
    await treeRow(page, 'Writing in Markdown').click();
    await expect(page.locator('.cm-lp-callout-title').first()).toBeVisible();
    await expect(page.locator('.katex').first()).toBeVisible();
    // Python is loaded on first use; then `def`, in the example and in its Markdown, is bold in
    // the default theme.
    await expect
      .poll(() =>
        page
          .locator('.cm-lp-codeblock span', { hasText: /^def$/ })
          .evaluateAll((spans) => spans.map((s) => getComputedStyle(s).fontWeight)),
      )
      .toEqual(['700', '700']);
    // The theme after the code is coloured: Tamanduá Light draws keywords at normal weight.
    await applyThemeColours(page, theme);
    // The focus in the tree, so no cursor is drawn.
    await treeRow(page, 'Writing in Markdown').click();
    await expect(page.locator('.cm-editor')).not.toHaveClass(/cm-focused/);
    await page.evaluate(() => document.fonts.ready);
    await nextFrames(page);
    await expect(page.locator('.cm-editor')).toHaveScreenshot(`writing-in-markdown-${name}.png`, {
      maxDiffPixelRatio: 0.01,
      stylePath: fileURLToPath(new URL('./no-snackbar.css', import.meta.url)),
    });
  });
}
