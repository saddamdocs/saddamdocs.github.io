/**
 * Helpers for Playwright tests of how things look: colours as channels, a translucent colour over
 * an opaque one, the colour of one screen pixel, a theme's colours applied to the page, and the
 * screenshots of a milestone's gate (written to `SCREENSHOT_DIR` when it is set).
 *
 * Talks to: `@playwright/test`, `tests/support/editor.ts`, `settings/themes.ts` (types).
 */

import { expect, type Page } from '@playwright/test';
import type { Theme } from '../../src/lib/settings/themes.ts';
import { nextFrames } from './editor.ts';

/**
 * Writes a screenshot for the gate, when `SCREENSHOT_DIR` is set: the note's text by default, or
 * the whole window, the sidebar or the tab bar.
 */
export async function gateShot(
  page: Page,
  name: string,
  what: 'content' | 'shell' | 'sidebar' | 'tabbar' = 'content',
): Promise<void> {
  const dir = process.env.SCREENSHOT_DIR;
  if (dir === undefined) return;
  await page.evaluate(() => document.fonts.ready);
  await nextFrames(page);
  const target = {
    content: page.locator('.cm-content').first(),
    shell: page.getByTestId('shell'),
    sidebar: page.getByTestId('sidebar'),
    tabbar: page.getByTestId('tabbar').first(),
  }[what];
  // The snackbar ("ready to work offline") comes and goes with the service worker's timing.
  await target.screenshot({
    path: `${dir}/${name}.png`,
    style: '[data-testid="snackbar"] { display: none !important; }',
  });
}

/** A colour as its three channels. */
export function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

/** A `#RRGGBBAA` colour painted over an opaque one, as channels. */
export function over(top: string, under: string): number[] {
  const alpha = parseInt(top.slice(7, 9), 16) / 255;
  const below = channels(under);
  return channels(top).map((c, i) => Math.round(c * alpha + (below[i] ?? 0) * (1 - alpha)));
}

/** The colour of one screen pixel, as channels. */
export async function pixel(page: Page, x: number, y: number): Promise<number[]> {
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
export function expectColour(seen: number[], want: number[], what: string, tolerance = 3): void {
  for (const [i, c] of seen.entries())
    expect(
      Math.abs(c - (want[i] ?? 0)),
      `${what}: ${JSON.stringify(seen)} vs ${JSON.stringify(want)}`,
    ).toBeLessThanOrEqual(tolerance);
}

/** Applies a theme's colours to the page, as `settings/apply.ts` does. */
export async function applyThemeColours(page: Page, theme: Theme): Promise<void> {
  await page.evaluate((values) => {
    for (const [name, value] of Object.entries(values))
      document.documentElement.style.setProperty(`--${name}`, value);
  }, theme);
}
