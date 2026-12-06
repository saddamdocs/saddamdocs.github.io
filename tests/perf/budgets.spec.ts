/**
 * The PLAN 8 budgets that `typing.spec.ts`, `search.spec.ts`, `initial-sync.spec.ts` and
 * `npm run check:size` do not measure (M11, "a performance pass against every budget"):
 *
 * - first visit to the welcome screen (3 s; here over the loopback, not broadband);
 * - the started app to an editable note, with the service worker serving it (1 s);
 * - opening a 50 KB note (100 ms);
 * - the tree visible with 5,000 notes (300 ms after start);
 * - memory with one note open (200 MB for the page), and CPU when idle (near zero);
 * - an edit stored on the device (1 s), in the database (3 s after typing stops) and visible on
 *   another device with the note open (5 s), with the bytes the other device downloaded for it.
 *
 * Each figure is the median of several runs, printed and written to `test-results/budgets.json`.
 * Run with `npm run test:perf`; it is not part of CI. Figures are from Chromium on the development
 * machine against the emulator build; Felipe's Brave on his laptop is the manual check.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { EMULATOR_PORT } from '../../playwright.config.ts';
import { RULES, loadRules } from '../support/emulator.ts';
import { newNote, startLocal, treeRow } from '../support/app.ts';
import { setText } from '../support/editor.ts';

const APP = `http://127.0.0.1:${String(EMULATOR_PORT)}/`;
const PASSPHRASE = 'quatro palavras ao acaso para testar';
const RUNS = 5;

/** Every figure measured, by name. */
const results: Record<string, unknown> = {};

/** The middle value. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? NaN;
}

/** Records a figure and prints it. */
function record(name: string, value: unknown): void {
  results[name] = value;
  console.log(`${name}: ${JSON.stringify(value)}`);
}

test.afterAll(() => {
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/budgets.json', `${JSON.stringify(results, null, 2)}\n`);
});

/** Waits until the service worker controls the page, reloading once after its first install. */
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

/**
 * Time since navigation start until a condition holds, checked every frame. The condition is a
 * function, not a string: the page's content security policy refuses to compile strings.
 */
async function sinceStart(page: Page, condition: () => boolean): Promise<number> {
  await page.waitForFunction(condition, null, { polling: 'raf' });
  return page.evaluate(() => performance.now());
}

test('first visit, start-up and opening a 50 KB note', async ({ browser }) => {
  test.setTimeout(5 * 60_000);
  const visits: number[] = [];
  for (let i = 0; i < RUNS; i += 1) {
    const context = await browser.newContext({ baseURL: APP });
    const page = await context.newPage();
    await page.goto(APP);
    visits.push(
      await sinceStart(page, () =>
        [...document.querySelectorAll('button')].some((b) =>
          b.textContent.includes('Use only on this device'),
        ),
      ),
    );
    await context.close();
  }
  record('firstVisitToWelcomeMs', { median: median(visits), runs: visits, budget: 3000 });

  const context = await browser.newContext({ baseURL: APP });
  const page = await context.newPage();
  await startLocal(page);
  await newNote(page, 'Small');
  await setText(page, 'SMALL-START\n\nA short note.\n');
  await newNote(page, 'Big');
  // About 50 KB: headings, paragraphs, a list and some inline marks.
  const block =
    '## Section\n\nSome **bold** text, some *italic*, a `code` span and a [link](https://example.com).\n\n- one\n- two\n- three\n\n';
  await setText(page, `BIG-START\n\n${block.repeat(Math.ceil(50_000 / block.length))}`);
  await page.waitForTimeout(1500);
  await controlled(page);

  // Start-up with the service worker serving the app: the Big note open, then editable.
  const starts: number[] = [];
  for (let i = 0; i < RUNS; i += 1) {
    await page.reload();
    starts.push(
      await sinceStart(
        page,
        () =>
          document
            .querySelector('.cm-content[contenteditable="true"]')
            ?.textContent.includes('BIG-START') === true,
      ),
    );
  }
  record('startToEditableNoteMs', { median: median(starts), runs: starts, budget: 1000 });

  // Opening the Big note from the tree, after the Small one.
  const opens: number[] = [];
  for (let i = 0; i < RUNS; i += 1) {
    await treeRow(page, 'Small').click();
    await expect(page.locator('.cm-content')).toContainText('SMALL-START');
    await page.waitForTimeout(300);
    opens.push(
      await page.evaluate(async () => {
        const row = [...document.querySelectorAll('[role="treeitem"]')].find(
          (r) => r.querySelector('.name')?.textContent === 'Big',
        ) as HTMLElement;
        const t0 = performance.now();
        row.click();
        while (!document.querySelector('.cm-content')?.textContent?.includes('BIG-START'))
          await new Promise((resolve) => requestAnimationFrame(resolve));
        await new Promise((resolve) => requestAnimationFrame(resolve));
        return performance.now() - t0;
      }),
    );
  }
  record('open50KbNoteMs', { median: median(opens), runs: opens, budget: 100 });
  await context.close();
});

/** Opens Settings → Data. */
async function openData(page: Page): Promise<void> {
  await page.keyboard.press('Control+Comma');
  await page.getByTestId('settings-section-data').click();
}

test('the tree with 5,000 notes, memory and idle CPU', async ({ browser }) => {
  test.setTimeout(10 * 60_000);
  // 100 folders of 50 notes, about 1 KB each: the tree's budget depends on items, not text.
  const files: Record<string, Uint8Array> = {};
  const line = 'Uma linha de texto de exemplo para a árvore de cinco mil notas. ';
  for (let f = 0; f < 100; f += 1)
    for (let n = 0; n < 50; n += 1)
      files[`pasta ${String(f)}/nota ${String(n)}.md`] = strToU8(
        `# Nota ${String(n)}\n\n${line.repeat(16)}\n`,
      );
  const context = await browser.newContext({ baseURL: APP });
  const page = await context.newPage();
  await startLocal(page);
  await openData(page);
  await page.getByTestId('import-files').setInputFiles({
    name: 'five-thousand.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync(files, { level: 0 })),
  });
  await expect(page.getByTestId('import-counts')).toContainText('5000 notes', { timeout: 300_000 });
  await page.getByTestId('import-summary').getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
  await controlled(page);

  const trees: number[] = [];
  for (let i = 0; i < RUNS; i += 1) {
    await page.reload();
    trees.push(
      await sinceStart(page, () => document.querySelectorAll('[role="treeitem"]').length > 50),
    );
  }
  record('treeVisible5000NotesMs', { median: median(trees), runs: trees, budget: 300 });

  // One note open, then measured after things settle.
  await treeRow(page, 'Tamanduá manual').click();
  await expect(page.locator('.cm-content')).toContainText('Tamanduá is a notebook');
  await page.waitForTimeout(5000);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.collectGarbage');
  const metric = async (name: string): Promise<number> => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    return metrics.find((m) => m.name === name)?.value ?? NaN;
  };
  record('memoryOneNoteOpen5000NotesMB', {
    jsHeapUsed: Math.round((await metric('JSHeapUsedSize')) / 1e5) / 10,
    jsHeapTotal: Math.round((await metric('JSHeapTotalSize')) / 1e5) / 10,
    domNodes: await metric('Nodes'),
    budget: 200,
  });
  const before = await metric('TaskDuration');
  await page.waitForTimeout(10_000);
  const busy = (await metric('TaskDuration')) - before;
  record('idleCpu', { busyMsIn10s: Math.round(busy * 10_000) / 10, budget: 'near zero' });
  await context.close();
});

/** A device of the edit-latency test: its context, page and the bytes it downloaded. */
interface Device {
  context: BrowserContext;
  page: Page;
  downloaded: { bytes: number };
}

/** A browser profile on the emulator build that counts its database downloads. */
async function device(browser: Browser): Promise<Device> {
  const context = await browser.newContext({ baseURL: APP });
  const page = await context.newPage();
  const downloaded = { bytes: 0 };
  page.on('requestfinished', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:9000/')) return;
    void request.sizes().then((s) => {
      downloaded.bytes += s.responseBodySize + s.responseHeadersSize;
    });
  });
  return { context, page, downloaded };
}

test('an edit: stored, in the database, and on another device', async ({ browser }) => {
  test.setTimeout(5 * 60_000);
  await loadRules('demo-tamandua-default-rtdb', RULES);
  const a = await device(browser);
  const b = await device(browser);
  await a.page.goto(APP);
  await a.page.getByRole('button', { name: 'Start a new synced vault' }).click();
  await a.page.getByTestId('passphrase').fill(PASSPHRASE);
  await a.page.getByTestId('passphrase-again').fill(PASSPHRASE);
  await a.page.getByTestId('device-name').fill('Device A');
  await a.page.getByTestId('sync-submit').click();
  const key = ((await a.page.getByTestId('sync-key').textContent()) ?? '').replace(/\s/g, '');
  await a.page.getByTestId('key-done').click();
  await newNote(a.page, 'Latency');
  // About 5 KB, a typical note.
  await setText(a.page, `${'Uma linha de uma nota de tamanho comum, para medir. '.repeat(100)}\n`);
  await expect(a.page.getByTestId('sync-chip')).toContainText('Synced', { timeout: 30_000 });

  await b.page.goto(APP);
  await b.page.getByRole('button', { name: 'Connect to my vault' }).click();
  await b.page.getByTestId('sync-key-input').fill(key);
  await b.page.getByTestId('passphrase').fill(PASSPHRASE);
  await b.page.getByTestId('device-name').fill('Device B');
  await b.page.getByTestId('sync-submit').click();
  await treeRow(b.page, 'Latency').click();
  await expect(b.page.getByTestId('sync-chip')).toContainText('Synced', { timeout: 30_000 });

  const stored: number[] = [];
  const uploaded: number[] = [];
  const seen: number[] = [];
  const bytes: number[] = [];
  await a.page.locator('.cm-content').click();
  for (let i = 0; i < RUNS; i += 1) {
    const marker = `marca${String(i)}`;
    await a.page.keyboard.press('Control+Home');
    const before = b.downloaded.bytes;
    await a.page.keyboard.type(`${marker} `, { delay: 60 });
    const stop = Date.now();
    await expect(a.page.getByTestId('save-state')).toHaveText('Saved', { timeout: 10_000 });
    stored.push(Date.now() - stop);
    await expect(a.page.getByTestId('sync-chip')).toContainText('Synced', { timeout: 20_000 });
    uploaded.push(Date.now() - stop);
    await expect(b.page.locator('.cm-content')).toContainText(marker, { timeout: 20_000 });
    seen.push(Date.now() - stop);
    await b.page.waitForTimeout(500);
    bytes.push(b.downloaded.bytes - before);
    await a.page.waitForTimeout(2000);
  }
  record('editStoredMs', { median: median(stored), runs: stored, budget: 1000 });
  record('editInDatabaseMs', { median: median(uploaded), runs: uploaded, budget: 3000 });
  record('editOnOtherDeviceMs', { median: median(seen), runs: seen, budget: 5000 });
  record('bytesDownloadedPerRemoteEdit', { median: median(bytes), runs: bytes });
  await a.context.close();
  await b.context.close();
});
