/**
 * Takes the screenshots of the M11 gate (`docs/screenshots/m11/`): the two guide notes of a new
 * vault, Settings → About, Settings → Sync's "Move to a new key" before and after, and the other
 * device showing "Moved · new key needed" with its connect form. Needs the emulator build served on
 * port 4174 and the database emulator, as the UI tests do:
 *
 *   firebase emulators:exec --project demo-tamandua --only database \
 *     "sh -c 'npx vite preview --mode emulator --port 4174 --strictPort & sleep 3; \
 *      node scripts/screens-m11.ts docs/screenshots/m11'"
 *
 * The sync key it shows belongs to the emulator, never to a real database.
 *
 * Talks to: Playwright's Chromium, the preview server, the emulator.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { RULES, loadRules } from '../tests/support/emulator.ts';

const [outDir, base = 'http://127.0.0.1:4174/'] = process.argv.slice(2);
if (outDir === undefined) {
  console.error('Usage: node scripts/screens-m11.ts <output folder> [base URL]');
  process.exit(1);
}
const OUT: string = outDir;
mkdirSync(OUT, { recursive: true });
const PASSPHRASE = 'quatro palavras ao acaso para testar';

/** Saves a screenshot of the page once fonts are ready. */
async function shot(page: Page, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  // The snackbar ("ready to work offline") comes and goes with the service worker's timing.
  await page.addStyleTag({ path: 'tests/ui/no-snackbar.css' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  console.log(`wrote ${name}.png`);
}

/** Clicks a tree row by its name. */
async function openRow(page: Page, name: string): Promise<void> {
  await page.locator('[data-testid="tree"] [role="treeitem"]', { hasText: name }).first().click();
}

await loadRules('demo-tamandua-default-rtdb', RULES);
const browser = await chromium.launch();
try {
  // A: a new synced vault, with its guide notes.
  const a = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const pa = await a.newPage();
  await pa.goto(base);
  await pa.getByRole('button', { name: 'Start a new synced vault' }).click();
  await pa.getByTestId('passphrase').fill(PASSPHRASE);
  await pa.getByTestId('passphrase-again').fill(PASSPHRASE);
  await pa.getByTestId('device-name').fill('Fedora · Brave');
  await pa.getByTestId('sync-submit').click();
  const key = ((await pa.getByTestId('sync-key').textContent()) ?? '').replace(/\s/g, '');
  await pa.getByTestId('key-done').click();
  await pa.getByTestId('shell').waitFor();

  await openRow(pa, 'Tamanduá manual');
  await pa.locator('.cm-content').waitFor();
  await shot(pa, 'm11-guide-manual');
  await openRow(pa, 'Writing in Markdown');
  await pa.locator('.cm-content', { hasText: 'Tamanduá keeps every note' }).waitFor();
  // Scroll to the callouts through the editor view (`cmTile`, as screens-m10.ts): lines out of view
  // are not drawn, so they cannot be found in the page.
  // Twice: the first scroll draws the lines, so the second lands on measured heights.
  for (let i = 0; i < 2; i += 1) {
    await pa.evaluate(
      `(() => { const view = document.querySelector('.cm-content').cmTile.root.view;
        const at = view.state.doc.toString().indexOf('## Callouts');
        view.scrollDOM.scrollTop = view.lineBlockAt(at).top - 20; })()`,
    );
    await pa.waitForTimeout(300);
  }
  await pa.locator('.cm-lp-callout-title').first().waitFor();
  await shot(pa, 'm11-guide-writing-in-markdown');

  await pa.keyboard.press('Control+Comma');
  await pa.getByTestId('settings-section-about').click();
  await shot(pa, 'm11-settings-about');

  // B connects; then A moves to a new key.
  const b = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const pb = await b.newPage();
  await pb.goto(base);
  await pb.getByRole('button', { name: 'Connect to my vault' }).click();
  await pb.getByTestId('sync-key-input').fill(key);
  await pb.getByTestId('passphrase').fill(PASSPHRASE);
  await pb.getByTestId('device-name').fill('Windows · Brave');
  await pb.getByTestId('sync-submit').click();
  await pb.getByTestId('shell').waitFor();

  const dialog = pa.getByTestId('settings-dialog');
  await pa.getByTestId('settings-section-sync').click();
  await dialog.getByTestId('move-key').click();
  await dialog.getByTestId('passphrase').fill('outras quatro palavras para a chave nova');
  await dialog.getByTestId('passphrase-again').fill('outras quatro palavras para a chave nova');
  await dialog.getByTestId('sync-submit').scrollIntoViewIfNeeded();
  await shot(pa, 'm11-sync-move-to-new-key');
  await dialog.getByTestId('sync-submit').click();
  await dialog.getByTestId('move-status').waitFor({ timeout: 60_000 });
  await shot(pa, 'm11-sync-moved-done');

  await pb.getByTestId('sync-chip').filter({ hasText: 'Moved' }).waitFor({ timeout: 30_000 });
  await shot(pb, 'm11-other-device-moved-chip');
  await pb.keyboard.press('Control+Comma');
  await pb.getByTestId('settings-section-sync').click();
  await shot(pb, 'm11-other-device-moved-settings');
} finally {
  await browser.close();
}
