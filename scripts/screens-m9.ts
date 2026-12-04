/**
 * Takes the screenshots of the M9 gate, for Felipe's comparison with his reference
 * (`docs/reference/whatweekisit.jpg`, PLAN 4.8): the Calendar tab on 11 November 2026, the day of
 * the reference, in both themes and in narrower panes; a week that spans two months; and the week
 * chip in the status bar. Same usage as `scripts/screens.ts`: a preview of the next build on port
 * 4173, then `node scripts/screens-m9.ts <output folder>`.
 *
 * Talks to: Playwright's Chromium and the preview server.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';

const [outDir, base = 'http://127.0.0.1:4173/'] = process.argv.slice(2);
if (outDir === undefined) {
  console.error('Usage: node scripts/screens-m9.ts <output folder> [base URL]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
try {
  /** A fresh page whose clock reads a Lisbon winter time (UTC). */
  const pageAt = async (time: string, width = 1400, height = 860): Promise<Page> => {
    const context = await browser.newContext({
      viewport: { width, height },
      timezoneId: 'Europe/Lisbon',
    });
    const page = await context.newPage();
    await page.clock.install({ time: new Date(`${time}Z`) });
    await page.goto(base);
    await page.getByRole('button', { name: 'Use only on this device for now' }).click();
    await page.getByTestId('new-note').click();
    await page.locator('input.rename').fill('Plans');
    await page.locator('input.rename').press('Enter');
    await page.locator('input.rename').waitFor({ state: 'detached' });
    return page;
  };
  const shot = async (page: Page, name: string): Promise<void> => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(outDir, `${name}.png`) });
    console.log(`wrote ${name}.png`);
  };

  // The reference's day: Wednesday 11 November 2026, week 46.
  const page = await pageAt('2026-11-11T10:00:00');
  await shot(page, 'm9-chip');
  await page.getByTestId('calendar').click();
  await shot(page, 'm9-calendar');
  await page.getByTestId('calendar-next').click();
  await shot(page, 'm9-calendar-2027');
  await page.getByTestId('calendar-today').click();
  await page.keyboard.press('Control+,');
  await page.getByTestId('theme-solarized-light').click();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).last().click();
  await shot(page, 'm9-calendar-solarized');
  await page.keyboard.press('Control+,');
  await page.getByTestId('theme-tamandua-light').click();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).last().click();
  // The Calendar beside a note, in the right pane.
  await page.getByRole('tab', { name: /Calendar/ }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Split right' }).click();
  await shot(page, 'm9-calendar-split');

  // A week across two months, on a narrower window.
  const narrow = await pageAt('2026-12-01T10:00:00', 1000, 860);
  await narrow.keyboard.press('Alt+KeyC');
  await narrow.locator('[data-month="11"]').scrollIntoViewIfNeeded();
  await shot(narrow, 'm9-calendar-narrow');
} finally {
  await browser.close();
}
