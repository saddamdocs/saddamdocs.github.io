/**
 * M10d UI tests of the note's title above its text (PLAN 4.21): it shows the name like a
 * level-1 heading in both modes; renaming through it updates the tree, the tab and the window
 * title; a refused name shows its reason, after Enter and after leaving the field; Escape
 * cancels; a new note focuses its title with "Untitled" selected; the setting turns it off; it is
 * not in the text, the word count, Ctrl+A or the find bar; the printed page starts with it.
 *
 * Talks to: the app at `vite preview` (Playwright's `webServer`), `tests/support/`.
 */

import { expect, test, type Page } from '@playwright/test';
import { newNote, startLocal, treeRow, typeName } from '../support/app.ts';
import { editorText, selection, setText } from '../support/editor.ts';
import { gateShot } from '../support/look.ts';

/** The title's field. */
function title(page: Page): ReturnType<Page['getByTestId']> {
  return page.getByTestId('note-title');
}

/** Opens a note with some text. */
async function noteWithText(page: Page, name: string, text: string): Promise<void> {
  await startLocal(page);
  await newNote(page, name);
  await page.locator('.cm-content').click();
  await setText(page, text);
}

test('the title shows the name like a heading, in both modes, outside the text (PLAN 4.21)', async ({
  page,
}) => {
  await noteWithText(page, 'Groceries', '# Heading 1\n\nOne two three.');
  await expect(title(page)).toHaveValue('Groceries');
  const style = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((e) => {
        const c = getComputedStyle(e);
        return [c.fontSize, c.fontWeight, c.color, c.fontFamily].join(' | ');
      });
  expect(await style('.cm-note-title-field')).toBe(await style('.cm-lp-h1'));
  // Aligned with the text column: its text starts where the lines' text does.
  const left = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate(
        (e) => e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft),
      );
  expect(Math.abs((await left('.cm-note-title-field')) - (await left('.cm-line')))).toBeLessThan(1);
  // Not part of the note: the text, the word count, Ctrl+A.
  expect(await editorText(page)).toBe('# Heading 1\n\nOne two three.');
  await expect(page.getByTestId('word-count')).toHaveText('5 words');
  await page.locator('.cm-content').press('Control+a');
  expect(await selection(page)).toEqual({
    anchor: 0,
    head: '# Heading 1\n\nOne two three.'.length,
  });
  const titleSelected = await page.evaluate(() => {
    const field = document.querySelector('.cm-note-title')?.getBoundingClientRect();
    return [...document.querySelectorAll('.cm-textSelectionLayer .cm-selectionBackground')].some(
      (m) => {
        const r = m.getBoundingClientRect();
        return field !== undefined && r.bottom > field.top + 1 && r.top < field.bottom - 1;
      },
    );
  });
  expect(titleSelected).toBe(false);
  await gateShot(page, 'm10d-title');
  // A selection inside the field shows, in the app's selection colour.
  await title(page).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+Home');
  const colours = await title(page).evaluate((e) => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--selection)';
    document.body.append(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    return { want, got: getComputedStyle(e, '::selection').backgroundColor };
  });
  expect(colours.got).toBe(colours.want);
  await page.keyboard.press('Escape');
  // Find does not see it.
  await page.keyboard.press('Control+f');
  await page.getByTestId('find-input').fill('Groceries');
  await expect(page.getByTestId('find-count')).toHaveText(/No (results|matches)|0/);
  await page.keyboard.press('Escape');
  // Source mode shows it too.
  await page.locator('.cm-content').press('Control+e');
  await expect(page.getByTestId('editor')).toHaveAttribute('data-mode', 'source');
  await expect(title(page)).toHaveValue('Groceries');
});

test('renaming through the title updates the tree, the tab and the window title (PLAN 4.21)', async ({
  page,
}) => {
  await noteWithText(page, 'Old name', 'Some text.');
  await title(page).click();
  await title(page).fill('New name');
  await title(page).press('Enter');
  await expect(treeRow(page, 'New name')).toBeVisible();
  await expect(page.getByRole('tab', { name: /New name/ })).toBeVisible();
  await expect(page).toHaveTitle(/^New name — /);
  // The cursor is at the start of the note's text.
  await expect(page.locator('.cm-content')).toBeFocused();
  expect(await selection(page)).toEqual({ anchor: 0, head: 0 });
  // A rename in the tree reaches the title at once.
  await treeRow(page, 'New name').click();
  await treeRow(page, 'New name').press('F2');
  await typeName(page, 'From the tree');
  await expect(title(page)).toHaveValue('From the tree');
});

test('a refused name shows its reason; Escape cancels (PLAN 4.21)', async ({ page }) => {
  await noteWithText(page, 'Fine', 'Text.');
  await newNote(page, 'Taken');
  // After Enter: the reason under the title, and the field stays open.
  await title(page).click();
  await title(page).fill('Fine');
  await title(page).press('Enter');
  await expect(page.locator('.cm-note-title-error')).toHaveText(
    'Another item here already has this name.',
  );
  await expect(title(page)).toBeFocused();
  await title(page).fill('Bad/name');
  await title(page).press('Enter');
  await expect(page.locator('.cm-note-title-error')).toContainText('Names cannot contain');
  // Escape: the old name back, nothing renamed.
  await title(page).press('Escape');
  await expect(title(page)).toHaveValue('Taken');
  await expect(page.locator('.cm-note-title-error')).toBeHidden();
  await expect(treeRow(page, 'Taken')).toBeVisible();
  // Leaving the field with a refused name: the old name back, the reason in the snackbar.
  await title(page).click();
  await title(page).fill('Fine');
  await page.locator('.cm-content').click();
  await expect(title(page)).toHaveValue('Taken');
  await expect(page.getByTestId('snackbar')).toContainText(
    'Another item here already has this name.',
  );
});

test('a new note focuses its title with "Untitled" selected (PLAN 4.21)', async ({ page }) => {
  await startLocal(page);
  await page.getByTestId('new-note').click();
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveValue('Untitled');
  expect(
    await title(page).evaluate((e) => {
      const f = e as HTMLTextAreaElement;
      return [f.selectionStart, f.selectionEnd];
    }),
  ).toEqual([0, 'Untitled'.length]);
  // No rename field in the tree.
  await expect(page.locator('input.rename')).toHaveCount(0);
  await page.keyboard.type('Typed here');
  await page.keyboard.press('Enter');
  await expect(treeRow(page, 'Typed here')).toBeVisible();
  // Typing goes on in the note's text.
  await page.keyboard.type('Body.');
  expect(await editorText(page)).toBe('Body.');
});

test('with "Show note title" off there is no title, and names go in the tree (PLAN 4.21)', async ({
  page,
}) => {
  await noteWithText(page, 'Visible', 'Text.');
  await page.keyboard.press('Control+Comma');
  await page.getByTestId('settings-section-editor').click();
  await page.getByTestId('show-note-title').uncheck();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).last().click();
  await expect(title(page)).toHaveCount(0);
  await page.getByTestId('new-note').click();
  await expect(page.locator('input.rename')).toBeFocused();
  await typeName(page, 'Named in the tree');
  await expect(treeRow(page, 'Named in the tree')).toBeVisible();
});

test('the printed page starts with the title, unless it is off (PLAN 4.21)', async ({ page }) => {
  await noteWithText(page, 'Printed', '---\ntags: [a]\n---\nBody text.');
  const firstPrinted = async (): Promise<string> => {
    await page.evaluate(() => {
      const w = window as unknown as { printedFirst: string | null };
      w.printedFirst = null;
      window.print = () => {
        const first = document.querySelector('.print-root')?.firstElementChild;
        w.printedFirst = `${first?.tagName ?? ''} ${first?.textContent ?? ''}`;
      };
    });
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+p');
    await page.waitForFunction(
      () => (window as unknown as { printedFirst: unknown }).printedFirst !== null,
    );
    const first = await page.evaluate(
      () => (window as unknown as { printedFirst: string }).printedFirst,
    );
    // The dialog "closes": the page lets go of the print.
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(page.locator('.print-root')).toHaveCount(0);
    return first;
  };
  expect(await firstPrinted()).toBe('H1 Printed');
  await page.keyboard.press('Control+Comma');
  await page.getByTestId('settings-section-editor').click();
  await page.getByTestId('show-note-title').uncheck();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).last().click();
  expect(await firstPrinted()).toBe('PRE tags: [a]');
});
