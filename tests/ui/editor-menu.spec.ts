/**
 * M10e UI tests of the right-click menu in notes (PLAN 4.18): it replaces the browser's
 * menu, Shift+right-click keeps the browser's, Shift+F10 and the Menu key open it at the cursor,
 * the keyboard and the mouse move through its submenus, it closes on Escape, a press elsewhere
 * and scrolling, it stays inside the window, a right-click outside the selection moves the cursor,
 * and its Format, Highlight, Paragraph and Insert items change the note as one undo step each.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { newNote, startLocal } from '../support/app.ts';
import {
  coordsAt,
  editorText,
  nextFrames,
  selection,
  setCursor,
  setText,
} from '../support/editor.ts';
import { gateShot } from '../support/look.ts';

/** The menu's first level. */
function menu(page: Page): Locator {
  return page.getByTestId('context-menu');
}

/** An entry of an open menu or submenu, by its exact name. */
function item(page: Page, name: string): Locator {
  return page
    .getByRole('menuitem', { name, exact: true })
    .or(page.getByRole('menuitemradio', { name, exact: true }));
}

/** A note with `text`, in live preview, the cursor at `cursor`. */
async function note(page: Page, text: string, cursor = 0): Promise<void> {
  await startLocal(page);
  await newNote(page, 'Menu');
  await page.locator('.cm-content').click();
  await setText(page, text, cursor);
  await nextFrames(page);
}

/** Right-clicks at a position of the text, with Shift held when asked. */
async function rightClickAt(page: Page, pos: number, shift = false): Promise<void> {
  const box = await coordsAt(page, pos);
  if (box === null) throw new Error('position not drawn');
  // `mouse.click` has no modifiers: hold the key itself.
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.click(box.left + 1, (box.top + box.bottom) / 2, { button: 'right' });
  if (shift) await page.keyboard.up('Shift');
}

/** Runs a menu path with the mouse, such as Format › Bold. */
async function choose(page: Page, ...path: string[]): Promise<void> {
  for (const name of path) await item(page, name).click();
  await expect(menu(page)).toHaveCount(0);
}

test('a right-click opens Tamanduá’s menu, not the browser’s (PLAN 4.18)', async ({ page }) => {
  await note(page, 'Some text here.', 0);
  await rightClickAt(page, 5);
  await expect(menu(page)).toBeVisible();
  const names = await menu(page)
    .locator(':scope > button')
    .evaluateAll((els) => els.map((e) => e.querySelector('.text')?.textContent));
  expect(names).toEqual(['Format', 'Paragraph', 'Insert', 'Delete checked items']);
  // No table items outside a table; Delete checked items is disabled with no checked tasks.
  await expect(item(page, 'Delete checked items')).toBeDisabled();
  await item(page, 'Format').hover();
  await expect(page.getByTestId('context-submenu')).toBeVisible();
  await gateShot(page, 'm10e-menu-format', 'shell');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  // The focus is back in the note.
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('Shift+right-click leaves the browser’s menu alone (PLAN 4.18)', async ({ page }) => {
  await note(page, 'Some text here.', 0);
  // The event reaches the window after the editor's handlers ran: nothing cancelled it.
  const result = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        window.addEventListener('contextmenu', (e) => resolve(e.defaultPrevented), {
          once: true,
        });
      }),
  );
  await rightClickAt(page, 5, true);
  expect(await result).toBe(false);
  await expect(menu(page)).toHaveCount(0);
});

test('Shift+F10 opens the menu at the cursor; the keys move through it (PLAN 4.18)', async ({
  page,
}) => {
  await note(page, 'one two three', 4);
  await setCursor(page, 4, 7);
  await page.keyboard.press('Shift+F10');
  await expect(menu(page)).toBeVisible();
  // At the cursor: the menu's corner is at the selection's head.
  const at = await coordsAt(page, 7);
  const box = await menu(page).boundingBox();
  expect(Math.abs((box?.x ?? 0) - (at?.left ?? 0))).toBeLessThan(6);
  await expect(item(page, 'Format')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(item(page, 'Paragraph')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await expect(item(page, 'Bold')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('context-submenu')).toHaveCount(0);
  await expect(item(page, 'Format')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(item(page, 'Bold')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu(page)).toHaveCount(0);
  await expect.poll(() => editorText(page)).toBe('one **two** three');
  await expect(page.locator('.cm-content')).toBeFocused();
  // The Menu key opens it too; Escape closes the menu.
  await page.keyboard.press('ContextMenu');
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
});

test('a right-click outside the selection moves the cursor; inside, keeps it (PLAN 4.18)', async ({
  page,
}) => {
  await note(page, 'alpha beta gamma', 0);
  await setCursor(page, 6, 10);
  await rightClickAt(page, 8);
  expect(await selection(page)).toEqual({ anchor: 6, head: 10 });
  await page.keyboard.press('Escape');
  await rightClickAt(page, 13);
  const moved = await selection(page);
  expect(moved.anchor).toBe(moved.head);
  expect(Math.abs(moved.head - 13)).toBeLessThanOrEqual(1);
});

test('one highlighted entry: none under a still pointer, then the pointer’s at once (M11 gate)', async ({
  page,
}) => {
  await note(page, 'Some text here.', 0);
  await rightClickAt(page, 5);
  await expect(menu(page)).toBeVisible();
  const highlighted = menu(page).locator(':scope > button.active');
  // Opened with the mouse: nothing is highlighted, yet the keys work from the top.
  await expect(highlighted).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await expect(item(page, 'Format')).toBeFocused();
  await expect(highlighted).toHaveText(/Format/);
  // The pointer moves the highlight at once, before the submenu follows.
  await item(page, 'Format').hover();
  await expect(page.getByTestId('context-submenu')).toBeVisible();
  await item(page, 'Insert').hover();
  await expect(highlighted).toHaveCount(1);
  await expect(highlighted).toHaveText(/Insert/);
  // In the submenu, its entry in the menu stays highlighted, and only that one.
  await expect(page.getByTestId('context-submenu')).toContainText('Callout');
  await page.getByTestId('context-submenu').getByRole('menuitem').first().hover();
  await expect(highlighted).toHaveText(/Insert/);
  await expect(page.getByTestId('context-submenu').locator('button.active')).toHaveCount(1);
});

test('the menu closes on a press outside and on scrolling, and stays in the window', async ({
  page,
}) => {
  await note(page, Array.from({ length: 80 }, (_, i) => `Line ${String(i)}`).join('\n'), 0);
  await rightClickAt(page, 2);
  await expect(menu(page)).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(menu(page)).toHaveCount(0);
  await rightClickAt(page, 2);
  await page.locator('.cm-scroller').evaluate((el) => el.scrollBy(0, 200));
  await expect(menu(page)).toHaveCount(0);
  // Near the window's bottom-right corner it opens upwards and to the left.
  const size = page.viewportSize() ?? { width: 1280, height: 720 };
  await page.mouse.click(size.width - 30, size.height - 60, { button: 'right' });
  const box = await menu(page).boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(size.width);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(size.height);
  // A submenu near the right edge opens on the left of its menu.
  await item(page, 'Format').hover();
  const sub = await page.getByTestId('context-submenu').boundingBox();
  expect((sub?.x ?? 0) + (sub?.width ?? 0)).toBeLessThanOrEqual((box?.x ?? 0) + 4);
});

test('Format: bold, strikethrough, code, math and clear formatting, one undo each', async ({
  page,
}) => {
  await note(page, 'one two three', 0);
  await setCursor(page, 4, 7);
  await rightClickAt(page, 5);
  await choose(page, 'Format', 'Strikethrough');
  await expect.poll(() => editorText(page)).toBe('one ~~two~~ three');
  await rightClickAt(page, 7);
  await choose(page, 'Format', 'Strikethrough');
  await expect.poll(() => editorText(page)).toBe('one two three');
  await setCursor(page, 8, 13);
  await rightClickAt(page, 10);
  await choose(page, 'Format', 'Inline code');
  await expect.poll(() => editorText(page)).toBe('one two `three`');
  await setCursor(page, 0, 3);
  await rightClickAt(page, 1);
  await choose(page, 'Format', 'Inline math');
  await expect.poll(() => editorText(page)).toBe('$one$ two `three`');
  await setCursor(page, 0, 17);
  await rightClickAt(page, 7);
  await choose(page, 'Format', 'Clear formatting');
  await expect.poll(() => editorText(page)).toBe('one two three');
  await page.keyboard.press('Control+z');
  await expect.poll(() => editorText(page)).toBe('$one$ two `three`');
});

test('Format › Highlight: gold, a colour, another colour, remove (DECISIONS A1 item 6)', async ({
  page,
}) => {
  await note(page, 'one two three', 0);
  await setCursor(page, 4, 7);
  await rightClickAt(page, 5);
  await item(page, 'Format').click();
  await item(page, 'Highlight').click();
  await gateShot(page, 'm10e-menu-highlight', 'shell');
  await item(page, 'Green').click();
  await expect
    .poll(() => editorText(page))
    .toBe('one <mark style="background:#d8e1cd">two</mark> three');
  // Drawn translucent, with its tags hidden once the cursor leaves.
  await setCursor(page, 0);
  const mark = page.locator('.cm-lp-mark');
  await expect(mark).toHaveText('two');
  await expect(mark).toHaveCSS('background-color', 'rgba(107, 154, 91, 0.25)');
  await setCursor(page, 40, 41);
  await rightClickAt(page, 40);
  await choose(page, 'Format', 'Highlight', 'Gold');
  await expect.poll(() => editorText(page)).toBe('one ==two== three');
  await setCursor(page, 6, 7);
  await rightClickAt(page, 6);
  await choose(page, 'Format', 'Highlight', 'Remove highlight');
  await expect.poll(() => editorText(page)).toBe('one two three');
});

test('Paragraph: the tick follows the line, and each type applies (PLAN 4.18)', async ({
  page,
}) => {
  await note(page, '## Title\n\ntext', 3);
  await rightClickAt(page, 4);
  await item(page, 'Paragraph').click();
  await expect(item(page, 'Heading 2')).toHaveAttribute('aria-checked', 'true');
  await expect(item(page, 'Body')).toHaveAttribute('aria-checked', 'false');
  // Headings 4 to 6 are not in the menu (Felipe at the M10a gate).
  await expect(item(page, 'Heading 4')).toHaveCount(0);
  await gateShot(page, 'm10e-menu-paragraph', 'shell');
  await item(page, 'Bullet list').click();
  await expect.poll(() => editorText(page)).toBe('- Title\n\ntext');
  await setCursor(page, 11);
  await rightClickAt(page, 11);
  await choose(page, 'Paragraph', 'Task list');
  await expect.poll(() => editorText(page)).toBe('- Title\n\n- [ ] text');
  await rightClickAt(page, 15);
  await choose(page, 'Paragraph', 'Quote');
  await expect.poll(() => editorText(page)).toBe('- Title\n\n> - [ ] text');
  await rightClickAt(page, 2);
  await choose(page, 'Paragraph', 'Body');
  await expect.poll(() => editorText(page)).toBe('Title\n\n> - [ ] text');
});

test('Insert: link, footnote, table, callout, rule, code and math blocks (PLAN 4.18, 4.19)', async ({
  page,
}) => {
  await note(page, 'Text', 4);
  await rightClickAt(page, 2);
  await item(page, 'Insert').click();
  await gateShot(page, 'm10e-menu-insert', 'shell');
  await item(page, 'Footnote').click();
  await expect.poll(() => editorText(page)).toBe('Te[^1]xt\n\n[^1]: ');
  await setText(page, 'Text', 4);
  await rightClickAt(page, 4);
  await choose(page, 'Insert', 'Table');
  await expect
    .poll(() => editorText(page))
    .toBe('Text\n\n| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n|  |  |  |');
  expect(await selection(page)).toEqual({ anchor: 8, head: 16 });
  await setText(page, 'Text', 4);
  await rightClickAt(page, 4);
  await item(page, 'Insert').click();
  await item(page, 'Callout').click();
  await expect(page.getByTestId('context-submenu').nth(1).locator('button')).toHaveText([
    'Note',
    'Warning',
    'Quote',
  ]);
  await item(page, 'Warning').click();
  // A callout goes in at the start of the cursor's line (M10c, `insertCallout`).
  await expect.poll(() => editorText(page)).toBe('> [!WARNING] Title\n> \nText');
  await setText(page, 'Text', 4);
  await rightClickAt(page, 4);
  await choose(page, 'Insert', 'Horizontal rule');
  await expect.poll(() => editorText(page)).toBe('Text\n\n---\n');
  await setText(page, '', 0);
  await page.keyboard.press('Shift+F10');
  await choose(page, 'Insert', 'Code block');
  await expect.poll(() => editorText(page)).toBe('```\n\n```');
  await setText(page, 'x = 1', 0);
  await setCursor(page, 0, 5);
  await rightClickAt(page, 2);
  await choose(page, 'Insert', 'Math block');
  await expect.poll(() => editorText(page)).toBe('$$\nx = 1\n$$');
  await setText(page, 'see', 3);
  await setCursor(page, 0, 3);
  await rightClickAt(page, 1);
  await choose(page, 'Insert', 'Link');
  await expect.poll(() => editorText(page)).toBe('[see]()');
});

test('Delete checked items runs from the menu (PLAN 4.18, 4.20)', async ({ page }) => {
  await note(page, '- [ ] a\n- [x] b', 0);
  await expect(page.getByTestId('delete-checked')).toBeEnabled();
  await rightClickAt(page, 3);
  await choose(page, 'Delete checked items');
  await expect.poll(() => editorText(page)).toBe('- [ ] a');
});
