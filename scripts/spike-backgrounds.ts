/**
 * Spike of PLAN-ADDENDUM-1 5.2 (scratch branch, never merged): selects text across a highlight,
 * inline code and a code block in the kitchen-sink note, in both themes, and screenshots it.
 * Usage: a preview of the next build on port 4173, then
 * `node scripts/spike-backgrounds.ts <output folder> <name prefix>`.
 *
 * Talks to: Playwright's Chromium, the preview server, and the kitchen-sink fixture.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';

const [outDir, prefix = 'spike', base = 'http://127.0.0.1:4173/'] = process.argv.slice(2);
if (outDir === undefined) process.exit(1);
mkdirSync(outDir, { recursive: true });
const KITCHEN_SINK = fileURLToPath(new URL('../tests/fixtures/kitchen-sink', import.meta.url));

/** Runs a function on the note's editor view. */
async function onView(page: Page, body: string): Promise<void> {
  await page.evaluate(
    `(() => { const view = document.querySelector('.cm-content').cmTile.root.view; ${body} })()`,
  );
}

/** Selects from the paragraph with the highlight into the middle of the code block. */
async function select(page: Page): Promise<void> {
  await onView(
    page,
    `const doc = view.state.doc.toString();
     const from = doc.indexOf('~~struck~~');
     const to = doc.indexOf('return');
     view.dispatch({ selection: { anchor: from, head: to + 6 } });
     view.focus();
     view.scrollDOM.scrollTop = view.lineBlockAt(doc.indexOf('Plain text')).top - 20;`,
  );
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1000 } });
  const page = await context.newPage();
  const shot = async (name: string): Promise<void> => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await page.addStyleTag({ content: '[data-testid="snackbar"] { display: none !important; }' });
    await page.screenshot({ path: join(outDir, `${prefix}-${name}.png`) });
    console.log(`wrote ${prefix}-${name}.png`);
  };
  await page.goto(base);
  await page.getByRole('button', { name: 'Use only on this device for now' }).click();
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-section-data').click();
  await page.getByTestId('import-folder').setInputFiles(KITCHEN_SINK);
  await page.getByTestId('import-summary').getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
  await page.locator('[data-testid="tree"] [role="treeitem"]', { hasText: 'Kitchen sink' }).click();
  await page.locator('.cm-content').waitFor();
  await select(page);
  await shot('tamandua');
  await onView(page, `view.dispatch({ selection: { anchor: 0 } });`);
  await page.getByTestId('settings').click();
  await page.getByTestId('theme-solarized-light').click();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
  await select(page);
  await shot('solarized');
} finally {
  await browser.close();
}
