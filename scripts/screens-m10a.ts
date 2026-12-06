/**
 * Takes the screenshot of the M10a gate (section 5 of addendum 1, now `docs/plan/addendum-1.md`): the colour swatches of
 * `docs/reference/addendum-1-swatches.html`. The file-opening probe's cards (5.3) were taken here
 * too until M10f replaced the probe with the real thing. Usage:
 * `node scripts/screens-m10a.ts <output folder>`.
 *
 * Talks to: Playwright's Chromium and the swatches page.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const [outDir] = process.argv.slice(2);
if (outDir === undefined) {
  console.error('Usage: node scripts/screens-m10a.ts <output folder>');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const SWATCHES = new URL('../docs/reference/addendum-1-swatches.html', import.meta.url).href;

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await context.newPage();
  await page.goto(SWATCHES);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('main').screenshot({ path: join(outDir, 'm10a-swatches.png') });
  console.log('wrote m10a-swatches.png');
} finally {
  await browser.close();
}
