/**
 * M6 UI tests for the quick switcher (PLAN 4.6, Ctrl+O) and for link opening (PLAN 4.6:
 * Ctrl+click opens http, https and mailto links in a new browser tab, in the text and in drawn
 * tables, and nothing else).
 */

import { expect, test, type Page } from '@playwright/test';
import { newFolder, newNote, startLocal, trashGuides, treeRow } from '../support/app.ts';
import { editorText, selection, setText } from '../support/editor.ts';

/** The quick switcher's results, as their visible text. */
async function results(page: Page): Promise<string[]> {
  return page.getByTestId('switcher-result').allInnerTexts();
}

/** The names on each pane's tabs, the active tab of each marked with a star. */
async function layout(page: Page): Promise<string[][]> {
  return page
    .locator('[data-testid="pane"]')
    .evaluateAll((panes) =>
      panes.map((pane) =>
        [...pane.querySelectorAll('[role="tab"]')].map(
          (t) =>
            (t.querySelector('.label')?.textContent ?? '') +
            (t.getAttribute('aria-selected') === 'true' ? '*' : ''),
        ),
      ),
    );
}

test.beforeEach(async ({ page }) => {
  await startLocal(page);
  // The lists below are of the notes each test makes.
  await trashGuides(page);
});

test.describe('quick switcher', () => {
  test.beforeEach(async ({ page }) => {
    await newNote(page, 'Plano de ação');
    await newFolder(page, 'ideas');
    await treeRow(page, 'ideas').click();
    await newNote(page, 'Shopping');
  });

  test('finds notes fuzzily, opens with Enter, and with Ctrl+Enter in a new tab', async ({
    page,
  }) => {
    const input = page.getByTestId('switcher-input');
    await page.keyboard.press('Control+o');
    await expect(input).toBeFocused();
    // An empty query lists every note, the most recently changed first.
    expect((await results(page)).length).toBe(2);

    await input.fill('acao');
    expect(await results(page)).toEqual(['Plano de ação']);
    await expect(page.getByTestId('switcher-result').locator('mark')).toHaveText(['ação']);
    await input.press('Enter');
    await expect(page.getByTestId('quick-switcher')).toBeHidden();
    expect(await layout(page)).toEqual([['Plano de ação*']]);
    // The focus is in the note, ready for typing.
    await expect(page.locator('.cm-content')).toBeFocused();
    await page.keyboard.type('x');
    await expect.poll(() => editorText(page)).toBe('x');

    // Matching the folder path; Ctrl+Enter opens in a new tab.
    await page.keyboard.press('Control+o');
    await input.fill('ideas shop');
    expect(await results(page)).toEqual(['Shopping\nideas']);
    await input.press('Control+Enter');
    expect(await layout(page)).toEqual([['Plano de ação', 'Shopping*']]);
  });

  test('arrows choose, a click opens, Escape closes and gives the focus back', async ({ page }) => {
    const input = page.getByTestId('switcher-input');
    await page.keyboard.press('Control+o');
    await input.fill('p');
    expect(await results(page)).toEqual(['Plano de ação', 'Shopping\nideas']);
    const chosen = page.locator('[data-testid="switcher-result"][aria-selected="true"]');
    await expect(chosen).toContainText('Plano');
    await input.press('ArrowDown');
    await expect(chosen).toContainText('Shopping');
    await input.press('ArrowDown');
    await expect(chosen).toContainText('Plano');
    await input.press('ArrowUp');
    await expect(chosen).toContainText('Shopping');
    await input.press('Escape');
    await expect(page.getByTestId('quick-switcher')).toBeHidden();

    await page.keyboard.press('Control+o');
    await expect(input).toHaveValue('');
    await page.getByTestId('switcher-result').filter({ hasText: 'Shopping' }).click();
    expect(await layout(page)).toEqual([['Shopping*']]);
  });

  test('Enter creates a note with the typed name when nothing matches', async ({ page }) => {
    const input = page.getByTestId('switcher-input');
    await page.keyboard.press('Control+o');
    await input.fill('Brand new');
    await expect(page.getByTestId('quick-switcher')).toContainText('Create “Brand new”');
    await input.press('Enter');
    await expect(page.getByTestId('quick-switcher')).toBeHidden();
    await expect(treeRow(page, 'Brand new')).toBeVisible();
    expect(await layout(page)).toEqual([['Brand new*']]);

    // A name the rules refuse says why and keeps the switcher open.
    await page.keyboard.press('Control+o');
    await input.fill('a:b');
    await input.press('Enter');
    await expect(page.getByTestId('quick-switcher').getByRole('alert')).toContainText(
      'cannot contain',
    );
    await expect(page.getByTestId('quick-switcher')).toBeVisible();
  });
});

test.describe('link opening', () => {
  /** Replaces `window.open` with a recorder, so no tab opens. */
  async function recordOpens(page: Page): Promise<void> {
    await page.evaluate(() => {
      const opened: unknown[][] = [];
      (window as unknown as { opened: unknown[][] }).opened = opened;
      window.open = (...args: unknown[]): null => {
        opened.push(args);
        return null;
      };
    });
  }

  /** What was opened so far. */
  async function opened(page: Page): Promise<unknown[][]> {
    return page.evaluate(() => (window as unknown as { opened: unknown[][] }).opened);
  }

  test('Ctrl+click opens web and mail links, in text and tables; nothing else', async ({
    page,
  }) => {
    await newNote(page, 'Links');
    await recordOpens(page);
    await setText(
      page,
      [
        'A [web link](https://example.org/page) here.',
        '',
        'Mail <mailto:someone@example.org> and [a note](Other.md).',
        '',
        '| Col |',
        '| --- |',
        '| [in table](https://example.org/table) |',
        '',
        'End.',
      ].join('\n'),
      0,
    );
    const content = page.locator('.cm-content');

    await content.getByText('web link').click({ modifiers: ['Control'] });
    expect(await opened(page)).toEqual([
      ['https://example.org/page', '_blank', 'noopener,noreferrer'],
    ]);
    // A Ctrl+click on a link does not add a cursor.
    expect((await selection(page)).anchor).toBe((await selection(page)).head);

    await content.getByText('someone@example.org').click({ modifiers: ['Control'] });
    await content.getByText('in table').click({ modifiers: ['Control'] });
    // A link to a note is not followed.
    await content.getByText('a note').click({ modifiers: ['Control'] });
    expect((await opened(page)).map((o) => o[0])).toEqual([
      'https://example.org/page',
      'mailto:someone@example.org',
      'https://example.org/table',
    ]);

    // A plain click edits: it opens nothing and moves the cursor into the link.
    await content.getByText('web link').click();
    expect((await opened(page)).length).toBe(3);
    expect((await selection(page)).head).toBeGreaterThan(2);
    expect((await selection(page)).head).toBeLessThan(40);
  });
});
