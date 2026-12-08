/**
 * M6 UI tests (PLAN 7, M6 acceptance; PLAN 4.6): tab behaviour, splitting, moving tabs between
 * panes, the divider, and the workspace restored after a reload. Also the undo history of a tab,
 * which lasts until the tab closes (PLAN 4.2), and the status bar following the focused pane.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { newNote, startLocal, treeRow, typeName } from '../support/app.ts';
import { nextFrames, withPaneView, withView } from '../support/editor.ts';

/** The tab bar of a pane. */
function bar(page: Page, pane: number): Locator {
  return page.locator(`[data-pane="${String(pane)}"] [role="tablist"]`);
}

/** A tab, found by its note's name, in any pane. */
function tab(page: Page, name: string): Locator {
  return page.locator('[role="tab"]').filter({
    has: page.locator('.label', { hasText: new RegExp(`^${name}$`) }),
  });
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

/** Makes a note with the tab bar's "new note in a new tab" button and names it. */
async function newTab(page: Page, name: string, pane = 0): Promise<void> {
  // Outside the scrolling row of tabs since PLAN 4.6: in the tab bar.
  await bar(page, pane).locator('..').getByTestId('new-tab').click();
  await typeName(page, name);
  await expect(tab(page, name)).toBeVisible();
}

/** The editor of a pane. */
function editorIn(page: Page, pane: number): Locator {
  return page.locator(`[data-pane="${String(pane)}"] .cm-content`);
}

/**
 * Drags with the mouse in small steps, so the browser runs a real HTML5 drag: the drop zones of
 * the panes only appear once the drag has started.
 */
async function drag(page: Page, from: Locator, to: { x: number; y: number }): Promise<void> {
  const box = await from.boundingBox();
  if (box === null) throw new Error('nothing to drag');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

/** The centre of an element on screen, moved by an offset. */
async function pointIn(locator: Locator, dx = 0.5, dy = 0.5): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error('not on screen');
  return { x: box.x + box.width * dx, y: box.y + box.height * dy };
}

/** The width of each pane, in px. */
async function paneWidths(page: Page): Promise<number[]> {
  return page
    .locator('[data-testid="pane"]')
    .evaluateAll((panes) => panes.map((p) => p.getBoundingClientRect().width));
}

test.beforeEach(async ({ page }) => {
  await startLocal(page);
});

test('one tab per note; click, Ctrl+click and middle-click open; middle-click and × close', async ({
  page,
}) => {
  await newTab(page, 'A');
  await newTab(page, 'B');
  await newTab(page, 'C');
  expect(await layout(page)).toEqual([['A', 'B', 'C*']]);

  // A note already open is focused in its tab, not opened again (PLAN 4.6).
  await treeRow(page, 'A').click();
  expect(await layout(page)).toEqual([['A*', 'B', 'C']]);
  await treeRow(page, 'B').click({ button: 'middle' });
  expect(await layout(page)).toEqual([['A', 'B*', 'C']]);

  // A click opens a note in the current tab; Ctrl+click and middle-click open new tabs.
  await newNote(page, 'D');
  await expect.poll(() => layout(page)).toEqual([['A', 'D*', 'C']]);
  await treeRow(page, 'B').click({ modifiers: ['Control'] });
  await expect.poll(() => layout(page)).toEqual([['A', 'D', 'B*', 'C']]);

  // Middle-click and the × close; the neighbour to the right takes over.
  await tab(page, 'D').click({ button: 'middle' });
  await expect.poll(() => layout(page)).toEqual([['A', 'B*', 'C']]);
  await tab(page, 'B').getByRole('button', { name: /Close/ }).click();
  await expect.poll(() => layout(page)).toEqual([['A', 'C*']]);
});

test('tabs reorder by drag within the tab bar', async ({ page }) => {
  await newTab(page, 'A');
  await newTab(page, 'B');
  await newTab(page, 'C');
  await drag(page, tab(page, 'A'), await pointIn(tab(page, 'C'), 0.9));
  await expect.poll(() => layout(page)).toEqual([['B', 'C', 'A*']]);
  await drag(page, tab(page, 'A'), await pointIn(tab(page, 'B'), 0.1));
  await expect.poll(() => layout(page)).toEqual([['A*', 'B', 'C']]);
});

test('the split button moves the active tab right; focus, status bar and title follow', async ({
  page,
}) => {
  await newTab(page, 'Left note');
  await editorIn(page, 0).click();
  await page.keyboard.type('three words here');
  await newTab(page, 'Right note');

  await page.getByTestId('split-button').click();
  await expect.poll(() => layout(page)).toEqual([['Left note*'], ['Right note*']]);
  await expect(page.getByTestId('status-path')).toHaveText('Right note.md');
  await expect(page).toHaveTitle(/^Right note — /);

  // A click in the left pane focuses it: the status bar and the window title follow.
  await editorIn(page, 0).click();
  await expect(page.getByTestId('status-path')).toHaveText('Left note.md');
  await expect(page.getByTestId('word-count')).toHaveText('3 words');
  await expect(page).toHaveTitle(/^Left note — /);

  // A note opened from the tree lands in the focused pane.
  await newNote(page, 'Third');
  await expect.poll(() => layout(page)).toEqual([['Third*'], ['Right note*']]);

  // The split button again closes the split; no tab closes with it.
  await bar(page, 0).locator('..').getByTestId('split-button').click();
  await expect.poll(() => layout(page)).toEqual([['Third*', 'Right note']]);
});

test('"Split right" and "Move to the other pane" from the tab menu; a pane closes with its last tab', async ({
  page,
}) => {
  await newTab(page, 'A');
  await newTab(page, 'B');
  await newTab(page, 'C');
  await tab(page, 'A').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Split right' }).click();
  await expect.poll(() => layout(page)).toEqual([['B', 'C*'], ['A*']]);

  await tab(page, 'B').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Move to the right pane' }).click();
  await expect.poll(() => layout(page)).toEqual([['C*'], ['A', 'B*']]);

  // Moving the last tab out of a pane closes the pane.
  await tab(page, 'C').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Move to the right pane' }).click();
  await expect.poll(() => layout(page)).toEqual([['A', 'B', 'C*']]);

  // Closing a pane's last tab closes that pane.
  await tab(page, 'C').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Split right' }).click();
  await expect.poll(() => layout(page)).toEqual([['A', 'B*'], ['C*']]);
  await tab(page, 'C').getByRole('button', { name: /Close/ }).click();
  await expect.poll(() => layout(page)).toEqual([['A', 'B*']]);
});

test('tabs drag to the right edge to split, and from one pane to the other', async ({ page }) => {
  await newTab(page, 'A');
  await newTab(page, 'B');
  await newTab(page, 'C');

  // Dropped on the right edge of the editor area, a tab splits the view.
  const body = page.locator('[data-pane="0"] .body');
  await drag(page, tab(page, 'A'), await pointIn(body, 0.95, 0.5));
  await expect.poll(() => layout(page)).toEqual([['B', 'C*'], ['A*']]);

  // Dropped on the other pane's tab bar, a tab moves there, at the drop point.
  await drag(page, tab(page, 'B'), await pointIn(tab(page, 'A'), 0.1));
  await expect.poll(() => layout(page)).toEqual([['C*'], ['B*', 'A']]);

  // Dropped on the other pane's body, it goes to the end of that pane's tabs.
  await drag(page, tab(page, 'C'), await pointIn(page.locator('[data-pane="1"] .body'), 0.5, 0.5));
  await expect.poll(() => layout(page)).toEqual([['B', 'A', 'C*']]);
});

test('the divider drags, keeps 320 px per pane, and a double-click sets it back to half', async ({
  page,
}) => {
  await newTab(page, 'A');
  await newTab(page, 'B');
  await page.getByTestId('split-button').click();
  const divider = page.getByTestId('pane-divider');
  const area = await page.getByTestId('split-view').boundingBox();
  if (area === null) throw new Error('no editor area');

  await drag(page, divider, { x: area.x + area.width * 0.7, y: area.y + 200 });
  let [left = 0, right = 0] = await paneWidths(page);
  expect(left / (left + right)).toBeCloseTo(0.7, 1);

  // As far left as it goes: the left pane stops at 320 px.
  await drag(page, divider, { x: area.x + 10, y: area.y + 200 });
  [left = 0] = await paneWidths(page);
  expect(Math.round(left)).toBeGreaterThanOrEqual(319);
  expect(left).toBeLessThan(330);

  await divider.dblclick();
  [left = 0, right = 0] = await paneWidths(page);
  expect(Math.abs(left - right)).toBeLessThan(2);
});

test('the workspace is restored after a reload: panes, divider, tabs, cursors (PLAN 4.6)', async ({
  page,
}) => {
  await newTab(page, 'A');
  await editorIn(page, 0).click();
  await page.keyboard.type('first line\nsecond line\nthird line');
  await newTab(page, 'B');
  await editorIn(page, 0).click();
  await page.keyboard.type('the other note');
  await newTab(page, 'C');
  await tab(page, 'A').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Split right' }).click();
  await expect.poll(() => layout(page)).toEqual([['B', 'C*'], ['A*']]);

  // Cursors: inside "second" in A (right pane); after "other" in B (left pane, active).
  await expect(editorIn(page, 1)).toContainText('second line');
  await withPaneView(page, 1, (view) => view.dispatch({ selection: { anchor: 14 } }), null);
  await tab(page, 'B').click();
  await expect(editorIn(page, 0)).toContainText('the other note');
  await withPaneView(page, 0, (view) => view.dispatch({ selection: { anchor: 9 } }), null);
  const area = await page.getByTestId('split-view').boundingBox();
  if (area === null) throw new Error('no editor area');
  await drag(page, page.getByTestId('pane-divider'), {
    x: area.x + area.width * 0.6,
    y: area.y + 200,
  });
  const before = await paneWidths(page);
  await editorIn(page, 1).click();
  await withPaneView(page, 1, (view) => view.dispatch({ selection: { anchor: 14 } }), null);
  // Positions are written a second after they change; the page's hiding writes them at once.
  await page.waitForTimeout(1200);

  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  await expect.poll(() => layout(page)).toEqual([['B*', 'C'], ['A*']]);
  await expect(editorIn(page, 0)).toContainText('the other note');
  await expect(editorIn(page, 1)).toContainText('second line');
  const after = await paneWidths(page);
  expect(Math.abs((after[0] ?? 0) - (before[0] ?? 0))).toBeLessThan(2);
  expect(await withPaneView(page, 0, (view) => view.state.selection.main.head, null)).toBe(9);
  expect(await withPaneView(page, 1, (view) => view.state.selection.main.head, null)).toBe(14);
  // The focused pane is restored too: the right one.
  await expect(page.getByTestId('status-path')).toHaveText('A.md');
});

/** The number of the line at the top of the focused editor, and its scroll offset. */
async function topLine(page: Page): Promise<{ line: number; scroll: number }> {
  return withView(
    page,
    (view) => {
      const box = view.scrollDOM.getBoundingClientRect();
      const pos = view.posAtCoords({ x: box.left + 100, y: box.top + 40 }, false);
      return { line: view.state.doc.lineAt(pos).number, scroll: view.scrollDOM.scrollTop };
    },
    null,
  );
}

test('a tab shown again comes back to the same line, in a note with tables and images (M11 gate)', async ({
  page,
}) => {
  // The guide has headings, code, tables and formulas, whose drawn heights differ from the
  // estimates of an editor built again: a pixel offset alone lands pages away.
  await treeRow(page, 'Writing in Markdown').click();
  await treeRow(page, 'Tamanduá manual').click({ modifiers: ['Control'] });
  for (const y of [900, 1800, 2800]) {
    await tab(page, 'Writing in Markdown').click();
    await expect(page.locator('.cm-content')).toContainText('Markdown');
    await page.locator('.cm-scroller').evaluate((s, to) => s.scrollTo(0, to), y);
    await nextFrames(page);
    await page.waitForTimeout(200);
    const before = await topLine(page);
    await tab(page, 'Tamanduá manual').click();
    await expect(page.locator('.cm-content')).toContainText('notebook');
    await tab(page, 'Writing in Markdown').click();
    await expect.poll(() => topLine(page).then((t) => t.line)).toBe(before.line);
  }
});

test("a tab's undo history lasts until it closes: across tab switches and pane moves (PLAN 4.2)", async ({
  page,
}) => {
  await newTab(page, 'A');
  await editorIn(page, 0).click();
  await page.keyboard.type('kept');
  await newTab(page, 'B');

  // Back on A, Ctrl+Z still undoes the typing made before the switch.
  await tab(page, 'A').click();
  await editorIn(page, 0).click();
  await page.keyboard.press('Control+z');
  await expect(editorIn(page, 0)).not.toContainText('kept');
  await page.keyboard.press('Control+y');
  await expect(editorIn(page, 0)).toContainText('kept');

  // Moved to the other pane, the tab keeps its history as well. The pause makes the next typing
  // its own undo step (CodeMirror joins input within 500 ms).
  await page.waitForTimeout(600);
  await page.keyboard.type(' more');
  await tab(page, 'A').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Split right' }).click();
  await expect.poll(() => layout(page)).toEqual([['B*'], ['A*']]);
  await editorIn(page, 1).click();
  await page.keyboard.press('Control+z');
  await expect(editorIn(page, 1)).toHaveText('kept');

  // Closed and opened again, the tab starts with no history: the stored text is all there is.
  await tab(page, 'A').getByRole('button', { name: /Close/ }).click();
  await treeRow(page, 'A').click();
  await editorIn(page, 0).click();
  await page.keyboard.press('Control+z');
  await expect(editorIn(page, 0)).toHaveText('kept');
});

test('both panes edit and save at once; each keeps its own text after a reload', async ({
  page,
}) => {
  await newTab(page, 'A');
  await newTab(page, 'B');
  await page.getByTestId('split-button').click();
  await editorIn(page, 0).click();
  await page.keyboard.type('typed in the left pane');
  await editorIn(page, 1).click();
  await page.keyboard.type('typed in the right pane');
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
  await page.reload();
  await expect(editorIn(page, 0)).toHaveText('typed in the left pane');
  await expect(editorIn(page, 1)).toHaveText('typed in the right pane');
});
