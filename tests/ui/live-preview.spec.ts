/**
 * M4 UI tests of inline live preview (PLAN 4.2, 6.1): no line changes height when its syntax is
 * revealed (rule 3), wrapped list lines align with the item's text and a revealed marker moves
 * nothing, the checkbox toggles without moving the cursor, the reveal is frozen during a mouse
 * press, compositions (dead keys) type correctly and change no decoration while open, the typing
 * behaviour that needs a browser, Ctrl+E per tab, and screenshots of the kitchen-sink note in both
 * themes.
 */

import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { SOLARIZED_LIGHT, TAMANDUA_LIGHT, type Theme } from '../../src/lib/settings/themes.ts';
import { importFolder, newNote, startLocal, treeRow } from '../support/app.ts';
import {
  coordsAt,
  editorText,
  lineHeights,
  nextFrames,
  selection,
  setCursor,
  setText,
} from '../support/editor.ts';

/** One short line per inline row of PLAN 4.2, none long enough to wrap when revealed. */
const ROWS = [
  '# Heading one',
  '## Heading two',
  '###### Heading six',
  'Some **bold** and __bold__',
  'Some *italic* and _italic_',
  'Some ~~struck~~ text',
  'Some ==marked== text',
  'Some `code` here',
  'A [link](https://e.org) here',
  'A bare https://e.org link',
  'An escaped \\*star\\*',
  'A footnote[^1] here',
  '- bullet item',
  '\t- nested item',
  '1. numbered item',
  '- [ ] open task',
  '- [x] done task',
  '> quoted line',
  '',
  '---',
  '',
  'Title',
  '=====',
  '',
  '[^1]: The note.',
  'end',
].join('\n');

/** Opens a new note in a fresh vault. */
async function freshNote(page: Page, name = 'Preview'): Promise<void> {
  await startLocal(page);
  await newNote(page, name);
  await page.locator('.cm-content').click();
}

/** The document offsets of every line's start and end. */
function lineBounds(text: string): { from: number; to: number }[] {
  const bounds: { from: number; to: number }[] = [];
  let from = 0;
  for (const line of text.split('\n')) {
    bounds.push({ from, to: from + line.length });
    from += line.length + 1;
  }
  return bounds;
}

/** A signature of the decorations on screen: the live preview classes and the visible text. */
async function decorationSignature(page: Page): Promise<string> {
  return page.locator('.cm-content').evaluate((content) => {
    const classes = [...content.querySelectorAll('[class*="cm-lp-"]')].map((e) => e.className);
    return JSON.stringify(classes);
  });
}

test.describe('live preview (PLAN 4.2, 6.1)', () => {
  test('no line changes height when its syntax is revealed (rule 3) @brave', async ({ page }) => {
    await freshNote(page);
    await setText(page, ROWS);
    await nextFrames(page);
    const baseline = await lineHeights(page);
    expect(baseline).toHaveLength(ROWS.split('\n').length);
    // The rows really render: markers hidden, headings larger than text.
    const text = await page.locator('.cm-content').innerText();
    expect(text).not.toContain('**');
    expect(baseline[0] ?? 0).toBeGreaterThan(baseline[3] ?? 0);
    for (const [index, line] of lineBounds(ROWS).entries()) {
      for (const pos of [line.from, line.to, Math.floor((line.from + line.to) / 2)]) {
        await setCursor(page, pos);
        const heights = await lineHeights(page);
        for (const [i, h] of heights.entries()) {
          expect(
            Math.abs(h - (baseline[i] ?? 0)),
            `line ${String(i + 1)}, cursor on ${String(index + 1)}`,
          ).toBeLessThan(0.5);
        }
      }
    }
  });

  test('touching an element reveals its syntax, and only its own (rules 1 and 2)', async ({
    page,
  }) => {
    await freshNote(page);
    const text = 'A **bold** and *italic* word';
    await setText(page, text, 0);
    await nextFrames(page);
    await expect(page.locator('.cm-line').first()).toHaveText('A bold and italic word');
    await setCursor(page, text.indexOf('bold'));
    await expect(page.locator('.cm-line').first()).toHaveText('A **bold** and italic word');
    await setCursor(page, text.indexOf('italic*') + 6);
    await expect(page.locator('.cm-line').first()).toHaveText('A bold and *italic* word');
  });

  test('wrapped list lines start under the text, and a revealed marker moves nothing', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await freshNote(page);
    const long = 'word '.repeat(60).trim();
    const items = [`- ${long}`, `\t- ${long}`, `1. ${long}`, `10. ${long}`, `- [ ] ${long}`];
    const text = `${items.join('\n')}\nend`;
    await setText(page, text);
    await nextFrames(page);
    let from = 0;
    for (const item of items) {
      const textStart = from + item.indexOf('word');
      const start = await coordsAt(page, textStart);
      expect(start).not.toBeNull();
      // The first position drawn on the next visual line.
      let wrapped: { left: number; top: number } | null = null;
      for (let pos = textStart + 1; pos < from + item.length; pos += 1) {
        const c = await coordsAt(page, pos, 1);
        if (c !== null && start !== null && c.top > start.top + 2) {
          wrapped = c;
          break;
        }
      }
      expect(wrapped, item.slice(0, 6)).not.toBeNull();
      expect(Math.abs((wrapped?.left ?? 0) - (start?.left ?? 0)), item.slice(0, 6)).toBeLessThan(1);
      // Revealing the marker (cursor at the line start) leaves the text where it was.
      await setCursor(page, from);
      const revealed = await coordsAt(page, textStart);
      if (!item.startsWith('- [ ]')) {
        expect(Math.abs((revealed?.left ?? 0) - (start?.left ?? 0)), item.slice(0, 6)).toBeLessThan(
          1,
        );
      }
      await setCursor(page, text.length);
      from += item.length + 1;
    }
  });

  test('the checkbox toggles the task without moving the cursor', async ({ page }) => {
    await freshNote(page);
    const text = '- [ ] buy bread\n- [x] done\nend';
    await setText(page, text);
    await nextFrames(page);
    const before = await selection(page);
    await page.locator('.cm-lp-checkbox-wrap').first().click();
    await expect.poll(() => editorText(page)).toBe('- [x] buy bread\n- [x] done\nend');
    expect(await selection(page)).toEqual(before);
    await page.locator('.cm-lp-checkbox-wrap').nth(1).click();
    await expect.poll(() => editorText(page)).toBe('- [x] buy bread\n- [ ] done\nend');
    await expect(page.locator('.cm-lp-checked')).toHaveCount(1);
  });

  test('the reveal waits for the mouse button to come up (PLAN 6.1)', async ({ page }) => {
    await freshNote(page);
    await setText(page, 'Some **bold** text\n\nend');
    await nextFrames(page);
    const box = await page.locator('.cm-lp-strong').boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move((box?.x ?? 0) + 4, (box?.y ?? 0) + (box?.height ?? 0) / 2);
    await page.mouse.down();
    await page.mouse.move((box?.x ?? 0) + 20, (box?.y ?? 0) + (box?.height ?? 0) / 2, { steps: 4 });
    await nextFrames(page);
    await expect(page.locator('.cm-line').first()).toHaveText('Some bold text');
    await page.mouse.up();
    await expect(page.locator('.cm-line').first()).toHaveText('Some **bold** text');
  });

  test('dead-key compositions type correctly and change no decoration while open (PLAN 4.2) @brave', async ({
    page,
  }) => {
    await freshNote(page);
    const cdp = await page.context().newCDPSession(page);
    const text = '# Titulo\n\nUm **negrito** aqui\n\n- item\n\nfim';
    // Where to compose: inside a heading, inside a bold span, in a list item, and directly after
    // the hidden bullet of a list item (PLAN 6.1, "Accented input test").
    const places = [
      { at: text.indexOf('ulo'), expect: '# Titáulo' },
      { at: text.indexOf('rito'), expect: 'Um **negárito** aqui' },
      { at: text.indexOf('tem'), expect: '- iátem' },
      { at: text.indexOf('item'), expect: '- áitem' },
    ];
    for (const place of places) {
      await setText(page, text);
      await setCursor(page, place.at);
      const before = await decorationSignature(page);
      // A dead acute accent, then "a": composition start and update, then the commit.
      await cdp.send('Input.imeSetComposition', { text: '´', selectionStart: 1, selectionEnd: 1 });
      await nextFrames(page);
      expect(await decorationSignature(page), place.expect).toBe(before);
      await cdp.send('Input.imeSetComposition', { text: 'á', selectionStart: 1, selectionEnd: 1 });
      await nextFrames(page);
      expect(await decorationSignature(page), place.expect).toBe(before);
      await cdp.send('Input.insertText', { text: 'á' });
      await expect.poll(() => editorText(page)).toContain(place.expect);
    }
  });

  test('brackets pair, markers wrap a selection, and a pasted URL makes a link (PLAN 4.2)', async ({
    page,
  }) => {
    await freshNote(page);
    await page.keyboard.type('a (b');
    expect(await editorText(page)).toBe('a (b)');
    await setText(page, 'one word here', 4);
    await setCursor(page, 4, 8);
    await page.keyboard.type('*');
    expect(await editorText(page)).toBe('one *word* here');
    await page.keyboard.type('*');
    expect(await editorText(page)).toBe('one **word** here');
    await setText(page, 'say code now');
    await setCursor(page, 4, 8);
    await page.keyboard.type('`');
    expect(await editorText(page)).toBe('say `code` now');
    await setText(page, 'see the site now');
    await setCursor(page, 4, 12);
    await page.locator('.cm-content').evaluate((content) => {
      const data = new DataTransfer();
      data.setData('text/plain', 'https://example.org');
      content.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      );
    });
    await expect.poll(() => editorText(page)).toBe('see [the site](https://example.org) now');
    await setText(page, 'make it');
    await setCursor(page, 5, 7);
    await page.keyboard.press('Control+b');
    expect(await editorText(page)).toBe('make **it**');
    await page.keyboard.press('Control+b');
    expect(await editorText(page)).toBe('make it');
    await setText(page, '- one');
    await page.keyboard.press('Enter');
    await page.keyboard.type('two');
    await page.keyboard.press('Tab');
    expect(await editorText(page)).toBe('- one\n\t- two');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    expect(await editorText(page)).toBe('- one\n- two\n');
  });

  test('Ctrl+E switches the tab between live preview and source, and it is remembered', async ({
    page,
  }) => {
    await freshNote(page, 'Modes');
    await setText(page, 'Some **bold** text\n\nend');
    await nextFrames(page);
    const editor = page.getByTestId('editor');
    await expect(editor).toHaveAttribute('data-mode', 'preview');
    await expect(page.locator('.cm-line').first()).toHaveText('Some bold text');
    await page.keyboard.press('Control+e');
    await expect(editor).toHaveAttribute('data-mode', 'source');
    await expect(page.locator('.cm-line').first()).toHaveText('Some **bold** text');
    // Undo still holds the typing from before the switch.
    await page.keyboard.press('Control+z');
    await expect.poll(() => editorText(page)).toBe('');
    await page.keyboard.press('Control+y');
    await page.waitForTimeout(1200);
    await page.reload();
    await expect(page.getByTestId('editor')).toHaveAttribute('data-mode', 'source');
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+e');
    await expect(page.getByTestId('editor')).toHaveAttribute('data-mode', 'preview');
  });
});

/** Applies a theme's colours to the page, as `settings/apply.ts` does (M8 adds the setting). */
async function applyThemeColours(page: Page, theme: Theme): Promise<void> {
  await page.evaluate((values) => {
    for (const [name, value] of Object.entries(values))
      document.documentElement.style.setProperty(`--${name}`, value);
  }, theme);
}

/** The kitchen-sink folder: the note and its images (PLAN 8, "Fixtures"). */
const KITCHEN_SINK_DIR = fileURLToPath(new URL('../fixtures/kitchen-sink', import.meta.url));

/**
 * Imports the kitchen-sink folder's contents into a fresh vault and opens its note, with every image drawn
 * and the code block highlighted.
 */
async function openKitchenSink(page: Page): Promise<void> {
  await startLocal(page);
  await importFolder(page, KITCHEN_SINK_DIR);
  await treeRow(page, 'Kitchen sink').click();
  await expect(page.locator('.cm-lp-image img')).toHaveCount(2);
  await page
    .locator('.cm-lp-image img')
    .evaluateAll((imgs) => Promise.all(imgs.map((img) => (img as HTMLImageElement).decode())));
  // The JavaScript language loads on first use; then `function` is a bold keyword.
  await expect(page.locator('.cm-lp-codeblock span', { hasText: /^function$/ }).first()).toHaveCSS(
    'font-weight',
    '700',
  );
}

for (const [name, theme] of [
  ['tamandua-light', TAMANDUA_LIGHT],
  ['solarized-light', SOLARIZED_LIGHT],
] as const) {
  test(`kitchen-sink screenshot in ${name} (PLAN 6.1)`, async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 2300 });
    await openKitchenSink(page);
    await applyThemeColours(page, theme);
    // The focus in the tree, so no cursor is drawn; the cursor at the note's start reveals
    // nothing but the front matter, which is never hidden.
    await treeRow(page, 'Kitchen sink').click();
    await expect(page.locator('.cm-editor')).not.toHaveClass(/cm-focused/);
    await page.evaluate(() => document.fonts.ready);
    await nextFrames(page);
    // The snackbar ("ready to work offline") comes and goes with the service worker's timing.
    await expect(page.locator('.cm-editor')).toHaveScreenshot(`kitchen-sink-${name}.png`, {
      maxDiffPixelRatio: 0.01,
      stylePath: fileURLToPath(new URL('./no-snackbar.css', import.meta.url)),
    });
  });
}
