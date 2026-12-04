/**
 * M9 UI tests for the calendar (PLAN 4.8; PLAN 7, M9 acceptance): the sidebar button, the week chip
 * and Alt+C open the Calendar tab on the current year; its layout (twelve months, their week rows,
 * the current week in gold in every month it touches, the year switcher and the year's facts); the
 * highlight and the chip move at local midnight and when the window regains focus; the chip's
 * setting; and the tab as a tab: restored after a reload, in either pane, never replaced by a note.
 *
 * The browser's clock is Playwright's, installed before the app starts, in Lisbon's time zone.
 * Time flows normally; `fastForward` jumps it, firing the timers on the way. Every moment is given
 * in UTC, which is Lisbon's time in November and December, so the test runner's own time zone
 * cannot move it.
 */

import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal, treeRow } from '../support/app.ts';

test.use({ timezoneId: 'Europe/Lisbon' });

/** A moment, as a Lisbon winter time ("2026-11-17T10:00:00"), which is UTC. */
function lisbon(time: string): Date {
  return new Date(`${time}Z`);
}

/** Starts the app with the browser's clock at a Lisbon winter time. */
async function startAt(page: Page, time: string): Promise<void> {
  await page.clock.install({ time: lisbon(time) });
  await startLocal(page);
}

/** The week numbers of a month's rows, in the Calendar tab. */
async function weeksOf(page: Page, month: number): Promise<string[]> {
  return page
    .locator(`[data-testid="calendar-month"][data-month="${String(month)}"] tbody th`)
    .allTextContents();
}

/** "month:week" for every highlighted row. */
async function highlighted(page: Page): Promise<string[]> {
  return page
    .locator('[data-testid="calendar-month"]')
    .evaluateAll((months) =>
      months.flatMap((m) =>
        [...m.querySelectorAll('tr[data-current]')].map(
          (row) => `${m.getAttribute('data-month') ?? ''}:${row.getAttribute('data-week') ?? ''}`,
        ),
      ),
    );
}

/** A CSS variable on the document root. */
async function rootVar(page: Page, name: string): Promise<string> {
  return page.evaluate(
    (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(),
    name,
  );
}

/** A colour variable as the browser computes it, for comparing with a computed style. */
async function colourOf(page: Page, name: string): Promise<string> {
  return page.evaluate((n) => {
    const probe = document.createElement('div');
    probe.style.color = `var(${n})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, name);
}

test('the sidebar button, the week chip and Alt+C open the Calendar on the current year', async ({
  page,
}) => {
  await startAt(page, '2026-11-17T10:00:00');
  await newNote(page, 'Plans');
  const calendar = page.getByTestId('calendar-view');
  const chip = page.getByTestId('week-chip');
  await expect(chip).toHaveText('WN 47');
  await expect(chip).toHaveAttribute('title', /^Week 47 of 2026\./);

  await page.getByTestId('calendar').click();
  await expect(calendar).toBeVisible();
  await expect(page.getByRole('tab', { name: /Calendar/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page).toHaveTitle(/^Calendar — /);
  await expect(page.getByTestId('calendar-summary')).toHaveText('Today is in week 47 of 2026.');
  await expect(page.getByTestId('calendar-year')).toHaveText('2026');
  // The status bar shows no note's path or save state for the Calendar.
  await expect(page.getByTestId('status-path')).toHaveCount(0);
  await expect(page.getByTestId('save-state')).toHaveCount(0);

  // Another year; the chip brings the current one back, in the same tab.
  await page.getByTestId('calendar-next').click();
  await expect(page.getByTestId('calendar-year')).toHaveText('2027');
  await treeRow(page, 'Plans').click();
  await expect(page.locator('.cm-content')).toBeVisible();
  await chip.click();
  await expect(page.getByTestId('calendar-year')).toHaveText('2026');
  await expect(page.getByRole('tab')).toHaveCount(2);

  // Alt+C from the editor, which types nothing and is cancelled.
  await page.getByRole('tab', { name: /Plans/ }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.press('Alt+KeyC');
  await expect(calendar).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(2);
  await page.getByRole('tab', { name: /Plans/ }).click();
  await expect(page.locator('.cm-content')).toHaveText('');
});

test('the layout: twelve months, their week rows, the facts and the year switcher', async ({
  page,
}) => {
  await startAt(page, '2026-11-17T10:00:00');
  await page.keyboard.press('Alt+KeyC');
  await expect(page.getByTestId('calendar-month')).toHaveCount(12);
  const months = await page.locator('[data-testid="calendar-month"] h3').allTextContents();
  expect(months[0]).toBe('January 2026');
  expect(months[11]).toBe('December 2026');
  await expect(page.locator('[data-month="1"] thead th').allTextContents()).resolves.toEqual([
    'WN',
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
    'Sun',
  ]);

  // The rows of PLAN 4.8 for 2026: January 01 to 05, August 31 to 36, December 49 to 53.
  expect(await weeksOf(page, 1)).toEqual(['01', '02', '03', '04', '05']);
  expect(await weeksOf(page, 8)).toEqual(['31', '32', '33', '34', '35', '36']);
  expect(await weeksOf(page, 12)).toEqual(['49', '50', '51', '52', '53']);
  // January's first row starts in December; those days are muted.
  const firstRow = page.locator('[data-month="1"] tbody tr').first();
  await expect(firstRow.locator('td')).toHaveText(['29', '30', '31', '1', '2', '3', '4']);
  await expect(firstRow.locator('td.other')).toHaveCount(3);
  // Felipe at the M9 gate: faint neighbouring days, striped rows, upright month names.
  await expect(firstRow.locator('td.other').first()).toHaveCSS(
    'color',
    await colourOf(page, '--text-faint'),
  );
  const band = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'color-mix(in srgb, var(--panel) 50%, var(--paper))';
    document.body.append(probe);
    const colour = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return colour;
  });
  await expect(page.locator('[data-month="1"] tbody tr').nth(1)).toHaveCSS(
    'background-color',
    band,
  );
  await expect(page.locator('[data-month="1"] h3')).toHaveCSS('font-style', 'normal');
  await expect(page.getByTestId('calendar-facts')).toHaveText(
    '2026 is not a leap year and has 53 weeks. It starts on a Thursday and ends on a Thursday.',
  );
  expect(await highlighted(page)).toEqual(['11:47']);

  // The theme's colours: a dark header row, the current week in gold with dark text.
  const header = page.locator('[data-month="11"] thead tr');
  const current = page.locator('[data-month="11"] tr[data-current]');
  await expect(header).toHaveCSS('background-color', await colourOf(page, '--dark'));
  await expect(header).toHaveCSS('color', await colourOf(page, '--on-dark'));
  await expect(current).toHaveCSS('background-color', await colourOf(page, '--accent'));
  await expect(current.locator('td').first()).toHaveCSS('color', await colourOf(page, '--dark'));
  await expect(page.getByTestId('calendar-year')).toHaveCSS(
    'color',
    await colourOf(page, '--accent-text'),
  );
  expect(await rootVar(page, '--accent')).not.toBe('');

  // 2027: February has exactly four rows; "Today" comes back to 2026.
  await expect(page.getByTestId('calendar-today')).toHaveCount(0);
  await page.getByTestId('calendar-next').click();
  expect(await weeksOf(page, 2)).toEqual(['05', '06', '07', '08']);
  expect(await weeksOf(page, 1)).toEqual(['53', '01', '02', '03', '04']);
  expect(await highlighted(page)).toEqual([]);
  await expect(page.getByTestId('calendar-facts')).toHaveText(
    '2027 is not a leap year and has 52 weeks. It starts on a Friday and ends on a Friday.',
  );
  await page.getByTestId('calendar-today').click();
  await expect(page.getByTestId('calendar-year')).toHaveText('2026');
  await page.getByTestId('calendar-previous').click();
  await expect(page.getByTestId('calendar-year')).toHaveText('2025');
  await expect(page.getByTestId('calendar-previous')).toHaveText('2024');
  await expect(page.getByTestId('calendar-next')).toHaveText('2026');
});

test('a week that spans two months is gold in both', async ({ page }) => {
  await startAt(page, '2026-12-01T09:00:00');
  await page.getByTestId('week-chip').click();
  await expect(page.getByTestId('calendar-summary')).toHaveText('Today is in week 49 of 2026.');
  expect(await highlighted(page)).toEqual(['11:49', '12:49']);
});

test('four month blocks a row on a wide pane, fewer as it narrows, never under 220 px', async ({
  page,
}) => {
  await startAt(page, '2026-11-17T10:00:00');
  await page.keyboard.press('Alt+KeyC');
  const columns = (): Promise<number> =>
    page
      .locator('.months')
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  const narrowest = (): Promise<number> =>
    page
      .getByTestId('calendar-month')
      .evaluateAll((els) => Math.min(...els.map((e) => e.getBoundingClientRect().width)));
  await page.setViewportSize({ width: 1600, height: 900 });
  expect(await columns()).toBe(4);
  for (const [width, expected] of [
    [1100, 3],
    [900, 2],
    [600, 1],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(columns).toBeLessThanOrEqual(expected);
    expect(await narrowest()).toBeGreaterThanOrEqual(220);
  }
});

test('the highlight and the chip move at midnight and when the window regains focus', async ({
  page,
}) => {
  // Sunday 22 November 2026, ten seconds before midnight: the last day of week 47.
  await startAt(page, '2026-11-22T23:59:50');
  await page.keyboard.press('Alt+KeyC');
  const chip = page.getByTestId('week-chip');
  await expect(chip).toHaveText('WN 47');
  expect(await highlighted(page)).toEqual(['11:47']);

  await page.clock.fastForward('00:15');
  await expect(chip).toHaveText('WN 48');
  await expect.poll(() => highlighted(page)).toEqual(['11:48']);
  await expect(page.getByTestId('calendar-summary')).toHaveText('Today is in week 48 of 2026.');

  // A computer that slept through midnights: the clock jumps, no timer fires, and the date is
  // read again when the window regains focus.
  await page.clock.setSystemTime(lisbon('2026-12-01T08:00:00'));
  await expect(chip).toHaveText('WN 48');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(chip).toHaveText('WN 49');
  await expect.poll(() => highlighted(page)).toEqual(['11:49', '12:49']);
});

test('the week chip can be turned off in Settings → Appearance', async ({ page }) => {
  await startAt(page, '2026-11-17T10:00:00');
  await expect(page.getByTestId('week-chip')).toBeVisible();
  // The gear opens Appearance, like Ctrl+, (M8 decision 1).
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('settings-section-appearance')).toHaveClass(/active/);
  await page.getByTestId('week-chip-setting').uncheck();
  await expect(page.getByTestId('week-chip')).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const open = indexedDB.open('tamandua-next');
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          open.onsuccess = () => resolve(open.result);
          open.onerror = () => reject(new Error('open failed'));
        });
        const get = db.transaction('texts').objectStore('texts').get('settings000000000000');
        const record = await new Promise<{ text: string } | undefined>((resolve) => {
          get.onsuccess = () => resolve(get.result as { text: string } | undefined);
        });
        db.close();
        return record === undefined
          ? null
          : (JSON.parse(record.text) as { weekChip?: boolean }).weekChip;
      }),
    )
    .toBe(false);
  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  await expect(page.getByTestId('week-chip')).toHaveCount(0);
  // The sidebar button and Alt+C still open the calendar.
  await page.keyboard.press('Alt+KeyC');
  await expect(page.getByTestId('calendar-view')).toBeVisible();
});

test('the Calendar tab: restored after a reload, in either pane, never replaced by a note', async ({
  page,
}) => {
  await startAt(page, '2026-11-17T10:00:00');
  await newNote(page, 'One');
  await newNote(page, 'Two');
  await page.getByTestId('calendar').click();

  // A note opened from the tree while the Calendar shows opens in a tab of its own.
  await treeRow(page, 'One').click();
  await expect(page.getByRole('tab')).toHaveCount(3);
  await expect(page.getByRole('tab', { name: /Calendar/ })).toHaveCount(1);
  // The tree keeps its selection while the Calendar shows.
  await page.getByRole('tab', { name: /Calendar/ }).click();
  await expect(treeRow(page, 'One')).toHaveAttribute('aria-selected', 'true');
  // Ctrl+E and Ctrl+F do nothing on the Calendar.
  await page.keyboard.press('Control+KeyE');
  await page.keyboard.press('Control+KeyF');
  await expect(page.getByTestId('find-bar')).toHaveCount(0);

  // Into the right pane, by its menu.
  await page.getByRole('tab', { name: /Calendar/ }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Split right' }).click();
  await expect(page.locator('[data-pane="1"] [data-testid="calendar-view"]')).toBeVisible();
  await expect(page.locator('[data-pane="0"] .cm-content')).toBeVisible();

  // The workspace saves a moment after a change (WORKSPACE_SAVE_DELAY_MS); wait for the split.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const open = indexedDB.open('tamandua-next');
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          open.onsuccess = () => resolve(open.result);
          open.onerror = () => reject(new Error('open failed'));
        });
        const get = db.transaction('workspace').objectStore('workspace').get('current');
        const record = await new Promise<{ value?: { panes?: unknown[] } } | undefined>(
          (resolve) => (get.onsuccess = () => resolve(get.result as never)),
        );
        db.close();
        return record?.value?.panes?.length ?? 0;
      }),
    )
    .toBe(2);
  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  await expect(page.locator('[data-pane="1"] [data-testid="calendar-view"]')).toBeVisible();
  await expect(page.locator('[data-pane="1"] [role="tab"]')).toHaveText(['Calendar']);

  // Closing it.
  await page.locator('[data-pane="1"]').getByRole('button', { name: 'Close Calendar' }).click();
  await expect(page.getByTestId('calendar-view')).toHaveCount(0);
  await expect(page.locator('[data-testid="pane"]')).toHaveCount(1);
});
