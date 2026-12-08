/**
 * M11 UI tests for Settings → About (PLAN 4.16, 5.9 rule 7, PLAN 9): the version and storage
 * state, "Install as an app" when the browser offers it, "Copy diagnostics", the third-party
 * licences served and precached, and "Reset app files", which removes the service worker and this
 * channel's caches, reloads, and keeps the notes.
 */

import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal, treeRow } from '../support/app.ts';

/** Opens Settings → About. */
async function openAbout(page: Page): Promise<void> {
  await page.keyboard.press('Control+Comma');
  await expect(page.getByTestId('settings-dialog')).toBeVisible();
  await page.getByTestId('settings-section-about').click();
}

/**
 * Waits until the service worker controls the page, so its caches exist. A first visit installs
 * the worker without handing it the page (updates are by prompt, PLAN 4.16): reload once then.
 */
async function controlled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) {
    await page.reload();
    // The app mounts again before the test goes on: a key pressed earlier would be lost.
    await expect(page.getByTestId('shell')).toBeVisible();
  }
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
}

test('About shows the version, the storage state and the Brave advice', async ({ page }) => {
  await startLocal(page);
  await openAbout(page);
  const dialog = page.getByTestId('settings-dialog');
  const pkg = (await import('../../package.json', { with: { type: 'json' } })).default as {
    version: string;
  };
  // M11 gate: the logo on top; the version, channel, commit and date one per row.
  await expect(dialog.getByTestId('about-logo')).toBeVisible();
  const facts = dialog.getByTestId('about-version').locator(':scope > div');
  await expect(facts.nth(0)).toHaveText(new RegExp(`^\\s*Version\\s*${pkg.version}\\s*$`));
  await expect(facts.nth(1)).toHaveText(/^\s*Channel\s*Test version \(next\)\s*$/);
  await expect(facts.nth(2)).toHaveText(/^\s*Commit\s*\S+\s*$/);
  await expect(dialog.getByTestId('about-persist')).toHaveText(/Storage is|cannot say/);
  await expect(dialog.getByTestId('about-usage')).toContainText(/about \d/);
  await expect(dialog.getByText('Forget me when I close this site')).toBeVisible();
  // No install prompt was offered: the menu is named instead.
  await expect(dialog.getByTestId('install-menu')).toBeVisible();
  if (process.env.SCREENSHOT_DIR !== undefined)
    await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/settings-about.png` });
});

test('Install as an app shows the browser prompt when it is offered', async ({ page }) => {
  await startLocal(page);
  // Chromium fires `beforeinstallprompt` only for an installable site it decides to prompt for;
  // the test stands in for it with an event that records the prompt.
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: string }>;
    };
    (window as unknown as { prompted: boolean }).prompted = false;
    event.prompt = () => {
      (window as unknown as { prompted: boolean }).prompted = true;
      return Promise.resolve();
    };
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });
    window.dispatchEvent(event);
  });
  await openAbout(page);
  const dialog = page.getByTestId('settings-dialog');
  await dialog.getByTestId('install-app').click();
  expect(await page.evaluate(() => (window as unknown as { prompted: boolean }).prompted)).toBe(
    true,
  );
  await expect(dialog.getByText('Not installed. You can install it later')).toBeVisible();
  await expect(dialog.getByTestId('install-app')).toHaveCount(0);
  // Once installed, About says so.
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(dialog.getByTestId('about-installed')).toBeVisible();
});

test('Copy diagnostics copies the version, storage and log, without note names', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await startLocal(page);
  await newNote(page, 'Um nome secreto');
  await openAbout(page);
  await page.getByTestId('copy-diagnostics').click();
  await expect(page.getByTestId('diagnostics-status')).toHaveText('Copied.');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^Tamanduá diagnostics\nVersion: \d+\.\d+\.\d+ \(next\)/);
  expect(text).toContain('Sync: local');
  expect(text).toContain('vault-created local');
  expect(text).not.toContain('Um nome secreto');
});

test('the third-party licences are served, also offline', async ({ page, context }) => {
  await startLocal(page);
  await controlled(page);
  await openAbout(page);
  const link = page.getByRole('link', { name: 'Third-party licences' });
  await expect(link).toHaveAttribute('href', '/third-party-licenses.txt');
  await context.setOffline(true);
  const text = await page.evaluate(async () => (await fetch('/third-party-licenses.txt')).text());
  expect(text).toContain('# Third-party licences');
  expect(text).toContain('| katex |');
  await context.setOffline(false);
});

test('Reset app files removes the worker and caches, reloads, and keeps the notes', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await startLocal(page);
  await newNote(page, 'Fica');
  await controlled(page);
  const before = await page.evaluate(() => caches.keys());
  expect(before.length).toBeGreaterThan(0);
  expect(before.every((n) => n.startsWith('tamandua-next'))).toBe(true);
  await openAbout(page);
  await page.getByTestId('reset-files').click();
  // The reload itself, not the old page's shell, which stays visible until it starts.
  const reloaded = page.waitForEvent('load', { timeout: 15_000 });
  await page.getByTestId('confirm').getByRole('button', { name: 'Reset app files' }).click();
  await reloaded;
  // The page reloads from the network and the note is still there.
  await expect(page.getByTestId('shell')).toBeVisible({ timeout: 15_000 });
  await expect(treeRow(page, 'Fica')).toBeVisible();
  // The log names what was removed: one worker and every cache of the channel.
  await openAbout(page);
  await page.getByTestId('copy-diagnostics').click();
  await expect(page.getByTestId('diagnostics-status')).toHaveText('Copied.');
  const log = await page.evaluate(() => navigator.clipboard.readText());
  expect(log).toContain(`app-files-reset 1 workers, ${String(before.length)} caches`);
  // The page came from the network: no worker controls it, and a new one registers.
  expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
});

test('Reset app files is disabled offline', async ({ page, context }) => {
  await startLocal(page);
  await openAbout(page);
  await context.setOffline(true);
  await expect(page.getByTestId('reset-files')).toBeDisabled();
  await context.setOffline(false);
  await expect(page.getByTestId('reset-files')).toBeEnabled();
});

test('a click outside Settings closes it; a drag that ends outside does not (M11 gate)', async ({
  page,
}) => {
  await startLocal(page);
  await openAbout(page);
  const dialog = page.getByTestId('settings-dialog');
  const box = await dialog.boundingBox();
  if (box === null) throw new Error('no dialog');
  // A press inside that ends on the backdrop (a slider dragged too far) keeps it open.
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 30, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  // A click on the backdrop closes it.
  await page.mouse.click(box.x - 30, box.y + 10);
  await expect(dialog).toBeHidden();
});
