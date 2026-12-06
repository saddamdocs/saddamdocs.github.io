/**
 * UI tests of the table of contents (Felipe, M10f gate): the button left of the Trash shows, in
 * place of the tree, the headings of the note in front, without `#`, each under the heading it
 * belongs to; a click puts the cursor on that heading; it follows typing and the tab in front; the
 * button again brings the tree back.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test } from '@playwright/test';
import { newNote, startLocal, treeRow } from '../support/app.ts';
import { selection, setText } from '../support/editor.ts';
import { gateShot } from '../support/look.ts';

const NOTE = [
  '# Trip',
  '',
  'Intro.',
  '',
  '## Before **leaving**',
  '',
  '### Papers',
  '',
  '```',
  '# not a heading',
  '```',
  '',
  '## On the road',
  '',
  '#### Deep',
  '',
  'Last line.',
].join('\n');

test('the table of contents lists the headings, indented, and goes to one', async ({ page }) => {
  await startLocal(page);
  await newNote(page, 'Plan');
  await setText(page, NOTE, 0);
  const button = page.getByTestId('outline-button');
  await expect(button).toHaveAttribute('title', 'Table of contents');
  // Left of the Trash.
  const order = await page
    .getByTestId('sidebar')
    .locator('.buttons > button')
    .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('data-testid')));
  expect(order.indexOf('outline-button')).toBe(order.indexOf('trash-button') - 1);

  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Contents', { exact: true })).toBeVisible();
  await expect(treeRow(page, 'Plan')).toHaveCount(0);
  const rows = page.getByTestId('outline').getByRole('button');
  await expect(rows).toHaveText(['Trip', 'Before leaving', 'Papers', 'On the road', 'Deep']);
  const pads = await rows.evaluateAll((list) =>
    list.map((b) => Number.parseFloat(getComputedStyle(b).paddingLeft)),
  );
  // One step per level of nesting; #### right under ## is one step in.
  expect(pads).toEqual([8, 24, 40, 24, 40]);
  // More room above a higher level (Felipe, M10f gate round 2).
  const gaps = await page
    .getByTestId('outline')
    .locator('li')
    .evaluateAll((items) => items.map((li) => Number.parseFloat(getComputedStyle(li).marginTop)));
  expect(gaps).toEqual([0, 2, 0, 2, 0]);
  // Compact rows, each highlight from its indentation (Felipe, round 3).
  expect(await rows.first().evaluate((b) => b.getBoundingClientRect().height)).toBe(22);
  const highlights = await rows.evaluateAll((list) =>
    list.map((b) => Number.parseFloat(getComputedStyle(b, '::after').left)),
  );
  expect(highlights).toEqual([0, 20, 36, 20, 36]);
  await gateShot(page, 'm10f-outline', 'shell');

  await rows.filter({ hasText: 'On the road' }).click();
  const cursor = NOTE.indexOf('## On the road') + '## On the road'.length;
  await expect.poll(() => selection(page)).toEqual({ anchor: cursor, head: cursor });
  await expect(page.locator('.cm-content').first()).toBeFocused();

  // It follows typing once typing pauses.
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\n\n## Back home');
  await expect(rows).toHaveText([
    'Trip',
    'Before leaving',
    'Papers',
    'On the road',
    'Deep',
    'Back home',
  ]);

  // Another note in front: its headings, or a word that it has none.
  await page.getByTestId('new-tab').click();
  await expect(page.getByTestId('outline')).toHaveText('This note has no headings.');
  await page.getByRole('tab', { name: /Plan/ }).click();
  await expect(rows).toHaveCount(6);
  await page.getByTestId('calendar').click();
  await expect(page.getByTestId('outline')).toHaveText('Open a note to see its headings here.');

  // The button again brings the tree back.
  await button.click();
  await expect(treeRow(page, 'Plan')).toBeVisible();
});
