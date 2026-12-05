/**
 * Takes the screenshots of the M10a gate (PLAN-ADDENDUM-1 section 5): the colour swatches of
 * `docs/reference/addendum-1-swatches.html`, and the file-opening probe's card, in the app and on
 * the probe page, after a launch handed in by a stand-in `launchQueue` (5.3). Needs a preview of
 * the next build on port 4173 for the card; then `node scripts/screens-m10a.ts <output folder>`.
 *
 * Talks to: Playwright's Chromium, the swatches page, the preview server.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';

const [outDir, base = 'http://127.0.0.1:4173/'] = process.argv.slice(2);
if (outDir === undefined) {
  console.error('Usage: node scripts/screens-m10a.ts <output folder> [base URL]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const SWATCHES = new URL('../docs/reference/addendum-1-swatches.html', import.meta.url).href;
const KITCHEN_SINK = fileURLToPath(new URL('../tests/fixtures/kitchen-sink', import.meta.url));

/** Replaces `window.launchQueue` with one whose consumer the script can call. */
async function fakeLaunchQueue(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { launchConsumer: ((params: unknown) => void) | null };
    w.launchConsumer = null;
    Object.defineProperty(window, 'launchQueue', {
      configurable: true,
      value: { setConsumer: (c: (params: unknown) => void) => (w.launchConsumer = c) },
    });
  });
}

/** Hands two Markdown files to the app, as Brave would. */
async function launch(page: Page): Promise<void> {
  await page.waitForFunction(
    () => (window as unknown as { launchConsumer: unknown }).launchConsumer !== null,
  );
  await page.evaluate(() => {
    const files = [
      new File(['# Olá\n\nTeste de abertura.\n'], 'teste-tamandua.md'),
      new File(['# Segundo\n'], 'segundo.md'),
    ];
    (window as unknown as { launchConsumer: (p: unknown) => void }).launchConsumer({
      targetURL: `${location.origin}/?probe=files`,
      files: files.map((f) => ({ kind: 'file', name: f.name, getFile: () => Promise.resolve(f) })),
    });
  });
  await page.getByTestId('launch-report').first().waitFor();
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await context.newPage();
  const shot = async (name: string): Promise<void> => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(outDir, `${name}.png`) });
    console.log(`wrote ${name}.png`);
  };

  await page.goto(SWATCHES);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('main').screenshot({ path: join(outDir, 'm10a-swatches.png') });
  console.log('wrote m10a-swatches.png');

  await fakeLaunchQueue(page);
  await page.goto(base);
  await page.getByRole('button', { name: 'Use only on this device for now' }).click();
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-section-data').click();
  await page.getByTestId('import-folder').setInputFiles(KITCHEN_SINK);
  await page.getByTestId('import-summary').getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
  await page.locator('[data-testid="tree"] [role="treeitem"]', { hasText: 'Kitchen sink' }).click();
  await page.locator('.cm-content').waitFor();
  await launch(page);
  await page.addStyleTag({ content: '[data-testid="snackbar"] { display: none !important; }' });
  await shot('m10a-file-probe-app');

  const second = await context.newPage();
  await fakeLaunchQueue(second);
  await second.goto(`${base}?probe=files`);
  await second.getByTestId('launch-probe').waitFor();
  await page.close();
  await second.evaluate(() => document.fonts.ready);
  await second.screenshot({ path: join(outDir, 'm10a-file-probe-waiting.png') });
  console.log('wrote m10a-file-probe-waiting.png');
} finally {
  await browser.close();
}
