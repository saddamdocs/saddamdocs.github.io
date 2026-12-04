/**
 * Takes the screenshots of the M6 gate: tabs in one pane, the split view with a note in each pane,
 * a tab being dragged, the tab menu, and the quick switcher. Same usage as `scripts/screens.ts`:
 * a preview of the next build on port 4173, then `node scripts/screens-m6.ts <output folder>`.
 *
 * Talks to: Playwright's Chromium, the preview server, and `tests/fixtures/kitchen-sink/`.
 */

import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';

const [outDir, base = 'http://127.0.0.1:4173/'] = process.argv.slice(2);
if (outDir === undefined) {
  console.error('Usage: node scripts/screens-m6.ts <output folder> [base URL]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const NOTE = fileURLToPath(
  new URL('../tests/fixtures/kitchen-sink/Kitchen sink.md', import.meta.url),
);

/** Creates a note through the sidebar and types its name. */
async function newNote(page: Page, name: string, text: string): Promise<void> {
  await page.getByTestId('new-note').click();
  const input = page.locator('input.rename');
  await input.fill(name);
  await input.press('Enter');
  await page.locator('.cm-content').last().click();
  await page.keyboard.type(text);
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1400, height: 860 } });
  const page = await context.newPage();
  const shot = async (name: string): Promise<void> => {
    await page.waitForTimeout(400);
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

  await newNote(
    page,
    'Plano de ação',
    '# Plano de ação\n\n- Revisar o orçamento\nLigar para a Ana\n',
  );
  await newNote(page, 'Inbox', 'Things to sort out later.\n');
  await page
    .locator('[role="treeitem"]', { hasText: 'Kitchen sink' })
    .click({ modifiers: ['Control'] });
  await shot('m6-tabs');

  await page.getByTestId('split-button').click();
  await page.locator('[role="treeitem"]', { hasText: 'Plano de ação' }).click();
  await shot('m6-split');

  const tab = page.locator('[role="tab"]', { hasText: 'Inbox' });
  await tab.click({ button: 'right' });
  await shot('m6-tab-menu');
  await page.keyboard.press('Escape');

  await page.keyboard.press('Control+o');
  await page.getByTestId('switcher-input').fill('pa');
  await shot('m6-switcher');
  await page.getByTestId('switcher-input').fill('Ideias novas');
  await shot('m6-switcher-create');
} finally {
  await browser.close();
}
