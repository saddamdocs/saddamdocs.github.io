/**
 * M10d UI tests of the sidebar and the tree (PLAN 4.22): the sidebar collapses to a
 * 36 px bar with the button and with Ctrl+\, comes back at its width, stays collapsed after a
 * reload, expands for Ctrl+Shift+F, and the keyboard reaches the bar's button. Tree rows are 13 px,
 * and a row's hover and selection highlight starts 4 px left of its chevron, with the gold bar and
 * the focus ring at that edge.
 *
 * With `SCREENSHOT_DIR` set, the tests also write the screenshots of the M10d gate there.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { newFolder, newNote, startLocal, treeRow } from '../support/app.ts';
import { gateShot } from '../support/look.ts';

/** The sidebar's width in px. */
async function sidebarWidth(page: Page): Promise<number> {
  return page.getByTestId('sidebar').evaluate((e) => e.getBoundingClientRect().width);
}

/** The stored workspace's `sidebarVisible`, or null before it is written. */
async function storedSidebarVisible(page: Page): Promise<boolean | null> {
  return page.evaluate(async () => {
    const open = indexedDB.open('tamandua-next');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(new Error('open failed'));
    });
    const get = db.transaction('workspace').objectStore('workspace').get('current');
    const record = await new Promise<{ value?: { sidebarVisible?: boolean } } | undefined>(
      (resolve) => (get.onsuccess = () => resolve(get.result as never)),
    );
    db.close();
    return record?.value?.sidebarVisible ?? null;
  });
}

/** Drags the sidebar's edge by some px. */
async function dragEdge(page: Page, by: number): Promise<void> {
  const handle = page.locator('.sidebar .resize');
  const box = await handle.boundingBox();
  const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
  const y = (box?.y ?? 0) + 200;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + by, y, { steps: 4 });
  await page.mouse.up();
}

test('the sidebar collapses to a bar and comes back at its width, also after a reload (PLAN 4.22)', async ({
  page,
}) => {
  await startLocal(page);
  await newNote(page, 'Note');
  await dragEdge(page, 312 - (await sidebarWidth(page)));
  await expect.poll(() => sidebarWidth(page)).toBe(312);
  await page.getByTestId('sidebar-collapse').click();
  await expect(page.getByTestId('sidebar')).toHaveCount(0);
  const bar = page.getByTestId('sidebar-bar');
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((e) => e.getBoundingClientRect().width)).toBe(36);
  await expect(page.getByTestId('sidebar-expand')).toHaveAttribute(
    'title',
    'Show sidebar (Ctrl+\\)',
  );
  await gateShot(page, 'm10d-sidebar-collapsed', 'shell');
  // Collapsed survives a reload; the width comes back on expanding. The workspace is written a
  // moment after a change (WORKSPACE_PROMPT_SAVE_MS): wait for it.
  await expect.poll(() => storedSidebarVisible(page)).toBe(false);
  await page.reload();
  await expect(page.getByTestId('sidebar-bar')).toBeVisible();
  await page.getByTestId('sidebar-expand').click();
  await expect.poll(() => sidebarWidth(page)).toBe(312);
  // Ctrl+\ both ways.
  await page.keyboard.press('Control+Backslash');
  await expect(page.getByTestId('sidebar-bar')).toBeVisible();
  await page.keyboard.press('Control+Backslash');
  await expect.poll(() => sidebarWidth(page)).toBe(312);
});

test('Ctrl+Shift+F expands the sidebar; the keyboard reaches the bar (PLAN 4.22)', async ({
  page,
}) => {
  await startLocal(page);
  await newNote(page, 'Note');
  // From the keyboard: Enter on the collapse button, then the bar's button has the focus.
  await page.getByTestId('sidebar-collapse').focus();
  await page.keyboard.press('Enter');
  const expand = page.getByTestId('sidebar-expand');
  await expect(expand).toBeFocused();
  // And it is in the Tab order.
  expect(await expand.evaluate((e) => (e as HTMLElement).tabIndex)).toBe(0);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('sidebar-collapse')).toBeFocused();
  // A collapsed sidebar opens for the search across all notes.
  await page.keyboard.press('Control+Backslash');
  await expect(page.getByTestId('sidebar-bar')).toBeVisible();
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+Shift+F');
  await expect(page.getByTestId('search-input')).toBeFocused();
  // New note and Settings work with it collapsed.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+Backslash');
  await page.keyboard.press('Control+Comma');
  await expect(page.getByTestId('settings-dialog')).toBeVisible();
  await expect(page.getByTestId('sidebar-bar')).toBeVisible();
});

/** Where a row's highlight starts and how its row is indented, in px from the tree's left. */
async function highlight(
  page: Page,
  name: string,
): Promise<{
  left: number;
  row: number;
  indent: number;
  bar: number;
  colour: string;
  font: string;
}> {
  return treeRow(page, name).evaluate((row) => {
    const tree = row.closest('[data-testid="tree"]')?.getBoundingClientRect().left ?? 0;
    const box = row.getBoundingClientRect();
    const after = getComputedStyle(row, '::after');
    const before = getComputedStyle(row, '::before');
    const chevron = row.querySelector('.chevron')?.getBoundingClientRect().left ?? 0;
    return {
      left: box.left - tree + parseFloat(after.left),
      row: box.left - tree,
      indent: chevron - tree,
      bar: before.content === 'none' ? -1 : box.left - tree + parseFloat(before.left),
      colour: after.backgroundColor,
      font: getComputedStyle(row).fontSize,
    };
  });
}

test('tree rows are smaller, and highlights start at the item indentation (PLAN 4.22)', async ({
  page,
}) => {
  await startLocal(page);
  await newFolder(page, 'Projects');
  await newFolder(page, 'Garden');
  await newNote(page, 'Tomatoes');
  const hover = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--hover').trim(),
  );
  const hoverRgb = await page.evaluate((c) => {
    const el = document.createElement('span');
    el.style.color = c;
    document.body.append(el);
    const rgb = getComputedStyle(el).color;
    el.remove();
    return rgb;
  }, hover);
  // The selected note, at depth 2.
  const selected = await highlight(page, 'Tomatoes');
  expect(selected.font).toBe('13px');
  expect(Math.abs(selected.left - (selected.indent - 4))).toBeLessThanOrEqual(1);
  expect(selected.colour).toBe(hoverRgb);
  expect(Math.abs(selected.bar - selected.left)).toBeLessThanOrEqual(1);
  // A hovered folder at depth 1 (not selected): no bar, the highlight from its indentation.
  await treeRow(page, 'Garden').hover();
  const hovered = await highlight(page, 'Garden');
  expect(Math.abs(hovered.left - (hovered.indent - 4))).toBeLessThanOrEqual(1);
  expect(hovered.colour).toBe(hoverRgb);
  expect(hovered.bar).toBe(-1);
  // A root row keeps the full width, as before: from the row's own left edge.
  await treeRow(page, 'Projects').hover();
  const root = await highlight(page, 'Projects');
  expect(root.left).toBe(root.row);
  // The keyboard's focus ring is drawn on the highlight, from the indentation too.
  await treeRow(page, 'Garden').focus();
  await page.keyboard.press('ArrowDown');
  const ring = await treeRow(page, 'Tomatoes').evaluate((row) => ({
    focused: row === document.activeElement,
    own: getComputedStyle(row).outlineStyle,
    highlight: getComputedStyle(row, '::after').outlineStyle,
  }));
  expect(ring).toEqual({ focused: true, own: 'none', highlight: 'solid' });
  await gateShot(page, 'm10d-tree', 'sidebar');
});
