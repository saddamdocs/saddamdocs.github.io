/**
 * M10 UI tests for math in live preview (PLAN 4.10): KaTeX draws inline and block formulas once it
 * has loaded, the cursor reveals a formula's source, a formula KaTeX cannot read shows its source
 * in red with the error as a tooltip, and prices and code never become math. The parsing rules
 * themselves are covered by the goldens and the parity list.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test } from '@playwright/test';
import { newNote, startLocal } from '../support/app.ts';
import { setCursor, setText } from '../support/editor.ts';

test.beforeEach(async ({ page }) => {
  await startLocal(page);
  await newNote(page, 'Formulas');
});

test('an inline formula is drawn by KaTeX, and the cursor reveals its source', async ({ page }) => {
  await setText(page, 'Area $\\pi r^2$ here.\n\nNext line', 30);
  const formula = page.locator('.cm-content .cm-lp-math');
  await expect(formula.locator('.katex')).toBeVisible();
  await expect(page.locator('.cm-content .cm-lp-math-source')).toHaveCount(0);
  // KaTeX's stylesheet came with it: its fonts are drawn, not the note's.
  await expect(formula.locator('.mord.mathnormal').first()).toHaveCSS('font-family', /KaTeX_Math/);
  await setCursor(page, 8);
  await expect(page.locator('.cm-content .cm-lp-math-source')).toHaveText('$\\pi r^2$');
  await expect(formula).toHaveCount(0);
});

test('a block formula is drawn centred, with its source below the cursor', async ({ page }) => {
  await setText(page, 'Before\n\n$$\n\\frac{1}{2}\n$$\n\nAfter', 0);
  const block = page.locator('.cm-content .cm-lp-math-block');
  await expect(block.locator('.katex-display')).toBeVisible();
  // The source lines are replaced by the formula (KaTeX's MathML keeps the TeX, hidden).
  await expect(page.locator('.cm-content .cm-lp-math-source-line')).toHaveCount(0);
  // The cursor in the block: its lines show as source, and the formula stays drawn under them.
  await setCursor(page, 12);
  await expect(page.locator('.cm-content .cm-lp-math-source-line')).toHaveCount(3);
  await expect(block.locator('.katex-display')).toBeVisible();
});

test('a formula KaTeX cannot read shows its source in red, with the error', async ({ page }) => {
  await setText(page, 'Broken $\\frac{1$ here.\n\nNext', 25);
  const error = page.locator('.cm-content .cm-lp-math-error');
  await expect(error).toHaveText('$\\frac{1$');
  await expect(error).toHaveAttribute('title', /KaTeX parse error/);
  const danger = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--danger').trim(),
  );
  const colour = await error.evaluate((el) => getComputedStyle(el).color);
  const probe = await page.evaluate((c) => {
    const el = document.createElement('span');
    el.style.color = c;
    document.body.append(el);
    const rgb = getComputedStyle(el).color;
    el.remove();
    return rgb;
  }, danger);
  expect(colour).toBe(probe);
});

test('prices, escaped dollars and code stay text', async ({ page }) => {
  await setText(page, 'It costs $5 and $10.\n\nEscaped \\$x\\$.\n\nCode `$x$` here.\n\nEnd', 0);
  await expect(page.locator('.cm-content .cm-lp-math')).toHaveCount(0);
  await expect(page.locator('.cm-content .cm-lp-math-error')).toHaveCount(0);
  await expect(page.locator('.cm-content')).toContainText('It costs $5 and $10.');
});
