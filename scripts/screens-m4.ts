/**
 * Takes the screenshots of the M4 gate: the kitchen-sink note in live preview with the cursor
 * elsewhere, in source mode, and with the cursor on a few elements. Same usage as
 * `scripts/screens.ts`: a preview of the next build on port 4173, then
 * `node scripts/screens-m4.ts <output folder>`.
 *
 * Talks to: Playwright's Chromium, the preview server, and `tests/fixtures/kitchen-sink/`.
 */

import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const [outDir, base = 'http://127.0.0.1:4173/'] = process.argv.slice(2);
if (outDir === undefined) {
  console.error('Usage: node scripts/screens-m4.ts <output folder> [base URL]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const NOTE = fileURLToPath(
  new URL('../tests/fixtures/kitchen-sink/Kitchen sink.md', import.meta.url),
);

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1400 } });
  const page = await context.newPage();
  const shot = async (name: string): Promise<void> => {
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(outDir, `${name}.png`) });
    console.log(`wrote ${name}.png`);
  };

  await page.goto(base);
  await page.getByRole('button', { name: 'Use only on this device for now' }).click();
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-section-data').click();
  await page.getByTestId('import-files').setInputFiles({
    name: 'Kitchen sink.md',
    mimeType: 'text/markdown',
    buffer: readFileSync(NOTE),
  });
  await page.getByTestId('import-summary').getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
  await page.locator('[role="treeitem"]', { hasText: 'Kitchen sink' }).click();
  const content = page.locator('.cm-content');
  await content.waitFor();
  // The cursor on the last line, away from everything above.
  await content.click();
  await page.keyboard.press('Control+End');
  await page.locator('.cm-scroller').evaluate((el) => (el.scrollTop = 0));
  await shot('1-live-preview');

  for (const [name, selector] of [
    ['2-cursor-in-bold', '.cm-lp-strong'],
    ['3-cursor-in-link', '.cm-lp-link'],
    ['4-cursor-on-heading', '.cm-lp-h4'],
  ] as const) {
    await page.locator(selector).first().click();
    await shot(name);
  }

  await page.keyboard.press('Control+e');
  await shot('5-source-mode');
} finally {
  await browser.close();
}
