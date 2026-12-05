/**
 * M10b UI tests of the editor's look (PLAN-ADDENDUM-1 section 6):
 *
 * - 6.1: a selection shows inside a code block, inline code and a highlight, in both themes. The
 *   case of `docs/reference/highlighted_block_code.png`: before M10b the block's opaque background
 *   was painted over the selection, so the pixels stayed the panel's colour.
 * - 6.2: list items start 1em further right than before, and a checkbox's text starts 0.35em
 *   after it, at 16 px and 24 px, also inside a quote.
 * - 6.3: checked tasks in `--text-done`, bold and links included, nested items in their own
 *   colour; "Strike through checked items" in Settings → Editor, in the editor and in print.
 *
 * - M10b gate (Felipe): a selection covers each line's text, not the width of the column; rows and
 *   lines still meet without gaps (`editor/selection.ts`).
 *
 * With `SCREENSHOT_DIR` set, the tests also write the screenshots of the M10b gate there.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { SOLARIZED_LIGHT, TAMANDUA_LIGHT, type Theme } from '../../src/lib/settings/themes.ts';
import { newNote, startLocal } from '../support/app.ts';
import { coordsAt, nextFrames, setCursor, setText } from '../support/editor.ts';

/** Writes a screenshot of the note's text for the gate, when `SCREENSHOT_DIR` is set. */
async function gateShot(page: Page, name: string): Promise<void> {
  const dir = process.env.SCREENSHOT_DIR;
  if (dir === undefined) return;
  await page.evaluate(() => document.fonts.ready);
  await nextFrames(page);
  // The snackbar ("ready to work offline") comes and goes with the service worker's timing.
  await page.locator('.cm-content').screenshot({
    path: `${dir}/${name}.png`,
    style: '[data-testid="snackbar"] { display: none !important; }',
  });
}

/** A colour as its three channels. */
function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

/** A `#RRGGBBAA` colour painted over an opaque one, as channels. */
function over(top: string, under: string): number[] {
  const alpha = parseInt(top.slice(7, 9), 16) / 255;
  const below = channels(under);
  return channels(top).map((c, i) => Math.round(c * alpha + (below[i] ?? 0) * (1 - alpha)));
}

/** The colour of one screen pixel, as channels. */
async function pixel(page: Page, x: number, y: number): Promise<number[]> {
  const png = await page.screenshot({
    clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 },
  });
  return page.evaluate(
    async (bytes) => {
      // From the bytes, not a data: address, which the app's content security policy refuses.
      const bitmap = await createImageBitmap(
        new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
      );
      const canvas = new OffscreenCanvas(1, 1);
      const context = canvas.getContext('2d');
      context?.drawImage(bitmap, 0, 0);
      return [...(context?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3);
    },
    [...png],
  );
}

/** Expects two colours to match within `tolerance` per channel. */
function expectColour(seen: number[], want: number[], what: string, tolerance = 3): void {
  for (const [i, c] of seen.entries())
    expect(
      Math.abs(c - (want[i] ?? 0)),
      `${what}: ${JSON.stringify(seen)} vs ${JSON.stringify(want)}`,
    ).toBeLessThanOrEqual(tolerance);
}

/** Applies a theme's colours to the page, as `settings/apply.ts` does. */
async function applyThemeColours(page: Page, theme: Theme): Promise<void> {
  await page.evaluate((values) => {
    for (const [name, value] of Object.entries(values))
      document.documentElement.style.setProperty(`--${name}`, value);
  }, theme);
}

/** Opens a new note in a fresh vault, with the editor focused. */
async function freshNote(page: Page, name = 'Look'): Promise<void> {
  await startLocal(page);
  await newNote(page, name);
  await page.locator('.cm-content').click();
}

/** Steps the font size with Alt+= or Alt+- until the editor's text is `px` pixels. */
async function fontSize(page: Page, px: number): Promise<void> {
  const current = async (): Promise<number> =>
    parseFloat(await page.locator('.cm-editor').evaluate((e) => getComputedStyle(e).fontSize));
  for (let n = 0; n < 40 && (await current()) !== px; n += 1)
    await page.keyboard.press((await current()) < px ? 'Alt+Equal' : 'Alt+Minus');
  expect(await current()).toBe(px);
  await nextFrames(page);
}

const SELECTION_NOTE = [
  'Before `inline code` and ==a highlight== here.',
  '',
  '```',
  'const a = 1;',
  'const b = 2;',
  'const c = 3;',
  '```',
  '',
  'After.',
].join('\n');

for (const [name, theme] of [
  ['Tamanduá Light', TAMANDUA_LIGHT],
  ['Solarized Light', SOLARIZED_LIGHT],
] as const) {
  test(`a selection shows in a code block, inline code and a highlight in ${name} (6.1)`, async ({
    page,
  }) => {
    await freshNote(page);
    await applyThemeColours(page, theme);
    await setText(page, SELECTION_NOTE);
    // Nothing selected: the backgrounds look as they always did.
    await setCursor(page, SELECTION_NOTE.length);
    const middle = SELECTION_NOTE.indexOf('const b');
    const line = await coordsAt(page, middle);
    const code = page.locator('.cm-lp-code').first();
    const mark = page.locator('.cm-lp-highlight').first();
    const box = async (l: typeof code) =>
      (await l.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
    // A point of the code block's line far right of its text, and the top-left corner of each span.
    const blockPoint = {
      x: (line?.left ?? 0) + 300,
      y: ((line?.top ?? 0) + (line?.bottom ?? 0)) / 2,
    };
    const codeBox = await box(code);
    const markBox = await box(mark);
    expectColour(await pixel(page, blockPoint.x, blockPoint.y), channels(theme.panel), 'block');
    expectColour(await pixel(page, codeBox.x + 1, codeBox.y + 1), channels(theme.panel), 'code');
    expectColour(
      await pixel(page, markBox.x + 1, markBox.y + 1),
      channels(theme.highlight),
      'mark',
    );

    // Selected from the paragraph into the middle of the block: the selection shows through.
    await setCursor(page, 0, SELECTION_NOTE.indexOf('const c'));
    await page.locator('.cm-content').focus();
    await nextFrames(page);
    const codeAfter = await box(code);
    const markAfter = await box(mark);
    // The space in "const b": selected text, without ink (the selection covers the text only,
    // M10b gate, so the point must be inside it).
    const space = await coordsAt(page, middle + 'const'.length);
    expectColour(
      await pixel(page, (space?.left ?? 0) + 2, ((space?.top ?? 0) + (space?.bottom ?? 0)) / 2),
      over(theme['panel-note'], theme.selection),
      'selected block',
    );
    expectColour(
      await pixel(page, codeAfter.x + 1, codeAfter.y + 1),
      over(theme['panel-note'], theme.selection),
      'selected inline code',
    );
    expectColour(
      await pixel(page, markAfter.x + 1, markAfter.y + 1),
      over(theme['highlight-note'], theme.selection),
      'selected highlight',
    );
    await gateShot(page, `m10b-selection-${name === 'Tamanduá Light' ? 'tamandua' : 'solarized'}`);
  });
}

test('list items start 1em further right, and checkbox text 0.35em after the box (6.2)', async ({
  page,
}) => {
  await freshNote(page);
  const text = [
    'Paragraph',
    '- bullet',
    '1. number',
    '- [ ] task',
    '\t- nested',
    '> Quoted',
    '> - quoted bullet',
    'end',
  ].join('\n');
  await setText(page, text);
  await setCursor(page, text.length);
  for (const px of [16, 24]) {
    await fontSize(page, px);
    const left = async (s: string): Promise<number> =>
      (await coordsAt(page, text.indexOf(s)))?.left ?? 0;
    const em = px;
    const para = await left('Paragraph');
    // Before M10b: 2 columns of the code font (1.2em) for "- ", 3 (1.8em) for "1. ".
    expect(
      Math.abs((await left('bullet')) - para - 2.2 * em),
      `bullet at ${String(px)}`,
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs((await left('number')) - para - 2.8 * em),
      `number at ${String(px)}`,
    ).toBeLessThanOrEqual(1);
    // A nested item: one more tab (4 columns, 2.4em) than its parent's text start minus "- ".
    expect(
      Math.abs((await left('nested')) - para - (2.2 + 2.4) * em),
      `nested at ${String(px)}`,
    ).toBeLessThanOrEqual(1);
    // The checkbox stands where a bullet's box would, and its text starts 0.35em after it.
    const checkbox = (await page.locator('.cm-lp-checkbox').boundingBox()) ?? { x: 0, width: 0 };
    const bulletBox = (await page.locator('.cm-lp-bullet').first().boundingBox()) ?? { x: 0 };
    expect(Math.abs(checkbox.x - bulletBox.x), `checkbox at ${String(px)}`).toBeLessThanOrEqual(1);
    expect(
      Math.abs((await left('task')) - (checkbox.x + checkbox.width) - 0.35 * em),
      `gap at ${String(px)}`,
    ).toBeLessThanOrEqual(1);
    // Inside a quote, measured from the quote's text.
    expect(
      Math.abs((await left('quoted bullet')) - (await left('Quoted')) - 2.2 * em),
      `quote at ${String(px)}`,
    ).toBeLessThanOrEqual(1);
    await gateShot(page, `m10b-lists-${String(px)}px`);
  }
});

test('checked items are lighter, and "Strike through checked items" strikes them (6.3)', async ({
  page,
}) => {
  await freshNote(page);
  const text =
    '- [x] done **bold** and [link](https://e.org)\n\t- [ ] open under it\n- [ ] open\nend';
  await setText(page, text);
  await setCursor(page, text.length);
  const done = page.locator('.cm-lp-task-done').first();
  const doneColour = `rgb(${channels(TAMANDUA_LIGHT['text-done']).join(', ')})`;
  await expect(done).toHaveCSS('color', doneColour);
  await expect(done.locator('.cm-lp-strong')).toHaveCSS('color', doneColour);
  await expect(done.locator('.cm-lp-link')).toHaveCSS('color', doneColour);
  await expect(done).toHaveCSS('text-decoration-line', 'none');
  // The unchecked item under it keeps the text colour.
  const open = page.locator('.cm-line', { hasText: 'open under it' });
  await expect(open).toHaveCSS('color', `rgb(${channels(TAMANDUA_LIGHT.text).join(', ')})`);
  await expect(page.locator('.cm-lp-task-done')).toHaveCount(1);
  await gateShot(page, 'm10b-checked');

  await page.keyboard.press('Control+Comma');
  await page.getByTestId('settings-section-editor').click();
  await page.getByTestId('strike-checked').check();
  await expect(done).toHaveCSS('text-decoration-line', 'line-through');
  await expect(open).toHaveCSS('text-decoration-line', 'none');
  if (process.env.SCREENSHOT_DIR !== undefined)
    await page.getByTestId('settings-dialog').screenshot({
      path: `${process.env.SCREENSHOT_DIR}/m10b-settings-editor.png`,
    });
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).last().click();

  // Print: the same, in the print page (the dialog itself is stubbed).
  await page.evaluate(() => {
    const w = window as unknown as { printedDone: string[] | null };
    w.printedDone = null;
    window.print = () => {
      const root = document.querySelector('.print-root');
      w.printedDone = [...(root?.querySelectorAll('.task-text') ?? [])].map((e) => {
        const style = getComputedStyle(e);
        return `${e.classList.contains('done') ? 'done' : 'open'} ${style.color} ${style.textDecorationLine}`;
      });
    };
  });
  await gateShot(page, 'm10b-checked-struck');
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+p');
  await page.waitForFunction(
    () => (window as unknown as { printedDone: unknown }).printedDone !== null,
  );
  const printed = await page.evaluate(
    () => (window as unknown as { printedDone: string[] }).printedDone,
  );
  expect(printed).toEqual([
    `done ${doneColour} line-through`,
    `open rgb(${channels(TAMANDUA_LIGHT.text).join(', ')}) none`,
    `open rgb(${channels(TAMANDUA_LIGHT.text).join(', ')}) none`,
  ]);
});

const ROWS_NOTE = [
  'A short line.',
  'A paragraph long enough to wrap onto a second row in the column, so that its rows show how the selection follows the text of each row and not the edge of the column.',
  '',
  '- an item',
  '- [ ] a task',
  '',
  '| A | B |',
  '|---|---|',
  '| 1 | 2 |',
  '',
  'Last.',
].join('\n');

test("a selection covers each line's text, not the width of the column (M10b gate)", async ({
  page,
}) => {
  await freshNote(page);
  await setText(page, ROWS_NOTE);
  await setCursor(page, 0, ROWS_NOTE.length);
  await page.locator('.cm-content').focus();
  await nextFrames(page);
  // CodeMirror's own selection layer, the full-width one, is hidden; its cursor layer stays.
  expect(
    await page.locator('.cm-selectionLayer').evaluate((e) => getComputedStyle(e).display),
  ).toBe('none');
  const markers = await page
    .locator('.cm-textSelectionLayer .cm-selectionBackground')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
  // The text of each line, row by row, as the browser lays it out.
  const lines = await page.locator('.cm-content > .cm-line').evaluateAll((els) =>
    els.map((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      const box = line.getBoundingClientRect();
      return {
        top: box.top,
        bottom: box.bottom,
        left: Math.min(...rects.map((r) => r.left)),
        right: Math.max(...rects.map((r) => r.right)),
        empty: rects.length === 0,
        em: parseFloat(getComputedStyle(line).fontSize),
      };
    }),
  );
  // Every line has its selection, and none reaches further right than its text and a line break.
  for (const [i, line] of lines.entries()) {
    const own = markers.filter((m) => m.top >= line.top - 0.5 && m.bottom <= line.bottom + 0.5);
    expect(own.length, `line ${String(i)}`).toBeGreaterThan(0);
    for (const m of own) {
      if (line.empty) expect(m.width, `empty line ${String(i)}`).toBeLessThan(line.em * 0.5);
      else expect(m.right, `line ${String(i)}`).toBeLessThanOrEqual(line.right + line.em * 0.31);
    }
  }
  // The wrapped paragraph: two rows, each as wide as its own text, meeting without a gap.
  const paragraph = lines[1];
  const rows = markers.filter(
    (m) =>
      paragraph !== undefined && m.top >= paragraph.top - 0.5 && m.bottom <= paragraph.bottom + 0.5,
  );
  expect(rows).toHaveLength(2);
  expect(Math.abs((rows[0]?.bottom ?? 0) - (rows[1]?.top ?? 0))).toBeLessThan(0.5);
  // Consecutive lines' selections meet too, as in a native selection.
  const sorted = [...markers].sort((a, b) => a.top - b.top);
  for (let i = 1; i < sorted.length; i += 1)
    expect(Math.abs((sorted[i]?.top ?? 0) - (sorted[i - 1]?.bottom ?? 0))).toBeLessThan(0.5);
  // On screen: right of the short first line's text is the page, not the selection.
  const short = lines[0];
  if (short === undefined) throw new Error('no line');
  const y = (short.top + short.bottom) / 2;
  expectColour(await pixel(page, short.right + 40, y), channels(TAMANDUA_LIGHT.paper), 'page');
  const gap = await coordsAt(page, 1);
  expectColour(
    await pixel(page, (gap?.left ?? 0) + 2, y),
    channels(TAMANDUA_LIGHT.selection),
    'text',
  );
  await gateShot(page, 'm10c-selection-rows');
});
