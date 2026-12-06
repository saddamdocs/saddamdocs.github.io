/**
 * M10f UI tests of `.md` files opened from the computer (PLAN-ADDENDUM-1 10, as Felipe changed it
 * at the M10f gate): a file opens as itself, outside the vault, and changes are saved to it, in its
 * own line endings; the sidebar lists it under "Outside the vault" while its tab is open; the same
 * file again shows its tab; "Make a copy in the vault" turns the tab into a note of "Opened files";
 * a change by another program, a missing permission and a browser that cannot write each get their
 * banner; what is not Markdown is listed; a file waits for the vault; a window opened for a file
 * hands it to the window that holds the app; names and text are never logged.
 *
 * Playwright cannot open a file from the system's file manager, so the tests replace
 * `window.launchQueue` before the app starts and hand it files of the origin private file system,
 * real `FileSystemFileHandle`s that can be written and sent to another window. Felipe checks the
 * real thing on Fedora and Windows (MANUAL_TESTS, M10f).
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { startLocal, treeRow } from '../support/app.ts';
import { editorText } from '../support/editor.ts';
import { gateShot } from '../support/look.ts';

/** How a test file stands in for a file Brave hands over. */
type Kind = 'plain' | 'ask' | 'read-only';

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

/** Writes a file of the origin private file system. */
async function writeFile(page: Page, name: string, text: string): Promise<void> {
  await page.evaluate(
    async ({ fileName, fileText }) => {
      const root = await navigator.storage.getDirectory();
      const handle = await root.getFileHandle(fileName, { create: true });
      const writable = await handle.createWritable();
      await writable.write(fileText);
      await writable.close();
    },
    { fileName: name, fileText: text },
  );
}

/** Reads a file of the origin private file system. */
async function readFile(page: Page, name: string): Promise<string> {
  return page.evaluate(async (fileName) => {
    const root = await navigator.storage.getDirectory();
    const file = await (await root.getFileHandle(fileName)).getFile();
    return file.text();
  }, name);
}

/**
 * Hands files to the app's consumer, as Brave would: written first, then handed as handles. An
 * `ask` file must be allowed before it is written; a `read-only` one cannot be written at all.
 */
async function launch(
  page: Page,
  files: readonly { name: string; text?: string; kind?: Kind }[],
): Promise<void> {
  for (const f of files) if (f.text !== undefined) await writeFile(page, f.name, f.text);
  await page.waitForFunction(
    () => (window as unknown as { launchConsumer: unknown }).launchConsumer !== null,
  );
  await page.evaluate(async (list) => {
    const root = await navigator.storage.getDirectory();
    const handles = await Promise.all(
      list.map(async ({ name, kind }) => {
        const handle = await root.getFileHandle(name, { create: true });
        if (kind === 'ask') {
          let allowed = false;
          return {
            kind: 'file',
            name,
            getFile: () => handle.getFile(),
            createWritable: () => handle.createWritable(),
            queryPermission: () => Promise.resolve(allowed ? 'granted' : 'prompt'),
            requestPermission: () => {
              allowed = true;
              return Promise.resolve('granted');
            },
            isSameEntry: (other: FileSystemHandle) => handle.isSameEntry(other),
          };
        }
        if (kind === 'read-only') {
          return { kind: 'file', name, getFile: () => handle.getFile() };
        }
        return handle;
      }),
    );
    (window as unknown as { launchConsumer: (params: unknown) => void }).launchConsumer({
      targetURL: `${location.origin}/`,
      files: handles,
    });
  }, files);
}

/** The banner of a file outside the vault. */
const banner = (page: Page) => page.getByTestId('external-banner');
/** The sidebar's list of files outside the vault. */
const outside = (page: Page) => page.getByTestId('outside-files');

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

test('a file opens as itself, and changes are saved to it in its own line endings', async ({
  page,
}) => {
  const logged: string[] = [];
  page.on('console', (message) => logged.push(message.text()));
  await fakeLaunchQueue(page);
  await startLocal(page);
  // An ordinary start delivers a launch without files: nothing happens.
  await page.evaluate(() =>
    (window as unknown as { launchConsumer: (p: unknown) => void }).launchConsumer({ files: [] }),
  );
  await expect(outside(page)).toHaveCount(0);
  await launch(page, [{ name: 'Diário de bordo.md', text: '# Olá\r\n\r\nTexto secreto.\r\n' }]);
  await expect(banner(page)).toHaveText(
    /This file is outside the vault\. Changes are saved to the file on your computer\./,
  );
  await expect(page.getByRole('tab', { selected: true })).toContainText('Diário de bordo');
  await expect(page.getByTestId('status-path')).toHaveText(
    'Diário de bordo.md (outside the vault)',
  );
  await expect.poll(() => editorText(page)).toBe('# Olá\n\nTexto secreto.\n');
  // Listed outside the vault, not in it.
  await expect(page.getByText('Outside the vault', { exact: true })).toBeVisible();
  await expect(outside(page).getByRole('button')).toHaveText(['Diário de bordo']);
  await expect(treeRow(page, 'Diário de bordo')).toHaveCount(0);
  await expect(treeRow(page, 'Opened files')).toHaveCount(0);
  await gateShot(page, 'm10f-outside-vault', 'shell');
  // Typing is saved to the file, with its \r\n kept.
  await page.locator('.cm-content').first().press('Control+End');
  await page.keyboard.type('Mais.');
  await expect
    .poll(() => readFile(page, 'Diário de bordo.md'))
    .toBe('# Olá\r\n\r\nTexto secreto.\r\nMais.');
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
  // Dismiss hides the banner.
  await banner(page).getByRole('button', { name: 'Dismiss' }).click();
  await expect(banner(page)).toHaveCount(0);
  expect(logged.join('\n')).toContain('files-opened: 1 opened, 0 skipped');
  expect(logged.join('\n')).not.toContain('Diário');
  expect(logged.join('\n')).not.toContain('secreto');
});

test('the same file again shows its tab; closing it takes it off the sidebar', async ({ page }) => {
  await fakeLaunchQueue(page);
  await startLocal(page);
  await launch(page, [{ name: 'plan.md', text: 'Version one.' }]);
  await expect(outside(page).getByRole('button')).toHaveText(['plan']);
  await page.getByTestId('new-tab').click();
  await expect(page.getByRole('tab', { selected: true })).toContainText('Untitled');
  await launch(page, [{ name: 'plan.md' }]);
  await expect(page.getByRole('tab', { selected: true })).toContainText('plan');
  await expect(page.getByRole('tab', { name: /plan/ })).toHaveCount(1);
  await expect(outside(page).getByRole('button')).toHaveCount(1);
  // A click on the sidebar's entry shows its tab.
  await page.getByRole('tab', { name: /Untitled/ }).click();
  await outside(page).getByRole('button', { name: 'plan' }).click();
  await expect(page.getByRole('tab', { selected: true })).toContainText('plan');
  // Its tab closes: no entry, and no heading.
  await page.getByRole('button', { name: 'Close plan', exact: true }).click();
  await expect(outside(page)).toHaveCount(0);
  await expect(page.getByText('Outside the vault', { exact: true })).toHaveCount(0);
});

test('"Make a copy in the vault" turns the tab into a note; the file stays', async ({ page }) => {
  await fakeLaunchQueue(page);
  await startLocal(page);
  await launch(page, [{ name: 'draft.md', text: 'On disk.' }]);
  await page.locator('.cm-content').first().press('Control+End');
  await page.keyboard.type(' Edited.');
  await banner(page).getByRole('button', { name: 'Make a copy in the vault' }).click();
  await expect(treeRow(page, 'Opened files')).toBeVisible();
  await expect(treeRow(page, 'draft')).toBeVisible();
  await expect(page.getByTestId('status-path')).toHaveText('Opened files/draft.md');
  await expect(banner(page)).toHaveCount(0);
  await expect(outside(page)).toHaveCount(0);
  await expect(page.getByTestId('snackbar')).toContainText(
    '“draft” is now a note in “Opened files”',
  );
  // The file got what was typed before the copy, and nothing after.
  expect(await readFile(page, 'draft.md')).toBe('On disk. Edited.');
  await page.keyboard.type(' In the vault.');
  await expect.poll(() => editorText(page)).toBe('On disk. Edited. In the vault.');
  await page.waitForTimeout(1500);
  expect(await readFile(page, 'draft.md')).toBe('On disk. Edited.');
});

test('a change by another program stops saving until the file is overwritten', async ({ page }) => {
  await fakeLaunchQueue(page);
  await startLocal(page);
  await launch(page, [{ name: 'shared.md', text: 'First.' }]);
  await expect.poll(() => editorText(page)).toBe('First.');
  // Another program writes the file; the time stamp must move on.
  await page.waitForTimeout(20);
  await writeFile(page, 'shared.md', 'Theirs.');
  await page.locator('.cm-content').first().press('Control+End');
  await page.keyboard.type(' Mine.');
  await expect(banner(page)).toContainText('Another program changed this file');
  expect(await readFile(page, 'shared.md')).toBe('Theirs.');
  await banner(page).getByRole('button', { name: 'Overwrite the file' }).click();
  await expect.poll(() => readFile(page, 'shared.md')).toBe('First. Mine.');
  await expect(banner(page)).toContainText('This file is outside the vault.');
});

test('saving waits for permission; a browser that cannot write offers the copy', async ({
  page,
}) => {
  await fakeLaunchQueue(page);
  await startLocal(page);
  await launch(page, [{ name: 'ask.md', text: 'Ask.', kind: 'ask' }]);
  await expect(banner(page)).toContainText('Allow saving to change the file on your computer');
  await page.locator('.cm-content').first().press('Control+End');
  await page.keyboard.type(' Typed.');
  await page.waitForTimeout(1200);
  expect(await readFile(page, 'ask.md')).toBe('Ask.');
  await banner(page).getByRole('button', { name: 'Allow saving' }).click();
  await expect.poll(() => readFile(page, 'ask.md')).toBe('Ask. Typed.');
  await expect(banner(page)).toContainText('Changes are saved to the file on your computer.');
  await launch(page, [{ name: 'locked.md', text: 'Locked.', kind: 'read-only' }]);
  await expect(banner(page)).toContainText('this browser cannot save to it');
  await expect(banner(page).getByRole('button')).toHaveText(['Make a copy in the vault']);
});

test('what is not Markdown is listed; a file waits for the vault; reloading forgets it', async ({
  page,
}) => {
  await fakeLaunchQueue(page);
  await page.goto('/');
  await launch(page, [
    { name: 'early.md', text: 'Early bird.' },
    { name: 'notes.txt', text: 'Not this.' },
  ]);
  await page.getByRole('button', { name: 'Use only on this device for now' }).click();
  await expect.poll(() => editorText(page)).toBe('Early bird.');
  await expect(page.getByTestId('snackbar')).toContainText(
    'A file was not opened: notes.txt. Only UTF-8 Markdown files (.md, .markdown) can be opened.',
  );
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  await expect(page.getByRole('tab', { name: /early/ })).toHaveCount(0);
  await expect(outside(page)).toHaveCount(0);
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
  await expect.poll(() => editorText(page)).toBe('Handed over.');
  await expect(outside(page).getByRole('button')).toHaveText(['handed']);
  // The handle came across: typing in the first window saves to the file.
  await page.locator('.cm-content').first().press('Control+End');
  await page.keyboard.type(' Saved here.');
  await expect.poll(() => readFile(page, 'handed.md')).toBe('Handed over. Saved here.');
  await expect(
    second.getByRole('heading', { name: 'Tamanduá is open in another window' }),
  ).toBeVisible();
});
