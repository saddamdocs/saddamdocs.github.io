/**
 * Takes the screenshots of the M8 gate: the Settings dialog's Appearance, Editor and Files
 * sections, and the kitchen-sink note in both themes and in each font for notes, for Felipe's
 * approval of both themes on screen (PLAN 7). Same usage as `scripts/screens.ts`: a preview of
 * the next build on port 4173, then `node scripts/screens-m8.ts <output folder>`.
 *
 * Talks to: Playwright's Chromium, the preview server, and `tests/fixtures/kitchen-sink/`.
 */

import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const [outDir, base = 'http://127.0.0.1:4173/'] = process.argv.slice(2);
if (outDir === undefined) {
  console.error('Usage: node scripts/screens-m8.ts <output folder> [base URL]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const NOTE = fileURLToPath(
  new URL('../tests/fixtures/kitchen-sink/Kitchen sink.md', import.meta.url),
);

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1400, height: 860 } });
  const page = await context.newPage();
  const shot = async (name: string): Promise<void> => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(outDir, `${name}.png`) });
    console.log(`wrote ${name}.png`);
  };
  const dialog = page.getByTestId('settings-dialog');
  const section = (id: string) => page.getByTestId(`settings-section-${id}`).click();
  const close = () => dialog.getByRole('button', { name: 'Close' }).last().click();

  await page.goto(base);
  await page.getByRole('button', { name: 'Use only on this device for now' }).click();
  await page.getByTestId('settings').click();
  await section('data');
  await page.getByTestId('import-files').setInputFiles({
    name: 'Kitchen sink.md',
    mimeType: 'text/markdown',
    buffer: readFileSync(NOTE),
  });
  await page.getByTestId('import-summary').getByRole('button', { name: 'Close' }).click();
  await close();
  await page.locator('[role="treeitem"]', { hasText: 'Kitchen sink' }).click();
  await page.locator('.cm-content').waitFor();

  await page.keyboard.press('Control+,');
  await shot('m8-appearance');
  await section('editor');
  await shot('m8-editor');
  await section('files');
  await shot('m8-files');
  await section('data');
  await dialog.getByTestId('reminder-days').scrollIntoViewIfNeeded();
  await shot('m8-data');
  await section('appearance');
  await page.getByTestId('theme-solarized-light').click();
  await shot('m8-appearance-solarized');
  await close();
  await shot('m8-solarized');

  await page.keyboard.press('Control+,');
  await page.getByTestId('theme-tamandua-light').click();
  await close();
  await shot('m8-tamandua');

  for (const font of ['atkinson-hyperlegible-next', 'literata', 'merriweather', 'system']) {
    await page.keyboard.press('Control+,');
    await page.getByTestId(`font-${font}`).check();
    await close();
    await shot(`m8-font-${font}`);
  }
} finally {
  await browser.close();
}
