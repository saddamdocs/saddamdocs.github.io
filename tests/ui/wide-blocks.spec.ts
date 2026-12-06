/**
 * M10c UI tests of wide tables and formulas (PLAN 4.19): in a 750 px column, a 12-column
 * table and a 400-character formula each scroll sideways in their own box while the note never
 * does; a shadow marks the side with hidden columns; Shift+wheel and a sideways swipe scroll the
 * box; the position is kept while the table is unchanged, even after the cursor showed its source;
 * the source wraps as before; and the printed page shows every column.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal } from '../support/app.ts';
import { nextFrames, setCursor, setText } from '../support/editor.ts';
import { gateShot } from '../support/look.ts';

const COLUMNS = Array.from({ length: 12 }, (_, i) => `Column ${String(i + 1)}`);
const TABLE = [
  `| ${COLUMNS.join(' | ')} |`,
  `|${COLUMNS.map(() => '---').join('|')}|`,
  `| ${COLUMNS.map((_, i) => `value ${String(i + 1)} longer text`).join(' | ')} |`,
].join('\n');
/** A valid formula of exactly 400 characters: whole terms, then letters to make up the length. */
const TEX = ((): string => {
  let tex = 'x_{0}^2';
  for (let i = 1; ; i += 1) {
    const next = `${tex} + x_{${String(i)}}^2`;
    if (next.length > 396) break;
    tex = next;
  }
  return `${tex} + `.padEnd(400, 'y');
})();
const NOTE = `Before.\n\n${TABLE}\n\n$$${TEX}$$\n\nAfter.`;

/** Scroll and client widths of an element. */
async function widths(page: Page, selector: string): Promise<{ scroll: number; client: number }> {
  return page
    .locator(selector)
    .first()
    .evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }));
}

/** The table's box. */
const TABLE_BOX = '.cm-lp-table-wrap';
/** The formula's box. */
const MATH_BOX = '.cm-lp-math-block';

/** Opens the note in a 750 px column, the cursor at its end, KaTeX drawn. */
async function wideNote(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1100, height: 900 });
  await startLocal(page);
  await newNote(page, 'Wide');
  await page.locator('.cm-content').click();
  await setText(page, NOTE);
  await setCursor(page, NOTE.length);
  await expect(page.locator(`${MATH_BOX} .katex-display`)).toBeVisible();
  await nextFrames(page);
  expect(
    await page.locator('.cm-content').evaluate((e) => e.getBoundingClientRect().width),
  ).toBeCloseTo(750, 0);
}

test('a wide table and a wide formula scroll in their own boxes, not the note (PLAN 4.19)', async ({
  page,
}) => {
  await wideNote(page);
  expect(TEX).toHaveLength(400);
  const note = await widths(page, '.cm-scroller');
  expect(note.scroll).toBeLessThanOrEqual(note.client);
  for (const box of [TABLE_BOX, MATH_BOX]) {
    const w = await widths(page, box);
    expect(w.scroll, box).toBeGreaterThan(w.client);
  }
  // Columns are hidden on the right: the shadow is there, not on the left.
  const frame = page.locator('.cm-lp-scroll-frame', { has: page.locator(TABLE_BOX) });
  await expect(frame).toHaveClass(/cm-lp-more-right/);
  await expect(frame).not.toHaveClass(/cm-lp-more-left/);
  await gateShot(page, 'm10c-wide');
  // Scrolled to the end, the last column shows in the box, and the shadow is on the left.
  await page.locator(TABLE_BOX).evaluate((e) => {
    e.scrollLeft = e.scrollWidth;
  });
  await expect(frame).toHaveClass(/cm-lp-more-left/);
  await expect(frame).not.toHaveClass(/cm-lp-more-right/);
  const box = await page.locator(TABLE_BOX).boundingBox();
  const last = await page.locator(`${TABLE_BOX} th`).last().boundingBox();
  expect((last?.x ?? 0) + (last?.width ?? 0)).toBeLessThanOrEqual(
    (box?.x ?? 0) + (box?.width ?? 0) + 1,
  );
  expect(last?.x ?? 0).toBeGreaterThanOrEqual(box?.x ?? 0);
  await gateShot(page, 'm10c-wide-scrolled');
});

test('Shift+wheel and a sideways swipe scroll the box (PLAN 4.19)', async ({ page }) => {
  await wideNote(page);
  const box = await page.locator(TABLE_BOX).boundingBox();
  await page.mouse.move((box?.x ?? 0) + 100, (box?.y ?? 0) + 40);
  await page.keyboard.down('Shift');
  await page.mouse.wheel(0, 120);
  await page.keyboard.up('Shift');
  await expect.poll(() => page.locator(TABLE_BOX).evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
  const after = await page.locator(TABLE_BOX).evaluate((e) => e.scrollLeft);
  await page.mouse.wheel(80, 0);
  await expect
    .poll(() => page.locator(TABLE_BOX).evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(after);
  // The note itself did not move sideways.
  expect(await page.locator('.cm-scroller').evaluate((e) => e.scrollLeft)).toBe(0);
});

test('the position is kept while the table is unchanged, edited or not (PLAN 4.19)', async ({
  page,
}) => {
  await wideNote(page);
  const scrollLeft = (): Promise<number> => page.locator(TABLE_BOX).evaluate((e) => e.scrollLeft);
  await page.locator(TABLE_BOX).evaluate((e) => {
    e.scrollLeft = 150;
  });
  // The cursor moves elsewhere: the same box, the same place.
  await setCursor(page, 3);
  await nextFrames(page);
  expect(await scrollLeft()).toBe(150);
  // Into the table (M10e gate): it stays drawn, its cell edited in place; the note does not
  // scroll sideways.
  await setCursor(page, NOTE.indexOf('Column 3'));
  await expect(page.locator('.cm-lp-cell-editing')).toHaveCount(1);
  await expect(page.locator(TABLE_BOX)).toBeVisible();
  const note = await widths(page, '.cm-scroller');
  expect(note.scroll).toBeLessThanOrEqual(note.client);
  // Out again: the table is where it was left.
  await setCursor(page, NOTE.length);
  await expect(page.locator(TABLE_BOX)).toBeVisible();
  await expect.poll(scrollLeft).toBe(150);
});

test('the printed page shows every column of a wide table (PLAN 4.19)', async ({ page }) => {
  await wideNote(page);
  await page.evaluate(() => {
    const w = window as unknown as { printedTable: number[] | null };
    w.printedTable = null;
    window.print = () => {
      const root = document.querySelector('.print-root');
      const table = root?.querySelector('table');
      const rootBox = root?.getBoundingClientRect();
      w.printedTable = [
        rootBox?.right ?? 0,
        table?.getBoundingClientRect().right ?? Infinity,
        ...[...(table?.querySelectorAll('th, td') ?? [])].map(
          (c) => c.getBoundingClientRect().right,
        ),
        table?.querySelectorAll('th').length ?? 0,
      ];
    };
  });
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+p');
  await page.waitForFunction(
    () => (window as unknown as { printedTable: unknown }).printedTable !== null,
  );
  const [rootRight = 0, ...rest] = await page.evaluate(
    () => (window as unknown as { printedTable: number[] }).printedTable,
  );
  const headers = rest.pop();
  expect(headers).toBe(12);
  for (const right of rest) expect(right).toBeLessThanOrEqual(rootRight + 0.5);
});
