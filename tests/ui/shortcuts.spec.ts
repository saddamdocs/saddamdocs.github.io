/**
 * M6 UI tests for the keyboard shortcuts of PLAN 4.12 (PLAN 7, M6 acceptance: "every shortcut of
 * an existing feature has a test"): the app-wide ones (`src/lib/app/shortcuts.ts`), the editor's
 * and the tree's. Each app-wide shortcut is also checked to cancel the browser's own action, and
 * none runs while a dialog is open, except saving and the font size. Find, replace and the search
 * across all notes arrived in M7; their behaviour is tested in `find.spec.ts` and
 * `search.spec.ts`, their keys here. The font-size keys (M8) are tested in `appearance.spec.ts`,
 * Alt+C (M9) in `calendar.spec.ts`. Text colour and printing (M10) get their tests with those
 * features.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { GUIDES, newNote, startLocal, treeRow, typeName } from '../support/app.ts';
import { editorText, setText } from '../support/editor.ts';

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

/** The editor of a pane. */
function editorIn(page: Page, pane: number): Locator {
  return page.locator(`[data-pane="${String(pane)}"] .cm-content`);
}

/**
 * Records, for every key press, whether it reached the end of the window's listeners cancelled.
 * Added after the app's own listener, so it runs after it.
 */
async function recordCancelled(page: Page): Promise<void> {
  await page.evaluate(() => {
    const seen: Record<string, boolean> = {};
    (window as unknown as { cancelled: Record<string, boolean> }).cancelled = seen;
    window.addEventListener('keydown', (e) => {
      seen[e.code] = e.defaultPrevented;
    });
  });
}

/** Whether the last press of a key (by code) arrived cancelled. */
async function wasCancelled(page: Page, code: string): Promise<boolean | undefined> {
  return page.evaluate(
    (c) => (window as unknown as { cancelled: Record<string, boolean> }).cancelled[c],
    code,
  );
}

test.beforeEach(async ({ page }) => {
  await startLocal(page);
});

test('Alt+N makes a note, even from the editor and with the sidebar collapsed', async ({
  page,
}) => {
  await newNote(page, 'First');
  await editorIn(page, 0).click();
  await page.keyboard.press('Alt+N');
  await typeName(page, 'Second');
  await expect(treeRow(page, 'Second')).toBeVisible();
  expect(await layout(page)).toEqual([['Second*']]);

  await page.keyboard.press('Control+Backslash');
  await expect(page.getByTestId('sidebar')).toHaveCount(0);
  await page.keyboard.press('Alt+N');
  // PLAN 4.21, 4.22: the name is typed in the note's title; the sidebar stays collapsed.
  await typeName(page, 'Third');
  await expect(page.getByTestId('sidebar-bar')).toBeVisible();
  await page.keyboard.press('Control+Backslash');
  await expect(treeRow(page, 'Third')).toBeVisible();
});

test('Ctrl+\\ collapses and expands the sidebar; Ctrl+, opens the settings', async ({ page }) => {
  await recordCancelled(page);
  await page.keyboard.press('Control+Backslash');
  await expect(page.getByTestId('sidebar')).toHaveCount(0);
  // PLAN 4.22: collapsed, it is a bar, never hidden entirely.
  await expect(page.getByTestId('sidebar-bar')).toBeVisible();
  expect(await wasCancelled(page, 'Backslash')).toBe(true);
  await page.keyboard.press('Control+Backslash');
  await expect(page.getByTestId('sidebar')).toBeVisible();

  await page.keyboard.press('Control+Comma');
  await expect(page.getByTestId('settings-dialog')).toBeVisible();
  expect(await wasCancelled(page, 'Comma')).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-dialog')).toBeHidden();
});

test('Alt+PageDown and Alt+PageUp cycle tabs; Alt+W closes the active one', async ({ page }) => {
  for (const name of ['A', 'B', 'C']) {
    await page.getByTestId('new-tab').click();
    await typeName(page, name);
  }
  expect(await layout(page)).toEqual([['A', 'B', 'C*']]);
  await page.keyboard.press('Alt+PageDown');
  expect(await layout(page)).toEqual([['A*', 'B', 'C']]);
  await page.keyboard.press('Alt+PageUp');
  expect(await layout(page)).toEqual([['A', 'B', 'C*']]);
  await page.keyboard.press('Alt+PageUp');
  expect(await layout(page)).toEqual([['A', 'B*', 'C']]);

  // Alt+W closes, and the focus lands in the editor of the tab that takes over.
  await page.keyboard.press('Alt+W');
  await expect.poll(() => layout(page)).toEqual([['A', 'C*']]);
  await expect(editorIn(page, 0)).toBeFocused();
  await page.keyboard.type('typed');
  await expect.poll(() => editorText(page)).toBe('typed');
});

test('Ctrl+Shift+\\ splits and joins; Alt+1 and Alt+2 move between the panes', async ({ page }) => {
  await recordCancelled(page);
  await page.getByTestId('new-tab').click();
  await typeName(page, 'Left');
  await page.getByTestId('new-tab').click();
  await typeName(page, 'Right');

  // From inside the editor, where CodeMirror would otherwise go to the matching bracket.
  await editorIn(page, 0).click();
  await page.keyboard.press('Control+Shift+Backslash');
  await expect.poll(() => layout(page)).toEqual([['Left*'], ['Right*']]);
  expect(await wasCancelled(page, 'Backslash')).toBe(true);
  await expect(editorIn(page, 1)).toBeFocused();

  await page.keyboard.press('Alt+1');
  await expect(editorIn(page, 0)).toBeFocused();
  await page.keyboard.type('one');
  await page.keyboard.press('Alt+2');
  await expect(editorIn(page, 1)).toBeFocused();
  await page.keyboard.type('two');
  await expect(editorIn(page, 0)).toHaveText('one');
  await expect(editorIn(page, 1)).toHaveText('two');
  await expect(page.getByTestId('status-path')).toHaveText('Right.md');

  await page.keyboard.press('Control+Shift+Backslash');
  await expect.poll(() => layout(page)).toEqual([['Left', 'Right*']]);
});

test('Ctrl+S saves and Ctrl+E switches the mode from outside the editor too', async ({ page }) => {
  await recordCancelled(page);
  await newNote(page, 'Note');
  await setText(page, '**bold**');
  await treeRow(page, 'Note').focus();
  await page.keyboard.press('Control+s');
  expect(await wasCancelled(page, 'KeyS')).toBe(true);
  await expect(page.getByTestId('save-state')).toHaveText('Saved');

  const editor = page.getByTestId('editor');
  await expect(editor).toHaveAttribute('data-mode', 'preview');
  await page.keyboard.press('Control+e');
  await expect(editor).toHaveAttribute('data-mode', 'source');
  expect(await wasCancelled(page, 'KeyE')).toBe(true);
  // In the editor, Ctrl+E is the editor's own: it toggles once, not twice.
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+e');
  await expect(editor).toHaveAttribute('data-mode', 'preview');
});

test('Ctrl+O opens the quick switcher, and the app shortcuts wait while it is open', async ({
  page,
}) => {
  await recordCancelled(page);
  await newNote(page, 'Only');
  await page.keyboard.press('Control+o');
  const switcher = page.getByTestId('quick-switcher');
  await expect(switcher).toBeVisible();
  expect(await wasCancelled(page, 'KeyO')).toBe(true);
  // Alt+N is cancelled (the browser never sees it) but makes no note behind the dialog.
  await page.keyboard.press('Alt+N');
  expect(await wasCancelled(page, 'KeyN')).toBe(true);
  await page.keyboard.press('Control+Backslash');
  await expect(page.getByTestId('sidebar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(switcher).toBeHidden();
  // No note was made behind the dialog: "Only", the two guide notes and their pictures' folder.
  await expect(page.locator('[role="treeitem"]')).toHaveCount(1 + GUIDES.length + 1);
});

test('Ctrl+F, Ctrl+H and Ctrl+Shift+F, in the editor and outside it; Brave does nothing', async ({
  page,
}) => {
  await recordCancelled(page);
  await newNote(page, 'Note');
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+f');
  await expect(page.getByTestId('find-input')).toBeFocused();
  expect(await wasCancelled(page, 'KeyF')).toBe(true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+h');
  await expect(page.getByTestId('replace-input')).toBeVisible();
  expect(await wasCancelled(page, 'KeyH')).toBe(true);
  await page.keyboard.press('Escape');

  await treeRow(page, 'Note').focus();
  await page.keyboard.press('Control+f');
  await expect(page.getByTestId('find-input')).toBeFocused();
  expect(await wasCancelled(page, 'KeyF')).toBe(true);
  await page.keyboard.press('Escape');
  await treeRow(page, 'Note').focus();
  await page.keyboard.press('Control+h');
  await expect(page.getByTestId('replace-input')).toBeVisible();
  expect(await wasCancelled(page, 'KeyH')).toBe(true);

  // Ctrl+Shift+F from the find bar, then from the editor with the sidebar collapsed.
  await page.keyboard.press('Control+Shift+F');
  await expect(page.getByTestId('search-input')).toBeFocused();
  expect(await wasCancelled(page, 'KeyF')).toBe(true);
  await page.getByTestId('search-input').press('Escape');
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+Backslash');
  await expect(page.getByTestId('sidebar')).toHaveCount(0);
  await page.keyboard.press('Control+Shift+F');
  await expect(page.getByTestId('search-input')).toBeFocused();
  expect(await wasCancelled(page, 'KeyF')).toBe(true);
});

test('AltGr (Ctrl+Alt) and the browser’s own keys trigger nothing', async ({ page }) => {
  await newNote(page, 'Note');
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+Alt+n');
  await page.keyboard.press('Control+Alt+w');
  await expect(page.locator('input.rename')).toHaveCount(0);
  expect(await layout(page)).toEqual([['Note*']]);
});

test('the editor’s keys: Ctrl+B, Ctrl+I, Ctrl+K, Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z', async ({
  page,
}) => {
  await newNote(page, 'Note');
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+b');
  await page.keyboard.type('bold');
  await page.keyboard.press('End');
  await page.keyboard.type(' ');
  await page.keyboard.press('Control+i');
  await page.keyboard.type('it');
  await page.keyboard.press('End');
  await page.keyboard.type(' ');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('url');
  const full = '**bold** *it* [url]()';
  await expect.poll(() => editorText(page)).toBe(full);

  // Quick typing may join several steps into one undo step; each undo takes off the end.
  const undone = async (): Promise<void> => {
    await expect.poll(() => editorText(page)).not.toBe(full);
    expect(full.startsWith(await editorText(page))).toBe(true);
  };
  await page.keyboard.press('Control+z');
  await undone();
  await page.keyboard.press('Control+y');
  await expect.poll(() => editorText(page)).toBe(full);
  await page.keyboard.press('Control+z');
  await undone();
  await page.keyboard.press('Control+Shift+Z');
  await expect.poll(() => editorText(page)).toBe(full);
});

test('the tree’s keys: F2 renames, Delete moves to the Trash', async ({ page }) => {
  await newNote(page, 'Old name');
  await treeRow(page, 'Old name').focus();
  await page.keyboard.press('F2');
  await typeName(page, 'New name');
  await expect(treeRow(page, 'New name')).toBeVisible();
  await treeRow(page, 'New name').focus();
  await page.keyboard.press('Delete');
  await expect(treeRow(page, 'New name')).toHaveCount(0);
  await expect(page.getByTestId('snackbar')).toContainText('New name');
});
