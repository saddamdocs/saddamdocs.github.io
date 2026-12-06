/**
 * The bright Tamanduá Light (Felipe, M10f gate round 2): picked in Settings, it colours the whole
 * interface, the sidebar light grey and the page close to white, and is kept after a reload. Its
 * screenshots for the gate: a note with callouts, tasks, links and code; the calendar; Settings.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test } from '@playwright/test';
import { TAMANDUA_LIGHT } from '../../src/lib/settings/themes.ts';
import { newFolder, newNote, startLocal, treeRow } from '../support/app.ts';
import { setText } from '../support/editor.ts';
import { gateShot } from '../support/look.ts';

/** A note with a little of everything the theme colours. */
const SAMPLE = [
  '# Weekend plan',
  '',
  'Plans for the **weekend**, with a [map](https://example.org) and ==the one thing== to bring.',
  '',
  '- [x] Book the cabin',
  '- [ ] Pack the `boots`',
  '',
  '> [!NOTE] Note',
  '> The road closes at six.',
  '',
  '> [!WARNING] Warning',
  '> No signal past the bridge.',
  '',
  '> [!QUOTE] Quote',
  '> Take only pictures.',
  '',
  '| Day | Walk |',
  '| --- | --- |',
  '| Sat | 12 km |',
  '',
  '```js',
  'function start(day) {',
  "  return 'Saturday' + day;",
  '}',
  '```',
].join('\n');

/** An `#RRGGBB` colour as CSS reports it. */
const rgb = (hex: string): string =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

test('Tamanduá Light colours the interface and stays after a reload', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await startLocal(page);
  await newFolder(page, 'Trips');
  await newNote(page, 'Field trip');
  await setText(page, SAMPLE, SAMPLE.indexOf('Plans for'));
  await page.keyboard.press('Control+Comma');
  const dialog = page.getByTestId('settings-dialog');
  await expect(dialog.getByTestId('theme-tamandua')).toContainText('Tamanduá Light');
  await expect(dialog.getByTestId('theme-solarized')).toContainText('Solarized Light');
  await dialog.getByTestId('theme-tamandua').click();
  await gateShot(page, 'm10f-theme-settings', 'shell');
  await dialog.getByRole('button', { name: 'Close' }).last().click();

  await treeRow(page, 'Field trip').click();
  await expect(page.getByTestId('sidebar')).toHaveCSS(
    'background-color',
    rgb(TAMANDUA_LIGHT.sidebar),
  );
  await expect(page.locator('.cm-editor')).toHaveCSS('background-color', rgb(TAMANDUA_LIGHT.paper));
  await expect(page.locator('.cm-lp-link').first()).toHaveCSS('color', rgb(TAMANDUA_LIGHT.link));
  await expect(page.locator('.cm-lp-checked').first()).toHaveCSS(
    'background-color',
    rgb(TAMANDUA_LIGHT.check),
  );
  await page.evaluate(() => document.fonts.ready);
  await gateShot(page, 'm10f-theme-note', 'shell');

  await page.getByTestId('calendar').click();
  await expect(page.getByTestId('calendar-view')).toBeVisible();
  await gateShot(page, 'm10f-theme-calendar', 'shell');

  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  await expect(page.getByTestId('sidebar')).toHaveCSS(
    'background-color',
    rgb(TAMANDUA_LIGHT.sidebar),
  );
});
