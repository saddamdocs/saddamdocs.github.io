/**
 * Helpers for Playwright tests of the app: start a vault on this device, create and rename items
 * through the interface, and find tree rows. Every helper acts like a user would. A new vault
 * starts with the two guide notes (`GUIDES`) and the folder of the manual's pictures
 * (`GUIDE_FOLDER`); `trashGuides` moves them out of the way.
 */

import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Opens the app in a fresh profile and chooses "Use only on this device for now".
 *
 * @param page - A page with empty storage.
 * @returns Resolves when the shell shows.
 */
export async function startLocal(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Use only on this device for now' }).click();
  await expect(page.getByTestId('shell')).toBeVisible();
}

/** The guide notes every new vault starts with (PLAN 7, M11), in the tree's order. */
export const GUIDES = ['Tamanduá manual', 'Writing in Markdown'] as const;

/**
 * The folder of the manual's pictures every new vault starts with (M11 gate). Folders come first
 * in the tree, and this one sorts before the tests' own folders.
 */
export const GUIDE_FOLDER = 'attachments';

/**
 * Moves the two guide notes and the folder of their pictures to the Trash, for a test that counts every note of the vault (search
 * results, the quick switcher, an export compared with another). A user can do the same.
 *
 * @param page - A page showing the shell.
 * @returns Resolves when none is in the tree.
 */
export async function trashGuides(page: Page): Promise<void> {
  for (const name of [...GUIDES, GUIDE_FOLDER]) {
    await treeRow(page, name).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(treeRow(page, name)).toHaveCount(0);
  }
}

/**
 * Finds a tree row by its exact name.
 *
 * @param page - The page.
 * @param name - The item's name.
 * @returns The row's locator.
 */
export function treeRow(page: Page, name: string): Locator {
  return page.locator('[role="treeitem"]').filter({
    has: page.locator('.name', { hasText: new RegExp(`^${escapeRegExp(name)}$`) }),
  });
}

/** Escapes a string for use inside a regular expression. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Types a name into the field that is open for it and presses Enter: the tree's rename field, or
 * a new note's title above its text (PLAN 4.21, "New notes").
 *
 * @param page - The page.
 * @param name - The new name.
 * @returns Resolves when the field closed, or the title let go of the focus.
 */
export async function typeName(page: Page, name: string): Promise<void> {
  const input = page.locator('input.rename');
  const title = page.locator('[data-testid="note-title"]:focus');
  await expect(input.or(title)).toHaveCount(1);
  if ((await input.count()) > 0) {
    await input.fill(name);
    await input.press('Enter');
    await expect(input).toHaveCount(0);
    return;
  }
  await title.fill(name);
  await title.press('Enter');
  await expect(page.locator('[data-testid="note-title"]:focus')).toHaveCount(0);
}

/**
 * Creates a note with the "New note" button, in the selected folder, and names it.
 *
 * @param page - The page.
 * @param name - The note's name.
 * @returns Resolves when the note shows in the tree.
 */
export async function newNote(page: Page, name: string): Promise<void> {
  await page.getByTestId('new-note').click();
  await typeName(page, name);
  await expect(treeRow(page, name)).toBeVisible();
}

/**
 * Creates a folder with the "New folder" button, in the selected folder, and names it.
 *
 * @param page - The page.
 * @param name - The folder's name.
 * @returns Resolves when the folder shows in the tree.
 */
export async function newFolder(page: Page, name: string): Promise<void> {
  await page.getByTestId('new-folder').click();
  await typeName(page, name);
  await expect(treeRow(page, name)).toBeVisible();
}

/**
 * The tree as text: one line per visible row, indented two spaces per level.
 *
 * @param page - The page.
 * @returns The rows.
 */
export async function treeText(page: Page): Promise<string[]> {
  return page.locator('[role="treeitem"]').evaluateAll((rows) =>
    rows.map((row) => {
      const level = Number(row.getAttribute('aria-level') ?? '1');
      const name = row.querySelector('.name')?.textContent ?? '';
      return `${'  '.repeat(level - 1)}${name}`;
    }),
  );
}

/**
 * Imports a folder from disk through Settings → Data → "Import a folder", then closes the summary
 * and Settings.
 *
 * @param page - The page.
 * @param folder - Absolute path of the folder.
 * @returns Resolves when the dialogs are closed.
 */
export async function importFolder(page: Page, folder: string): Promise<void> {
  await page.getByTestId('settings').click();
  await page.getByTestId('settings-section-data').click();
  await page.getByTestId('import-folder').setInputFiles(folder);
  const summary = page.getByTestId('import-summary');
  await expect(summary).toBeVisible();
  await summary.getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).click();
}
