/**
 * M10f UI tests of `.md` files opened with the installed app (PLAN-ADDENDUM-1 10): the manifest
 * declares Markdown files; a file handed to the app becomes a copy in "Opened files" and opens in
 * a new tab with a banner; the same file again opens its copy, changed text makes ` (2)`; several
 * files open together, and what is not Markdown is listed; a file that arrives before the vault
 * exists waits for it; a window opened for a file while another holds the app hands the file over.
 * Names and text are never logged.
 *
 * Playwright cannot open a file from the system's file manager, so the tests replace
 * `window.launchQueue` before the app starts and hand a launch to the consumer the app installs.
 * Felipe checks the real thing on Fedora and Windows (MANUAL_TESTS, M10f).
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { startLocal, treeRow } from '../support/app.ts';
import { editorText } from '../support/editor.ts';
import { gateShot } from '../support/look.ts';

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

/** Hands files to the app's consumer, as Brave would. */
async function launch(page: Page, files: readonly { name: string; text: string }[]): Promise<void> {
  await page.waitForFunction(
    () => (window as unknown as { launchConsumer: unknown }).launchConsumer !== null,
  );
  await page.evaluate((list) => {
    const consumer = (window as unknown as { launchConsumer: (params: unknown) => void })
      .launchConsumer;
    consumer({
      targetURL: `${location.origin}/`,
      files: list.map(({ name, text }) => {
        const file = new File([text], name, { type: 'text/markdown' });
        return { kind: 'file', name, getFile: () => Promise.resolve(file) };
      }),
    });
  }, files);
}

/** The banner of a note opened from the computer. */
const banner = (page: Page) => page.getByTestId('opened-file-banner');

/** The names of the open tabs of the first pane. */
async function tabNames(page: Page): Promise<string[]> {
  const names = await page.getByRole('tab').allInnerTexts();
  return names.map((n) => n.replace(/[✓•]/g, '').trim());
}

test('the manifest declares Markdown files, with an icon, and asks for the open window', async ({
  page,
}) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = (await (await page.request.get(href ?? '')).json()) as {
    file_handlers?: { icons?: { src: string }[] }[];
    launch_handler?: unknown;
  };
  expect(manifest.file_handlers).toEqual([
    {
      action: '/',
      accept: { 'text/markdown': ['.md', '.markdown'] },
      icons: [
        { src: '/icons/file-note-32.png', sizes: '32x32', type: 'image/png' },
        { src: '/icons/file-note-256.png', sizes: '256x256', type: 'image/png' },
      ],
    },
  ]);
  expect(manifest.launch_handler).toEqual({ client_mode: ['focus-existing', 'auto'] });
  for (const icon of manifest.file_handlers?.[0]?.icons ?? []) {
    expect((await page.request.get(icon.src)).headers()['content-type']).toBe('image/png');
  }
});

test('a file becomes a copy in "Opened files", in a new tab, with a banner', async ({ page }) => {
  const logged: string[] = [];
  page.on('console', (message) => logged.push(message.text()));
  await fakeLaunchQueue(page);
  await startLocal(page);
  // An ordinary start delivers a launch without files: nothing happens.
  await page.evaluate(() =>
    (window as unknown as { launchConsumer: (p: unknown) => void }).launchConsumer({ files: [] }),
  );
  await launch(page, [{ name: 'Diário de bordo.md', text: '# Olá\r\n\r\nTexto secreto.\r\n' }]);
  await expect(banner(page)).toContainText(
    'Imported from your computer. Changes are saved in Tamanduá, not in the original file.',
  );
  await expect(treeRow(page, 'Opened files')).toBeVisible();
  await expect(treeRow(page, 'Diário de bordo')).toBeVisible();
  await expect.poll(() => editorText(page)).toBe('# Olá\n\nTexto secreto.\n');
  await expect(page.getByRole('tab', { selected: true })).toContainText('Diário de bordo');
  await gateShot(page, 'm10f-opened-file', 'shell');
  // Download .md gives the note back as a file.
  const downloading = page.waitForEvent('download');
  await banner(page).getByRole('button', { name: 'Download .md' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('Diário de bordo.md');
  expect(readFileSync((await download.path()) ?? '', 'utf8')).toBe('# Olá\n\nTexto secreto.\n');
  await banner(page).getByRole('button', { name: 'Dismiss' }).click();
  await expect(banner(page)).toHaveCount(0);
  // Only counts are logged.
  expect(logged.join('\n')).toContain('files-opened: 1 opened, 1 new, 0 skipped');
  expect(logged.join('\n')).not.toContain('Diário');
  expect(logged.join('\n')).not.toContain('secreto');
});

test('the same file again opens its copy; changed text makes a copy with (2)', async ({ page }) => {
  await fakeLaunchQueue(page);
  await startLocal(page);
  const file = { name: 'plan.md', text: 'Version one.' };
  await launch(page, [file]);
  await expect(treeRow(page, 'plan')).toBeVisible();
  // Another tab, then the same file: its tab comes back, no second copy.
  await page.getByTestId('new-tab').click();
  await expect(page.getByRole('tab', { selected: true })).toContainText('Untitled');
  await launch(page, [file]);
  await expect(page.getByRole('tab', { selected: true })).toContainText('plan');
  await expect.poll(() => editorText(page)).toBe('Version one.');
  await expect(treeRow(page, 'plan (2)')).toHaveCount(0);
  // Changed on the computer: a second copy, beside the first.
  await launch(page, [{ name: 'plan.md', text: 'Version two.' }]);
  await expect(treeRow(page, 'plan (2)')).toBeVisible();
  await expect.poll(() => editorText(page)).toBe('Version two.');
  // Both again at once: each opens its own copy.
  await launch(page, [file, { name: 'plan.md', text: 'Version two.' }]);
  await expect(treeRow(page, 'plan (3)')).toHaveCount(0);
});

test('several files open together; what is not Markdown is listed', async ({ page }) => {
  await fakeLaunchQueue(page);
  await startLocal(page);
  await launch(page, [
    { name: 'one.md', text: 'One' },
    { name: 'two.markdown', text: '![photo](pics/photo.png)' },
    { name: 'three.txt', text: 'Three' },
  ]);
  await expect(treeRow(page, 'one')).toBeVisible();
  await expect(treeRow(page, 'two')).toBeVisible();
  await expect.poll(() => tabNames(page)).toEqual(expect.arrayContaining(['one', 'two']));
  // The last opened is in front, and its banner tells how to bring images.
  await expect(page.getByRole('tab', { selected: true })).toContainText('two');
  await expect(banner(page)).toContainText('To bring images too, import the folder');
  await expect(page.getByTestId('snackbar')).toContainText(
    'A file was not opened: three.txt. Only UTF-8 Markdown files (.md, .markdown) can be opened.',
  );
});

test('a file that arrives before the vault exists waits for it', async ({ page }) => {
  await fakeLaunchQueue(page);
  await page.goto('/');
  await launch(page, [{ name: 'early.md', text: 'Early bird.' }]);
  await page.getByRole('button', { name: 'Use only on this device for now' }).click();
  await expect(treeRow(page, 'early')).toBeVisible();
  await expect.poll(() => editorText(page)).toBe('Early bird.');
});

test('a window opened for a file hands it to the window that holds the app', async ({
  page,
  context,
}) => {
  await startLocal(page);
  const second = await context.newPage();
  await fakeLaunchQueue(second);
  await second.goto('/');
  await expect(
    second.getByRole('heading', { name: 'Tamanduá is open in another window' }),
  ).toBeVisible();
  await launch(second, [{ name: 'handed.md', text: 'Handed over.' }]);
  await expect(treeRow(page, 'handed')).toBeVisible();
  await expect.poll(() => editorText(page)).toBe('Handed over.');
  await expect(banner(page)).toBeVisible();
  await expect(
    second.getByRole('heading', { name: 'Tamanduá is open in another window' }),
  ).toBeVisible();
});
