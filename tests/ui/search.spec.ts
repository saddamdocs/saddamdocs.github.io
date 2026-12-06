/**
 * M7 UI tests for the search across all notes (PLAN 4.7, 4.12): Ctrl+Shift+F opens it in the
 * sidebar; results appear as you type, grouped by note with the matches marked; a click opens the
 * note at the match; the options; the cap notice; Escape back to the tree.
 */

import { expect, test, type Page } from '@playwright/test';
import { newFolder, newNote, startLocal, trashGuides, treeRow } from '../support/app.ts';
import { editorText, selection, setCursor, setText } from '../support/editor.ts';

/** The groups of results: note name, folder and match count, as shown. */
async function groups(page: Page): Promise<string[]> {
  return page
    .getByTestId('search-group')
    .locator('.note')
    .evaluateAll((buttons) =>
      buttons.map((b) =>
        [...b.querySelectorAll('.name, .folder, .count')].map((e) => e.textContent).join(' | '),
      ),
    );
}

/** The result lines as text, and their marked parts. */
async function lines(page: Page): Promise<{ text: string; marks: string[] }[]> {
  return page.getByTestId('search-line').evaluateAll((items) =>
    items.map((l) => ({
      text: l.textContent,
      marks: [...l.querySelectorAll('mark')].map((m) => m.textContent),
    })),
  );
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
  // The counts below are of these notes only.
  await trashGuides(page);
  await newNote(page, 'Plano de ação');
  await setText(page, '# Plano de ação\n\nRevisar a ação nova.\nNada aqui.\n');
  await newFolder(page, 'ideas');
  await treeRow(page, 'ideas').click();
  await newNote(page, 'Shopping');
  await setText(page, 'Comprar pão.\nAção de graças: AÇÃO!\n');
  await newNote(page, 'Empty');
});

test('Ctrl+Shift+F searches every note as you type, grouped by note, matches marked', async ({
  page,
}) => {
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+Shift+F');
  const input = page.getByTestId('search-input');
  await expect(input).toBeFocused();
  await expect(page.locator('[role="treeitem"]')).toHaveCount(0);

  await page.keyboard.type('ação');
  // Notes in path order: `ideas/Shopping.md` before `Plano de ação.md`.
  await expect.poll(() => groups(page)).toEqual(['Shopping | ideas | 2', 'Plano de ação | 2']);
  expect(await lines(page)).toEqual([
    { text: 'Ação de graças: AÇÃO!', marks: ['Ação', 'AÇÃO'] },
    { text: '# Plano de ação', marks: ['ação'] },
    { text: 'Revisar a ação nova.', marks: ['ação'] },
  ]);
  await expect(page.getByTestId('search-status')).toHaveText('4 matches in 2 notes');

  await input.fill('nothing like this');
  await expect(page.getByTestId('search-status')).toHaveText('No results');
  await expect(page.getByTestId('search-group')).toHaveCount(0);

  // Escape goes back to the tree; the query waits for next time.
  await input.press('Escape');
  await expect(treeRow(page, 'Plano de ação')).toBeVisible();
  await page.keyboard.press('Control+Shift+F');
  await expect(page.getByTestId('search-input')).toHaveValue('nothing like this');
});

test('a click opens the note at the match; Ctrl+click in a new tab; a header folds', async ({
  page,
}) => {
  await page.getByTestId('search').click();
  await page.getByTestId('search-input').fill('ação');
  await expect.poll(() => groups(page)).toHaveLength(2);

  await page.getByTestId('search-line').filter({ hasText: 'Revisar' }).click();
  expect(await layout(page)).toEqual([['Plano de ação*']]);
  await expect(page.locator('.cm-content')).toBeFocused();
  const text = await editorText(page);
  const at = text.indexOf('ação nova');
  expect(await selection(page)).toEqual({ anchor: at, head: at + 4 });

  await page
    .getByTestId('search-line')
    .filter({ hasText: 'graças' })
    .click({ modifiers: ['Control'] });
  expect(await layout(page)).toEqual([['Plano de ação', 'Shopping*']]);
  await expect.poll(async () => (await selection(page)).anchor).toBe('Comprar pão.\n'.length);

  const header = page.getByTestId('search-group').first().locator('.note');
  await header.click();
  await expect(header).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('search-line')).toHaveCount(2);
  await header.click();
  await expect(page.getByTestId('search-line')).toHaveCount(3);
});

test('the options: match case, whole word, regular expression', async ({ page }) => {
  await page.keyboard.press('Control+Shift+F');
  const input = page.getByTestId('search-input');
  await input.fill('ação');
  await expect(page.getByTestId('search-status')).toHaveText('4 matches in 2 notes');
  await page.getByTestId('search-case').click();
  await expect(page.getByTestId('search-status')).toHaveText('2 matches in 1 note');
  await page.getByTestId('search-case').click();

  await input.fill('a');
  await page.getByTestId('search-word').click();
  await expect(page.getByTestId('search-status')).toHaveText('1 match in 1 note');
  await page.getByTestId('search-word').click();

  await page.getByTestId('search-regexp').click();
  await input.fill('^\\w+ ');
  await expect
    .poll(() => lines(page))
    .toEqual([
      { text: 'Comprar pão.', marks: ['Comprar '] },
      { text: 'Revisar a ação nova.', marks: ['Revisar '] },
      { text: 'Nada aqui.', marks: ['Nada '] },
    ]);
  await input.fill('a(b');
  await expect(page.getByTestId('search-status')).toHaveText('Not a valid regular expression');
});

test('the selected words become the query', async ({ page }) => {
  await treeRow(page, 'Plano de ação').click();
  await setCursor(page, 2, 7);
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Control+Shift+F');
  await expect(page.getByTestId('search-input')).toHaveValue('Plano');
  await expect.poll(() => groups(page)).toEqual(['Plano de ação | 1']);
});

test.describe('every search sees the current notes (PLAN 4.7)', () => {
  test('right after an edit', async ({ page }) => {
    await treeRow(page, 'Plano de ação').click();
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('zebra');
    // At once, within the autosave's delay. Leaving the editor saves it (PLAN 4.4) and the search
    // saves pending edits before it reads (PLAN 4.7); either way the search must see the edit.
    await page.keyboard.press('Control+Shift+F');
    await page.keyboard.type('zebra');
    await expect.poll(() => groups(page)).toEqual(['Plano de ação | 1']);
  });

  test('while the results show, an edit to another note joins them', async ({ page }) => {
    await page.keyboard.press('Control+Shift+F');
    await page.getByTestId('search-input').fill('pão');
    await expect.poll(() => groups(page)).toEqual(['Shopping | ideas | 1']);
    // The search view stays; the note is opened with the quick switcher.
    await page.keyboard.press('Control+o');
    await page.getByTestId('switcher-input').fill('Empty');
    await page.getByTestId('switcher-input').press('Enter');
    await expect(page.locator('.cm-content')).toBeFocused();
    await page.keyboard.type('Mais pão.');
    await expect
      .poll(() => groups(page), { timeout: 10_000 })
      .toEqual(['Empty | ideas | 1', 'Shopping | ideas | 1']);
  });

  test('after an import', async ({ page }) => {
    await page.getByTestId('settings').click();
    await page.getByTestId('settings-section-data').click();
    await page.getByTestId('import-files').setInputFiles({
      name: 'Imported.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('Uma ação importada.\n'),
    });
    await page.getByTestId('import-summary').getByRole('button', { name: 'Close' }).click();
    await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
    await page.keyboard.press('Control+Shift+F');
    await page.keyboard.type('ação');
    await expect
      .poll(() => groups(page))
      .toEqual(['Shopping | ideas | 2', 'Imported | 1', 'Plano de ação | 2']);
  });

  test('after a deletion, of a note or of its folder, and after a restore', async ({ page }) => {
    const search = async (): Promise<void> => {
      await page.keyboard.press('Control+Shift+F');
      await page.getByTestId('search-input').fill('');
      await page.getByTestId('search-input').fill('ação');
    };
    await treeRow(page, 'Plano de ação').focus();
    await page.keyboard.press('Delete');
    await search();
    await expect.poll(() => groups(page)).toEqual(['Shopping | ideas | 2']);

    await page.getByTestId('search-input').press('Escape');
    await treeRow(page, 'ideas').focus();
    await page.keyboard.press('Delete');
    await search();
    await expect(page.getByTestId('search-status')).toHaveText('No results');

    await page.getByTestId('trash-button').click();
    await page.getByRole('button', { name: 'Restore ideas' }).click();
    await search();
    await expect.poll(() => groups(page)).toEqual(['Shopping | ideas | 2']);
  });
});

test('at 1,000 matches the search stops and says so', async ({ page }) => {
  await newNote(page, 'Many');
  await setText(page, 'a a a a a a a a a a\n'.repeat(120));
  await page.keyboard.press('Control+Shift+F');
  await page.keyboard.type('a');
  await expect(page.getByTestId('search-capped')).toHaveText(
    'Showing the first 1,000 matches. Add words to the search to narrow it.',
  );
  // The cap counts matches, across notes: every one reported is in "Many" or the others.
  await expect(page.getByTestId('search-status')).toContainText('1000 matches in');
});
