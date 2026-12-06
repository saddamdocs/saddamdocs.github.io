/**
 * UI tests of updates (PLAN 4.16, M10e gate): a new version found while the app is open, and one
 * already waiting when it opens, both offer "Reload", and Reload saves the note and brings the new
 * version in. The new version is made by changing one byte of the built service worker (restored
 * afterwards), which is all the browser compares.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `dist/sw.js`, `tests/support/`.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal } from '../support/app.ts';
import { editorText } from '../support/editor.ts';

const SW = new URL('../../dist/sw.js', import.meta.url);

/** The page's start time: it changes when the page reloads. */
function loadedAt(page: Page): Promise<number> {
  return page.evaluate(() => performance.timeOrigin);
}

/** Opens the app under its service worker, with a note being typed in. */
async function openControlled(page: Page): Promise<void> {
  await startLocal(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first visit is not controlled by the worker; the next load is.
  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  await newNote(page, 'Update');
  await page.locator('.cm-content').click();
  await page.keyboard.type('Typed before the update.');
}

/** Publishes a "new version" and asks the browser to look for it. */
async function publishNewVersion(page: Page): Promise<void> {
  const text = readFileSync(SW, 'utf8');
  writeFileSync(
    SW,
    text.replace(/revision:"([0-9a-f])/, (_m, c: string) => `revision:"${c === 'a' ? 'b' : 'a'}`),
  );
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())?.update();
  });
}

/** Clicks Reload and waits for the page to come back with the note's text. */
async function reloadAndCheck(page: Page): Promise<void> {
  const before = await loadedAt(page);
  await page.getByTestId('snackbar').getByRole('button', { name: 'Reload' }).click();
  await expect.poll(() => loadedAt(page).catch(() => before), { timeout: 15_000 }).not.toBe(before);
  await expect(page.getByTestId('shell')).toBeVisible();
  await expect.poll(() => editorText(page)).toBe('Typed before the update.');
  const waiting = await page.evaluate(
    async () => (await navigator.serviceWorker.getRegistration())?.waiting !== null,
  );
  expect(waiting).toBe(false);
}

test.describe('updates', () => {
  let original = '';
  test.beforeEach(() => {
    original = readFileSync(SW, 'utf8');
  });
  test.afterEach(() => {
    writeFileSync(SW, original);
  });

  test('a new version found while open: Reload saves and brings it in', async ({ page }) => {
    await openControlled(page);
    await publishNewVersion(page);
    await expect(page.getByTestId('snackbar')).toContainText('A new version is ready', {
      timeout: 30_000,
    });
    await reloadAndCheck(page);
  });

  test('a new version already waiting when the app opens: Reload brings it in', async ({
    page,
  }) => {
    await openControlled(page);
    await publishNewVersion(page);
    await expect(page.getByTestId('snackbar')).toContainText('A new version is ready', {
      timeout: 30_000,
    });
    await expect(page.getByTestId('save-state')).toHaveText('Saved');
    // Not now: the window is reloaded by other means, and the version still waits.
    await page.reload();
    await expect(page.getByTestId('snackbar')).toContainText('A new version is ready', {
      timeout: 30_000,
    });
    await reloadAndCheck(page);
  });
});
