/**
 * M10c UI tests of callouts (PLAN 4.17, DECISIONS A1 item 5): a callout is a box with a
 * 4 px bar in its family's colour, a translucent tint, rounded corners and a bold title; its text
 * starts 0.75em from the bar; the box does not move when the cursor enters it and reveals
 * `> [!NOTE]`; a selection shows through the tint; a formula inside is drawn once, its source shown
 * only under the cursor; and the print page draws the same box.
 *
 * With `SCREENSHOT_DIR` set, the tests also write the screenshots of the M10c gate there.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { SOLARIZED_LIGHT, TAMANDUA_LIGHT } from '../../src/lib/settings/themes.ts';
import { newNote, startLocal } from '../support/app.ts';
import { coordsAt, nextFrames, setCursor, setText } from '../support/editor.ts';
import {
  applyThemeColours,
  channels,
  expectColour,
  gateShot,
  over,
  pixel,
} from '../support/look.ts';

const NOTE = [
  'Before.',
  '',
  '> [!NOTE] The title for the callout box',
  '> Callouts can have custom titles and **formatting**.',
  '> - and lists',
  '> - [ ] and tasks',
  '',
  '> [!warning]',
  '> A warning without a title.',
  '',
  '> [!quote] Someone said',
  '> Quoted text.',
  '',
  '> [!NOTE] Outer',
  '> Outer text.',
  '> > [!WARNING] Inner',
  '> > Inner text.',
  '',
  'After.',
].join('\n');

/** `rgb(…)` of a `#RRGGBB` colour, as computed styles give it. */
function rgb(hex: string): string {
  return `rgb(${channels(hex).join(', ')})`;
}

/** The box's rectangle. */
async function rect(page: Page, selector: string): Promise<DOMRect> {
  return page
    .locator(selector)
    .first()
    .evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
}

/** Opens a new note with the callouts, the cursor at its end. */
async function calloutNote(page: Page): Promise<void> {
  await startLocal(page);
  await newNote(page, 'Callouts');
  await page.locator('.cm-content').click();
  await setText(page, NOTE);
  await setCursor(page, NOTE.length);
  await nextFrames(page);
}

test('a callout is a box with a bar, a tint and a bold title in its colours (PLAN 4.17)', async ({
  page,
}) => {
  await calloutNote(page);
  const t = SOLARIZED_LIGHT;
  await expect(page.locator('.cm-lp-callout')).toHaveCount(5);
  const note = page.locator('.cm-lp-callout-note').first();
  await expect(note).toHaveCSS('border-left-width', '4px');
  await expect(note).toHaveCSS('border-left-color', rgb(t['callout-note-bar']));
  await expect(note).toHaveCSS('border-top-left-radius', '4px');
  // The tint, translucent: what is under it shows through.
  const tint = channels(t['callout-note-bg']);
  const alpha = parseInt(t['callout-note-bg'].slice(7, 9), 16) / 255;
  const background = await note.evaluate((e) => getComputedStyle(e).backgroundColor);
  const seen = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(background);
  expect(seen?.slice(1, 4).map(Number)).toEqual(tint);
  expect(Math.abs(Number(seen?.[4]) - alpha)).toBeLessThan(0.01);
  // Titles: the written one, and the type's name when none is written; bold, in the family colour.
  const title = page.locator('.cm-lp-callout-title-note').first();
  await expect(title).toHaveText('The title for the callout box');
  await expect(title).toHaveCSS('color', rgb(t['callout-note-title']));
  await expect(title).toHaveCSS('font-weight', '700');
  const warning = page.locator('.cm-lp-callout-title-warning').first();
  await expect(warning).toHaveText('Warning');
  await expect(warning).toHaveCSS('color', rgb(t['callout-warning-title']));
  await expect(page.locator('.cm-lp-callout-title-quote')).toHaveCSS(
    'color',
    rgb(t['callout-quote-title']),
  );
  // The markers are hidden off the cursor's line.
  await expect(page.locator('.cm-content')).not.toContainText('[!NOTE]');
  // The text starts 0.75em right of the bar.
  const box = await rect(page, '.cm-lp-callout-note');
  const body = await coordsAt(page, NOTE.indexOf('Callouts can'));
  const em = parseFloat(await note.evaluate((e) => getComputedStyle(e).fontSize));
  expect(Math.abs((body?.left ?? 0) - (box.left + 4) - 0.75 * em)).toBeLessThanOrEqual(1);
  // A callout inside a callout is a box inside the box.
  await expect(page.locator('.cm-lp-callout-note .cm-lp-callout-warning')).toHaveCount(1);
  await gateShot(page, 'm10c-callouts-solarized');
  await applyThemeColours(page, TAMANDUA_LIGHT);
  await expect(note).toHaveCSS('border-left-color', rgb(TAMANDUA_LIGHT['callout-note-bar']));
  await gateShot(page, 'm10c-callouts-tamandua');
});

test('the box stays put when the cursor reveals "> [!NOTE]" (PLAN 4.17; 4.2 rule 3)', async ({
  page,
}) => {
  await calloutNote(page);
  const boxes = async (): Promise<string> =>
    JSON.stringify(
      await page
        .locator('.cm-lp-callout')
        .evaluateAll((els) =>
          els.map((e) => [e.getBoundingClientRect().top, e.getBoundingClientRect().height]),
        ),
    );
  const before = await boxes();
  await setCursor(page, NOTE.indexOf('The title') + 3);
  await nextFrames(page);
  await expect(page.locator('.cm-lp-callout-marker')).toHaveText('> [!NOTE]');
  expect(await boxes()).toBe(before);
  await gateShot(page, 'm10c-callout-title-cursor');
  // In the body too: the quote markers show, the box does not move.
  await setCursor(page, NOTE.indexOf('Quoted text'));
  await nextFrames(page);
  expect(await boxes()).toBe(before);
});

test('a selection shows through the callout tint (PLAN 4.17, 4.9)', async ({ page }) => {
  await calloutNote(page);
  const from = NOTE.indexOf('A warning without');
  await setCursor(page, from, from + 'A warning without'.length);
  await page.locator('.cm-content').focus();
  await nextFrames(page);
  // The space after "A": selected text without ink.
  const space = await coordsAt(page, from + 1);
  const y = ((space?.top ?? 0) + (space?.bottom ?? 0)) / 2;
  const t = SOLARIZED_LIGHT;
  expectColour(
    await pixel(page, (space?.left ?? 0) + 2, y),
    over(t['callout-warning-bg'], t.selection),
    'selected text in a warning',
  );
  // Past the selection, the tint over the page.
  const end = await coordsAt(page, from + 'A warning without a title.'.length);
  expectColour(
    await pixel(page, (end?.left ?? 0) + 30, y),
    over(t['callout-warning-bg'], t.paper),
    'the tint',
  );
});

test('the print page draws the callouts as boxes, with their titles (PLAN 4.17)', async ({
  page,
}) => {
  await calloutNote(page);
  await page.evaluate(() => {
    const w = window as unknown as { printedCallouts: string[] | null };
    w.printedCallouts = null;
    window.print = () => {
      const root = document.querySelector('.print-root');
      w.printedCallouts = [...(root?.querySelectorAll('.callout') ?? [])].map((e) => {
        const style = getComputedStyle(e);
        const title = e.querySelector(':scope > .callout-title');
        const titleStyle = title === null ? null : getComputedStyle(title);
        return [
          e.className,
          style.borderLeftWidth,
          style.borderLeftColor,
          title?.textContent ?? '',
          titleStyle?.color ?? '',
          titleStyle?.fontWeight ?? '',
        ].join(' | ');
      });
    };
  });
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+p');
  await page.waitForFunction(
    () => (window as unknown as { printedCallouts: unknown }).printedCallouts !== null,
  );
  const t = SOLARIZED_LIGHT;
  expect(
    await page.evaluate(() => (window as unknown as { printedCallouts: string[] }).printedCallouts),
  ).toEqual([
    `callout callout-note | 4px | ${rgb(t['callout-note-bar'])} | The title for the callout box | ${rgb(t['callout-note-title'])} | 700`,
    `callout callout-warning | 4px | ${rgb(t['callout-warning-bar'])} | Warning | ${rgb(t['callout-warning-title'])} | 700`,
    `callout callout-quote | 4px | ${rgb(t['callout-quote-bar'])} | Someone said | ${rgb(t['callout-quote-title'])} | 700`,
    `callout callout-note | 4px | ${rgb(t['callout-note-bar'])} | Outer | ${rgb(t['callout-note-title'])} | 700`,
    `callout callout-warning | 4px | ${rgb(t['callout-warning-bar'])} | Inner | ${rgb(t['callout-warning-title'])} | 700`,
  ]);
});

test('a formula in a callout is drawn once, its source only under the cursor (Felipe, M10c gate)', async ({
  page,
}) => {
  await startLocal(page);
  await newNote(page, 'Callout formula');
  const text =
    '> [!NOTE] Chemistry\n> Burning hydrogen:\n>\n> $$\\ce{2H2 + O2 -> 2H2O}$$\n\nAfter.';
  await page.locator('.cm-content').click();
  await setText(page, text);
  await setCursor(page, text.length);
  const box = page.locator('.cm-lp-callout-note');
  await expect(box.locator('.cm-lp-math-block .katex-display')).toHaveCount(1);
  await expect(page.locator('.cm-content .cm-lp-math-source-line')).toHaveCount(0);
  // KaTeX's hidden MathML keeps the TeX, but not its delimiters: no source is on screen.
  await expect(page.locator('.cm-content')).not.toContainText('$$');
  // The cursor in the formula: its source shows, the formula stays drawn below, in the box.
  await setCursor(page, text.indexOf('O2'));
  await expect(page.locator('.cm-content .cm-lp-math-source-line')).toHaveText(
    '> $$\\ce{2H2 + O2 -> 2H2O}$$',
  );
  await expect(box.locator('.cm-lp-math-block .katex-display')).toHaveCount(1);
});
