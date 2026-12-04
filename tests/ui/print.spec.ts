/**
 * M10 UI tests for the print flow (PLAN 4.11): Ctrl+P and "Export to PDF" in a tab's menu build
 * the note's page in a print-only container and call `window.print()`; the page carries the note's
 * name as the document title, Tamanduá Light's colours in any theme, KaTeX's formulas, the vault's
 * images and the colour span, and never the note's own HTML; `afterprint` removes it all.
 *
 * `window.print` is replaced before each test: the real dialog would stop the test. What the page
 * holds at the moment of the call is recorded for the checks.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`, the
 * kitchen-sink fixture.
 */

import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { TAMANDUA_LIGHT } from '../../src/lib/settings/themes.ts';
import { importFolder, newNote, startLocal, treeRow } from '../support/app.ts';
import { setText } from '../support/editor.ts';

/** The kitchen-sink folder: the note and its images. */
const KITCHEN_SINK_DIR = fileURLToPath(new URL('../fixtures/kitchen-sink', import.meta.url));

/** What the page held when `window.print()` was called. */
interface Printed {
  calls: number;
  title: string;
  html: string;
  paper: string;
  hiddenApp: boolean;
  images: { src: string; loaded: boolean }[];
  boxes: string[];
}

/** Replaces `window.print` with a recorder. */
async function stubPrint(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { printed: Printed | null; printCalls: number };
    w.printCalls = 0;
    w.printed = null;
    window.print = () => {
      w.printCalls += 1;
      const root = document.querySelector<HTMLElement>('.print-root');
      w.printed = {
        calls: w.printCalls,
        title: document.title,
        html: root?.innerHTML ?? '',
        paper: root?.style.getPropertyValue('--paper') ?? '',
        hiddenApp: document.body.classList.contains('printing'),
        images: [...(root?.querySelectorAll('img') ?? [])].map((img) => ({
          src: img.src,
          loaded: img.complete && img.naturalWidth > 0,
        })),
        boxes: [...(root?.querySelectorAll('.print-image-box') ?? [])].map(
          (b) => b.textContent ?? '',
        ),
      };
    };
  });
}

/** Waits for the recorded print. */
async function printed(page: Page): Promise<Printed> {
  await page.waitForFunction(() => (window as unknown as { printed: unknown }).printed !== null);
  return page.evaluate(() => (window as unknown as { printed: Printed }).printed);
}

test('Ctrl+P prints the note: its page, its title, then afterprint cleans up', async ({ page }) => {
  await startLocal(page);
  await importFolder(page, KITCHEN_SINK_DIR);
  await treeRow(page, 'Kitchen sink').click();
  await page.locator('.cm-content').click();
  // Another theme in the app: the page is still in Tamanduá Light.
  await page.evaluate(() => document.documentElement.style.setProperty('--paper', 'black'));
  await stubPrint(page);
  const titleBefore = await page.title();
  await page.evaluate(() => {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyP') (window as unknown as { ctrlP: boolean }).ctrlP = e.defaultPrevented;
    });
  });
  await page.keyboard.press('Control+p');
  // The browser's own print dialog is kept out.
  expect(await page.evaluate(() => (window as unknown as { ctrlP: boolean }).ctrlP)).toBe(true);
  const p = await printed(page);
  expect(p.calls).toBe(1);
  expect(p.title).toBe('Kitchen sink');
  expect(p.hiddenApp).toBe(true);
  expect(p.paper.toLowerCase()).toBe(TAMANDUA_LIGHT.paper.toLowerCase());
  // Headings, a KaTeX formula, the coloured span and the front matter.
  expect(p.html).toContain('<h1>Heading 1</h1>');
  expect(p.html).toContain('class="katex"');
  expect(p.html).toContain('<span style="color:#dc322f">Red text</span>');
  expect(p.html).toContain('<pre class="front-matter">');
  // The note's own HTML is text, never markup.
  expect(p.html).toContain('&lt;b&gt;raw HTML&lt;/b&gt;');
  expect(p.html).not.toContain('<b>');
  // The two vault images, loaded from object URLs, and a box for the missing one.
  expect(p.images).toHaveLength(2);
  for (const img of p.images) {
    expect(img.src).toMatch(/^blob:/);
    expect(img.loaded).toBe(true);
  }
  expect(p.boxes).toEqual(['Missing image: pictures/missing.png']);

  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.print-root')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/printing/);
  expect(await page.title()).toBe(titleBefore);
  // The object URLs are revoked.
  for (const img of p.images) {
    const ok = await page.evaluate(
      (src) =>
        fetch(src).then(
          () => true,
          () => false,
        ),
      img.src,
    );
    expect(ok).toBe(false);
  }
});

test('"Export to PDF" in the tab menu prints that note, with its latest edit', async ({ page }) => {
  await startLocal(page);
  await newNote(page, 'Receipt');
  await setText(page, '# Total\n\nJust typed: $x^2$ and ==marked==.');
  await stubPrint(page);
  await page.getByRole('tab', { name: /Receipt/ }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Export to PDF' }).click();
  const p = await printed(page);
  expect(p.title).toBe('Receipt');
  expect(p.html).toContain('<h1>Total</h1>');
  expect(p.html).toContain('<mark>marked</mark>');
  expect(p.html).toContain('class="katex"');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.print-root')).toHaveCount(0);
  // The cursor goes back to the note.
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('the print view lays out on A4 with the app hidden', async ({ page }) => {
  await startLocal(page);
  await newNote(page, 'Paper');
  await setText(
    page,
    `# Paper\n\n${'A long line of words to wrap. '.repeat(30)}\n\n\`\`\`\n${'x'.repeat(300)}\n\`\`\``,
  );
  await stubPrint(page);
  await page.keyboard.press('Control+p');
  await printed(page);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#app')).toBeHidden();
  const root = page.locator('.print-root');
  await expect(root).toBeVisible();
  // A code line longer than the page wraps instead of running off it.
  const pre = root.locator('pre');
  const fits = await pre.evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(fits).toBe(true);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  await page.emulateMedia({ media: 'screen' });
});
