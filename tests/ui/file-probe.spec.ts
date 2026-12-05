/**
 * The file-opening probe of PLAN-ADDENDUM-1 5.3 (spike A1), on the next channel: the manifest
 * declares Markdown files and asks Brave to hand them to an open window, and a launch with files
 * is shown on screen, in the app and on the probe page, without logging any name.
 *
 * Playwright cannot open a file from the system's file manager, so the tests replace
 * `window.launchQueue` before the app starts and hand a launch to the consumer the app installs.
 * Felipe checks the real thing on Fedora and Windows (MANUAL_TESTS, M10a).
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { startLocal } from '../support/app.ts';

/** Replaces `window.launchQueue` with one whose consumer the test can call. */
async function fakeLaunchQueue(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { launchConsumer: ((params: unknown) => void) | null };
    w.launchConsumer = null;
    Object.defineProperty(window, 'launchQueue', {
      configurable: true,
      value: {
        setConsumer: (consumer: (params: unknown) => void) => {
          w.launchConsumer = consumer;
        },
      },
    });
  });
}

/** Hands one Markdown file to the app's consumer, as Brave would. */
async function launchFile(page: Page, name: string, text: string): Promise<void> {
  await page.waitForFunction(
    () => (window as unknown as { launchConsumer: unknown }).launchConsumer !== null,
  );
  await page.evaluate(
    ({ fileName, fileText }) => {
      const consumer = (window as unknown as { launchConsumer: (params: unknown) => void })
        .launchConsumer;
      const file = new File([fileText], fileName, { type: 'text/markdown' });
      consumer({
        targetURL: `${location.origin}/?probe=files`,
        files: [{ kind: 'file', name: fileName, getFile: () => Promise.resolve(file) }],
      });
    },
    { fileName: name, fileText: text },
  );
}

test('the next manifest declares Markdown files and asks for the open window', async ({ page }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = (await (await page.request.get(href ?? '')).json()) as {
    file_handlers?: unknown;
    launch_handler?: unknown;
  };
  expect(manifest.file_handlers).toEqual([
    { action: '/?probe=files', accept: { 'text/markdown': ['.md', '.markdown'] } },
  ]);
  expect(manifest.launch_handler).toEqual({ client_mode: ['focus-existing', 'auto'] });
});

test('a file handed to the open app shows on screen, and is never logged', async ({ page }) => {
  const logged: string[] = [];
  page.on('console', (message) => logged.push(message.text()));
  await fakeLaunchQueue(page);
  await startLocal(page);
  // An ordinary start delivers a launch without files: no card.
  await page.evaluate(() =>
    (window as unknown as { launchConsumer: (p: unknown) => void }).launchConsumer({ files: [] }),
  );
  await expect(page.getByTestId('launch-probe')).toHaveCount(0);

  await launchFile(page, 'Diário de bordo.md', '# Olá\n\nTexto.');
  const card = page.getByTestId('launch-probe');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Diário de bordo.md');
  await expect(card).toContainText('14 bytes, text read (13 characters)');
  await expect(card).toContainText('This window was already open: the file was handed to it.');
  // The app is still there, behind the card.
  await expect(page.getByTestId('tree')).toBeVisible();
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);
  expect(logged.join('\n')).not.toContain('Diário');
  expect(logged.join('\n')).not.toContain('Texto');
});

test('the probe page, where a new window lands, waits for files and lists them', async ({
  page,
}) => {
  await fakeLaunchQueue(page);
  await page.goto('/?probe=files');
  const card = page.getByTestId('launch-probe');
  await expect(card).toContainText('No file has arrived in this window yet.');
  await launchFile(page, 'notes.markdown', 'x');
  await expect(card).toContainText('This window was opened for the file.');
  await expect(card).toContainText('notes.markdown');
  await expect(card).toContainText('1 bytes, text read (1 characters)');
});

test('a browser without launchQueue says so on the probe page', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'launchQueue', { configurable: true, value: undefined });
  });
  await page.goto('/?probe');
  await expect(page.getByTestId('launch-no-queue')).toBeVisible();
});
