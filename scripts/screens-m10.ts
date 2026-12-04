/**
 * Takes the screenshots of the M10 gate: the kitchen-sink note in live preview with its formulas
 * and coloured text drawn, in both themes; a formula KaTeX cannot read; the text-colour palette;
 * and the print view of the kitchen-sink note, as the PDF will show it. Same usage as
 * `scripts/screens.ts`: a preview of the next build on port 4173, then
 * `node scripts/screens-m10.ts <output folder>`.
 *
 * Talks to: Playwright's Chromium, the preview server, and the kitchen-sink fixture.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';

const [outDir, base = 'http://127.0.0.1:4173/'] = process.argv.slice(2);
if (outDir === undefined) {
  console.error('Usage: node scripts/screens-m10.ts <output folder> [base URL]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const KITCHEN_SINK = fileURLToPath(new URL('../tests/fixtures/kitchen-sink', import.meta.url));

/** Runs a function on the note's editor view, found through CodeMirror's `cmTile` property. */
async function onView(page: Page, body: string): Promise<void> {
  await page.evaluate(
    `(() => { const view = document.querySelector('.cm-content').cmTile.root.view; ${body} })()`,
  );
}

/** Scrolls the note so its first block formula sits near the top: lines off screen are not drawn. */
async function scrollToMath(page: Page): Promise<void> {
  await onView(
    page,
    `const at = view.state.doc.toString().indexOf('Inline math');
     view.scrollDOM.scrollTop = view.lineBlockAt(at).top - 40;`,
  );
  await page.locator('.cm-lp-math-block').first().waitFor();
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const shot = async (name: string): Promise<void> => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(outDir, `${name}.png`) });
    console.log(`wrote ${name}.png`);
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
  await onView(page, 'view.dispatch({ selection: { anchor: 0 } }); view.focus();');

  // The formulas and the coloured line, in the middle of the note.
  await scrollToMath(page);
  await shot('m10-1-math-color');

  // A formula KaTeX cannot read, and the palette over a selection.
  await onView(
    page,
    `const text = '\\nA broken formula $\\\\frac{1$ in red, and some words to colour.\\n';
     const end = view.state.doc.length;
     view.dispatch({ changes: { from: end, insert: text }, selection: { anchor: end + 1 } });
     view.scrollDOM.scrollTop = view.scrollDOM.scrollHeight;`,
  );
  await page.locator('.cm-lp-math-error').hover();
  await shot('m10-2-math-error');
  await onView(
    page,
    `const at = view.state.doc.toString().indexOf('some words');
     view.dispatch({ selection: { anchor: at, head: at + 10 } }); view.focus();`,
  );
  await page.keyboard.press('Alt+T');
  await page.getByTestId('color-palette').waitFor();
  await shot('m10-3-palette');
  await page.keyboard.press('Escape');

  // The print view: Ctrl+P builds the page; the dialog is replaced by a print-media screenshot,
  // and the PDF Chromium makes of it is written beside the screenshots.
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = 'yes';
    };
  });
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+P');
  await page.locator('body[data-printed="yes"]').waitFor({ state: 'attached' });
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 794, height: 1123 });
  await shot('m10-5-print');
  await page.pdf({ path: join(outDir, 'm10-kitchen-sink.pdf'), preferCSSPageSize: true });
  console.log('wrote m10-kitchen-sink.pdf');
  await page.emulateMedia({ media: 'screen' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.locator('.print-root').waitFor({ state: 'detached' });

  // Solarized Light.
  await page.getByTestId('settings').click();
  await page.getByTestId('theme-solarized-light').click();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
  await scrollToMath(page);
  await shot('m10-4-solarized');
} finally {
  await browser.close();
}
