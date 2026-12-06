/**
 * M10d UI tests of many tabs (PLAN 4.6): with 25 notes open in a 900 px pane, tabs
 * shrink to their minimum and the row scrolls; the active tab's box always lies inside the row,
 * also while Alt+PageDown steps through all 25; the wheel scrolls the row; the "All tabs" list
 * activates a hidden tab; and closing tabs until all fit removes its button. The new-tab button and
 * the buttons at the right end never cover a tab.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { startLocal, typeName } from '../support/app.ts';
import { gateShot } from '../support/look.ts';

const COUNT = 25;

/** Whether the active tab lies wholly inside the row of tabs, and the new-tab button after it. */
async function activeInside(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const list = document.querySelector('[role="tablist"]');
    const tab = list?.querySelector('[role="tab"][aria-selected="true"]');
    const add = document.querySelector('[data-testid="new-tab"]');
    if (list == null || tab == null || add == null) return false;
    const row = list.getBoundingClientRect();
    const box = tab.getBoundingClientRect();
    return (
      box.left >= row.left - 0.5 &&
      box.right <= row.right + 0.5 &&
      add.getBoundingClientRect().left >= row.right - 0.5
    );
  });
}

/** The name on the active tab. */
async function activeName(page: Page): Promise<string> {
  return page.locator('[role="tab"][aria-selected="true"] .label').innerText();
}

/** Opens 25 notes, each in a new tab, in a pane 900 px wide. */
async function manyTabs(page: Page): Promise<void> {
  // A collapsed sidebar is a 36 px bar: the pane gets the rest.
  await page.setViewportSize({ width: 936, height: 700 });
  await startLocal(page);
  for (let i = 1; i <= COUNT; i += 1) {
    await page.getByTestId('new-tab').click();
    await typeName(page, `Note number ${String(i)}`);
  }
  await page.keyboard.press('Control+Backslash');
  await expect(page.getByTestId('sidebar-bar')).toBeVisible();
  const pane = await page.getByTestId('pane').evaluate((e) => e.getBoundingClientRect().width);
  expect(Math.abs(pane - 900)).toBeLessThanOrEqual(1);
}

test('the active tab stays visible among 25, also stepping with Alt+PageDown (PLAN 4.6)', async ({
  page,
}) => {
  await manyTabs(page);
  await expect(page.getByRole('tab')).toHaveCount(COUNT);
  // Tabs shrank to their minimum before the row scrolled.
  const widths = await page
    .getByRole('tab')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  for (const width of widths) expect(width).toBeCloseTo(96, 0);
  expect(await activeName(page)).toBe(`Note number ${String(COUNT)}`);
  expect(await activeInside(page)).toBe(true);
  await gateShot(page, 'm10d-tabs', 'tabbar');
  await page.locator('.cm-content').click();
  for (let i = 1; i <= COUNT; i += 1) {
    await page.keyboard.press('Alt+PageDown');
    await expect.poll(() => activeName(page)).toBe(`Note number ${String(i)}`);
    await expect.poll(() => activeInside(page)).toBe(true);
  }
});

test('the wheel scrolls the row, and "All tabs" activates a hidden tab (PLAN 4.6)', async ({
  page,
}) => {
  await manyTabs(page);
  const row = page.getByRole('tablist');
  const box = await row.boundingBox();
  await page.mouse.move((box?.x ?? 0) + 200, (box?.y ?? 0) + 20);
  const before = await row.evaluate((e) => e.scrollLeft);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => row.evaluate((e) => e.scrollLeft)).toBeLessThan(before);
  // The first tab is out of sight at the end of the row; "All tabs" reaches it.
  await page.mouse.wheel(0, 5000);
  await page.getByTestId('all-tabs').click();
  const list = page.getByTestId('context-menu');
  await expect(list.getByRole('menuitemradio')).toHaveCount(COUNT);
  // The tick and the name are separate elements of the entry (M10e's ContextMenu).
  await expect(list.getByRole('menuitemradio', { checked: true })).toHaveText(
    new RegExp(`^✓\\s*Note number ${String(COUNT)}\\s*$`),
  );
  // Up and Down move, Enter chooses.
  await expect(list.getByRole('menuitemradio', { checked: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(list.getByRole('menuitemradio').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => activeName(page)).toBe('Note number 1');
  await expect.poll(() => activeInside(page)).toBe(true);
});

test('closing tabs until all fit removes "All tabs" (PLAN 4.6)', async ({ page }) => {
  await manyTabs(page);
  await expect(page.getByTestId('all-tabs')).toBeVisible();
  await page.locator('.cm-content').click();
  for (let open = COUNT; open > 5; open -= 1) {
    await page.keyboard.press('Alt+W');
    await expect(page.getByRole('tab')).toHaveCount(open - 1);
    await expect.poll(() => activeInside(page)).toBe(true);
  }
  await expect(page.getByTestId('all-tabs')).toHaveCount(0);
});
