/**
 * M3a sync tests in the browser (PLAN 8, "Sync tests"): two Playwright contexts with separate
 * storage are two devices, using the emulator build (port 4174), whose database is the local
 * emulator. A starts a synced vault, B connects with the key and the passphrase.
 *
 * Covers the budgets of PLAN 5.8 and R5 for an open note, a remote edit that Ctrl+Z on B does not
 * undo, an image pasted on A appearing in B's open note (M5), edits reaching a note in B's unfocused
 * pane and in a tab not showing (M6), a change found by a search on the other device (M7), the
 * theme, font and size set on A applying on B (M8), a rename
 * reaching the tree, offline changes uploading on reconnecting, and I6 checked by intercepting
 * every request.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { EMULATOR_PORT } from '../../playwright.config.ts';
import { startLocal, treeRow, typeName } from '../support/app.ts';
import { RULES, loadRules } from '../support/emulator.ts';

const APP = `http://127.0.0.1:${String(EMULATOR_PORT)}/`;
const PASSPHRASE = 'quatro palavras ao acaso para testar';

/** A 16 × 16 PNG from the import fixtures, as base64, to paste. */
const PNG = readFileSync(
  fileURLToPath(new URL('../fixtures/import/source/images/img.png', import.meta.url)),
).toString('base64');

/** A device: a browser context, its page, and every request it sent to the database. */
interface Device {
  context: BrowserContext;
  page: Page;
  requests: string[];
}

/** Every device of the running test, for the I6 check after it. */
const devicesOfTest: Device[] = [];

async function newDevice(browser: Browser, tall = false): Promise<Device> {
  // A tall window keeps every line of a long note drawn: CodeMirror draws only what is in view.
  const context = await browser.newContext({
    baseURL: APP,
    ...(tall ? { viewport: { width: 1280, height: 2000 } } : {}),
  });
  const page = await context.newPage();
  const requests: string[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith('http://127.0.0.1:9000/')) requests.push(r.url());
  });
  const device = { context, page, requests };
  devicesOfTest.push(device);
  return device;
}

// I6 over the whole suite (PLAN 8): every request any device sent to the database went to
// `/tamandua/<a 32-character key>`, the branch itself or a path below it.
test.afterEach(() => {
  const branch = /^http:\/\/127\.0\.0\.1:9000\/tamandua\/[A-Za-z0-9]{32}(\.json|\/)/;
  for (const d of devicesOfTest.splice(0))
    for (const url of d.requests) expect(url, url).toMatch(branch);
});

/** A starts a synced vault from the welcome screen and returns the key it shows. */
async function startVault(device: Device): Promise<string> {
  const { page } = device;
  await page.goto(APP);
  await page.getByRole('button', { name: 'Start a new synced vault' }).click();
  await page.getByTestId('passphrase').fill(PASSPHRASE);
  await page.getByTestId('passphrase-again').fill(PASSPHRASE);
  await page.getByTestId('device-name').fill('Device A');
  await page.getByTestId('sync-submit').click();
  const key = ((await page.getByTestId('sync-key').textContent()) ?? '').replace(/\s/g, '');
  expect(key).toMatch(/^[A-Za-z0-9]{32}$/);
  await page.getByTestId('key-done').click();
  await expect(page.getByTestId('shell')).toBeVisible();
  return key;
}

/** B connects with the key and the passphrase. */
async function connect(device: Device, key: string): Promise<void> {
  const { page } = device;
  await page.goto(APP);
  await page.getByRole('button', { name: 'Connect to my vault' }).click();
  await page.getByTestId('sync-key-input').fill(key.replace(/(.{4})/g, '$1 '));
  await page.getByTestId('passphrase').fill(PASSPHRASE);
  await page.getByTestId('device-name').fill('Device B');
  await page.getByTestId('sync-submit').click();
  await expect(page.getByTestId('shell')).toBeVisible();
}

test.beforeAll(async () => {
  await loadRules('demo-tamandua-default-rtdb', RULES);
});

test('a note typed on A appears on B, in place, and Ctrl+Z on B does not undo it @brave', async ({
  browser,
}) => {
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  const key = await startVault(a);
  await a.page.getByTestId('new-note').click();
  await typeName(a.page, 'Partilhada');
  await a.page.locator('.cm-content').click();
  await a.page.keyboard.type('Primeira linha.');
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });

  await connect(b, key);
  await treeRow(b.page, 'Partilhada').click();
  await expect(b.page.locator('.cm-content')).toHaveText('Primeira linha.');
  await b.page.locator('.cm-content').click();
  await b.page.keyboard.press('Control+End');
  await b.page.keyboard.type(' B');
  await expect(b.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await expect(a.page.locator('.cm-content')).toHaveText('Primeira linha. B', { timeout: 10_000 });

  // A types; B shows it within the budget: 3 s to the database, 2 s more to an open note (R5).
  await a.page.locator('.cm-content').click();
  await a.page.keyboard.press('Control+End');
  const typedAt = Date.now();
  await a.page.keyboard.type(' Segunda.');
  await expect(b.page.locator('.cm-content')).toHaveText('Primeira linha. B Segunda.', {
    timeout: 6000,
  });
  expect(Date.now() - typedAt).toBeLessThan(6000);

  // Ctrl+Z on B undoes B's own " B", never A's " Segunda." (PLAN 6.2).
  await b.page.locator('.cm-content').click();
  await b.page.keyboard.press('Control+z');
  await expect(b.page.locator('.cm-content')).toHaveText('Primeira linha. Segunda.');

  // I6: every request went to /tamandua/<key> on the emulator: the branch itself (the multi-path
  // upload of PLAN 5.8) or a path below it.
  const mine = new RegExp(`^http://127\\.0\\.0\\.1:9000/tamandua/${key}(\\.json|/)`);
  for (const url of [...a.requests, ...b.requests]) expect(url, url).toMatch(mine);
  await a.context.close();
  await b.context.close();
});

test('edits from A reach B in the unfocused pane and in a tab not showing (PLAN 4.6, M6)', async ({
  browser,
}) => {
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  const key = await startVault(a);
  const editorA = a.page.locator('.cm-content');
  for (const [name, text] of [
    ['Shown', 'shown text'],
    ['Hidden', 'line one\nline two\nline three\nline four\nline five'],
    ['Other', 'other'],
  ] as const) {
    await a.page.getByTestId('new-note').click();
    await typeName(a.page, name);
    await editorA.click();
    await a.page.keyboard.type(text);
  }
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });

  // B: "Shown" in the left pane, "Hidden" in the focused right pane.
  await connect(b, key);
  const left = b.page.locator('[data-pane="0"] .cm-content');
  const right = b.page.locator('[data-pane="1"] .cm-content');
  await treeRow(b.page, 'Shown').click();
  await b.page.getByTestId('split-button').click();
  await treeRow(b.page, 'Hidden').click();
  await expect(right).toContainText('line five');

  // A edits "Shown": B's left pane, which does not have the focus, shows it in place.
  await treeRow(a.page, 'Shown').click();
  await editorA.click();
  await a.page.keyboard.press('Control+End');
  await a.page.keyboard.type(' A');
  await expect(left).toHaveText('shown text A', { timeout: 6000 });

  // B edits the first line of "Hidden", then shows another tab in its place.
  await treeRow(a.page, 'Hidden').click();
  await right.click();
  await b.page.keyboard.press('Control+Home');
  await b.page.keyboard.type('B ');
  await expect(right).toContainText('B line one');
  await treeRow(b.page, 'Other').click({ modifiers: ['Control'] });
  await expect(right).toHaveText('other');

  // A, with "Hidden" open, gets B's edit and adds to the last line.
  await expect(editorA).toContainText('B line one', { timeout: 6000 });
  await editorA.click();
  await a.page.keyboard.press('Control+End');
  await a.page.keyboard.type(' A');
  // Ctrl+S saves and uploads at once (PLAN 4.12); the chip reads "Synced" once it is up.
  await a.page.keyboard.press('Control+s');
  await a.page.waitForTimeout(1000);
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });

  // A change to a note not open is caught up within 20 s, or at once when the window regains the
  // focus (PLAN 5.8), which is what a person switching back to B does.
  await b.page.waitForTimeout(1000);
  await b.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await b.page.waitForTimeout(1000);

  // B shows the tab: both edits are there, and Ctrl+Z undoes B's own edit, never A's.
  await b.page.locator('[data-pane="1"] [role="tab"]', { hasText: 'Hidden' }).click();
  await expect(right).toContainText('line five A');
  await expect(right).toContainText('B line one');
  await right.click();
  await b.page.keyboard.press('Control+z');
  await expect(right).not.toContainText('B line one');
  await expect(right).toContainText('line five A');
  await a.context.close();
  await b.context.close();
});

test('an image pasted on A appears on B, in the open note (PLAN 7, M5) @brave', async ({
  browser,
}) => {
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  const key = await startVault(a);
  await a.page.getByTestId('new-note').click();
  await typeName(a.page, 'Imagens');
  await a.page.locator('.cm-content').click();
  await a.page.keyboard.type('Foto:');
  await a.page.keyboard.press('Enter');
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await connect(b, key);
  await treeRow(b.page, 'Imagens').click();
  await expect(b.page.locator('.cm-content')).toHaveText('Foto:');

  // A pastes an image at the end of the note; the link and the file both upload.
  await a.page.locator('.cm-content').evaluate((content, base64) => {
    const data = new DataTransfer();
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    data.items.add(new File([bytes], 'image.png', { type: 'image/png' }));
    content.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, PNG);
  await expect(a.page.locator('.cm-content')).toContainText(/pasted-\d{8}-\d{6}\.png/);

  // B draws it in the open note, once the link and the bytes have arrived (in either order).
  const img = b.page.locator('.cm-lp-image img');
  await expect(img).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(() => img.evaluate((i) => (i as HTMLImageElement).naturalWidth), { timeout: 5000 })
    .toBe(16);
  await a.context.close();
  await b.context.close();
});

test("a rename on A reaches B's tree; changes made offline upload on reconnecting", async ({
  browser,
}) => {
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  const key = await startVault(a);
  await a.page.getByTestId('new-note').click();
  await typeName(a.page, 'Antes');
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await connect(b, key);
  await expect(treeRow(b.page, 'Antes')).toBeVisible();
  // B has the note open: its title follows the rename too (PLAN 4.21).
  await treeRow(b.page, 'Antes').click();
  await expect(b.page.getByTestId('note-title')).toHaveValue('Antes');

  await treeRow(a.page, 'Antes').press('F2');
  await typeName(a.page, 'Depois');
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  // The tree follows within 30 s, and at once when the window regains focus (PLAN 4.5).
  await b.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(treeRow(b.page, 'Depois')).toBeVisible({ timeout: 5000 });
  await expect(b.page.getByTestId('note-title')).toHaveValue('Depois');

  // Offline on A: the change waits and the chip counts it; back online, it uploads.
  await a.context.setOffline(true);
  await treeRow(a.page, 'Depois').click();
  await a.page.locator('.cm-content').click();
  await a.page.keyboard.type('Escrito sem rede.');
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Offline · 1 waiting', {
    timeout: 5000,
  });
  await a.context.setOffline(false);
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await b.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await treeRow(b.page, 'Depois').click();
  await expect(b.page.locator('.cm-content')).toHaveText('Escrito sem rede.', { timeout: 5000 });
  await a.context.close();
  await b.context.close();
});

test('a wrong passphrase is refused before anything is downloaded', async ({ browser }) => {
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  const key = await startVault(a);
  await b.page.goto(APP);
  await b.page.getByRole('button', { name: 'Connect to my vault' }).click();
  await b.page.getByTestId('sync-key-input').fill(key);
  await b.page.getByTestId('passphrase').fill('this is not the passphrase');
  await b.page.getByTestId('sync-submit').click();
  await expect(b.page.getByRole('alert')).toHaveText('The passphrase does not open this vault.');
  expect(b.requests.filter((u) => u.includes('/items'))).toEqual([]);
  await a.context.close();
  await b.context.close();
});

/** A note named `name` on A with `text`, synced, and open on both A and B. */
async function sharedOpenNote(browser: Browser, name: string, text: string) {
  const a = await newDevice(browser, true);
  const b = await newDevice(browser, true);
  const key = await startVault(a);
  await a.page.getByTestId('new-note').click();
  await typeName(a.page, name);
  await a.page.locator('.cm-content').click();
  await a.page.keyboard.insertText(text);
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await connect(b, key);
  await treeRow(b.page, name).click();
  await expect(b.page.locator('.cm-line')).toHaveCount(text.split('\n').length);
  return { a, b };
}

/** The tree row of a conflict copy of the note "Mesma". */
function conflictRow(page: Page) {
  return page.locator('[role="treeitem"] .name', { hasText: /^Mesma \(conflict / });
}

/** The open editor's whole text, line breaks included. */
function editorText(page: Page): Promise<string> {
  return page
    .locator('.cm-content')
    .evaluate((el) => [...el.querySelectorAll('.cm-line')].map((l) => l.textContent).join('\n'));
}

/** Puts the cursor at the end of a line (1-based) of the open editor. */
async function endOfLine(page: Page, line: number): Promise<void> {
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+Home');
  for (let i = 1; i < line; i += 1) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
}

test('open on both, offline edits to line 2 and line 40 merge in place, with no banner', async ({
  browser,
}) => {
  const lines = Array.from({ length: 40 }, (_, i) => `line ${String(i + 1)}`);
  const { a, b } = await sharedOpenNote(browser, 'Quarenta', lines.join('\n'));
  await a.context.setOffline(true);
  await b.context.setOffline(true);
  await endOfLine(a.page, 2);
  await a.page.keyboard.type(' from A');
  await endOfLine(b.page, 40);
  await b.page.keyboard.type(' from B');
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Offline · 1 waiting', {
    timeout: 5000,
  });
  await expect(b.page.getByTestId('sync-chip')).toHaveText('Offline · 1 waiting', {
    timeout: 5000,
  });
  await a.context.setOffline(false);
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await b.context.setOffline(false);
  await expect(b.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await a.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const both = lines.map((l, i) => (i === 1 ? `${l} from A` : i === 39 ? `${l} from B` : l));
  await expect.poll(() => editorText(a.page), { timeout: 10_000 }).toBe(both.join('\n'));
  await expect.poll(() => editorText(b.page), { timeout: 10_000 }).toBe(both.join('\n'));
  // B merged into its open editor; Ctrl+Z there undoes only B's own typing (PLAN 6.2).
  await b.page.locator('.cm-content').click();
  await b.page.keyboard.press('Control+z');
  await expect
    .poll(() => editorText(b.page))
    .toBe(lines.map((l, i) => (i === 1 ? `${l} from A` : l)).join('\n'));
  for (const d of [a, b]) await expect(d.page.getByTestId('conflict-banner')).toHaveCount(0);
  await a.context.close();
  await b.context.close();
});

test('open on both, offline edits to the same line: a conflict copy and its banner', async ({
  browser,
}) => {
  const { a, b } = await sharedOpenNote(browser, 'Mesma', 'one line');
  await a.context.setOffline(true);
  await b.context.setOffline(true);
  await endOfLine(a.page, 1);
  await a.page.keyboard.type(' A');
  await endOfLine(b.page, 1);
  await b.page.keyboard.type(' B');
  await expect(b.page.getByTestId('sync-chip')).toHaveText('Offline · 1 waiting', {
    timeout: 5000,
  });
  await a.context.setOffline(false);
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await b.context.setOffline(false);
  // B lost the race: it keeps its own text and shows the banner (PLAN 4.5).
  const banner = b.page.getByTestId('conflict-banner');
  await expect(banner).toBeVisible({ timeout: 10_000 });
  if (process.env.SCREENSHOT_DIR !== undefined)
    await b.page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/conflict-banner.png` });
  expect(await editorText(b.page)).toBe('one line B');
  await expect(conflictRow(b.page)).toBeVisible();
  await banner.getByRole('button', { name: 'Open the other version' }).click();
  await expect.poll(() => editorText(b.page)).toBe('one line A');
  // Once B has uploaded the copy too, A catches up: the note holds B's text and the copy holds
  // A's; nothing is lost (I5).
  await expect(b.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await a.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(() => editorText(a.page), { timeout: 10_000 }).toBe('one line B');
  await expect(conflictRow(a.page)).toBeVisible({ timeout: 10_000 });
  await a.context.close();
  await b.context.close();
});

test("two uploads to one open note within a second: each shows the other's edit", async ({
  browser,
}) => {
  const { a, b } = await sharedOpenNote(browser, 'Corrida', 'first\nsecond\nthird');
  await endOfLine(a.page, 1);
  await a.page.keyboard.type(' (A)');
  await endOfLine(b.page, 3);
  await b.page.keyboard.type(' (B)');
  // Ctrl+S uploads at once (PLAN 4.4): both within a second.
  await a.page.keyboard.press('Control+s');
  await b.page.keyboard.press('Control+s');
  const both = 'first (A)\nsecond\nthird (B)';
  await expect.poll(() => editorText(a.page), { timeout: 6000 }).toBe(both);
  await expect.poll(() => editorText(b.page), { timeout: 6000 }).toBe(both);
  await a.context.close();
  await b.context.close();
});

test('a note open on B and deleted on A closes on B, and Undo brings it back', async ({
  browser,
}) => {
  const { a, b } = await sharedOpenNote(browser, 'Apagada', 'some text');
  await treeRow(a.page, 'Apagada').click({ button: 'right' });
  await a.page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  // The open note on B catches up within 250 ms (PLAN 5.8): its tab closes and B is told.
  const snack = b.page.getByText('“Apagada” was deleted on another device');
  await expect(snack).toBeVisible({ timeout: 10_000 });
  await expect(b.page.getByTestId('editor')).toHaveCount(0);
  await b.page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => editorText(b.page), { timeout: 5000 }).toBe('some text');
  await expect(treeRow(b.page, 'Apagada')).toBeVisible();
  await a.context.close();
  await b.context.close();
});

/** Opens Settings → Sync. */
async function openSyncSettings(page: Page): Promise<void> {
  await page.getByTestId('settings').click();
  await page
    .getByTestId('settings-dialog')
    .getByRole('button', { name: 'Sync', exact: true })
    .click();
}

test('a device with notes of its own connects from Settings: both vaults merge, nothing lost', async ({
  browser,
}) => {
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  const key = await startVault(a);
  await a.page.getByTestId('new-note').click();
  await typeName(a.page, 'Do cofre');
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  // B has used the app without sync and has a note of its own.
  await startLocal(b.page);
  await b.page.getByTestId('new-note').click();
  await typeName(b.page, 'Só do B');
  await openSyncSettings(b.page);
  await b.page.getByTestId('connect-instead').click();
  const form = b.page.getByTestId('settings-dialog');
  await form.getByTestId('sync-key-input').fill(key);
  await form.getByTestId('passphrase').fill(PASSPHRASE);
  await form.getByTestId('device-name').fill('Device B');
  await form.getByTestId('sync-submit').click();
  await expect(form.getByTestId('settings-key')).toBeVisible({ timeout: 15_000 });
  await form.getByRole('button', { name: 'Close' }).click();
  await expect(treeRow(b.page, 'Do cofre')).toBeVisible({ timeout: 10_000 });
  await expect(treeRow(b.page, 'Só do B')).toBeVisible();
  await expect(b.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await a.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(treeRow(a.page, 'Só do B')).toBeVisible({ timeout: 10_000 });
  await a.context.close();
  await b.context.close();
});

test('Settings → Sync: check, forget and resume the passphrase, then disconnect', async ({
  browser,
}) => {
  const a = await newDevice(browser);
  await startVault(a);
  const { page } = a;
  await openSyncSettings(page);
  const dialog = page.getByTestId('settings-dialog');
  await expect(dialog.getByTestId('estimate')).toContainText("of the free plan's 1 GB");
  if (process.env.SCREENSHOT_DIR !== undefined)
    await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/settings-sync.png` });
  await dialog.getByTestId('check-passphrase').fill('a wrong passphrase, long enough');
  await dialog.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(dialog.getByTestId('check-result')).toHaveText(
    'The passphrase does not open this vault.',
  );
  await dialog.getByTestId('check-passphrase').fill(PASSPHRASE);
  await dialog.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(dialog.getByTestId('check-result')).toHaveText('The passphrase is right.');
  // Forget: sync pauses until the passphrase is typed again.
  await dialog.getByTestId('forget').click();
  await expect(page.getByTestId('sync-chip')).toHaveText('Paused · passphrase needed');
  await dialog.getByTestId('resume-passphrase').fill(PASSPHRASE);
  await dialog.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  // A reload keeps it running: the derived key is stored again.
  await page.reload();
  await expect(page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await openSyncSettings(page);
  await dialog.getByTestId('disconnect').click();
  await page.getByTestId('confirm').getByRole('button', { name: 'Disconnect this device' }).click();
  await expect(page.getByTestId('sync-chip')).toHaveCount(0);
  await expect(dialog.getByTestId('connect-instead')).toBeVisible();
  await a.context.close();
});

test('Move to a new key: A moves, B shows Moved, connects with the new key and merges (PLAN 6.3)', async ({
  browser,
}) => {
  const NEW_PASSPHRASE = 'outra frase secreta para a nova chave';
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  const key = await startVault(a);
  await a.page.getByTestId('new-note').click();
  await typeName(a.page, 'Antes da mudança');
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await connect(b, key);
  await expect(treeRow(b.page, 'Antes da mudança')).toBeVisible();

  await openSyncSettings(a.page);
  const dialog = a.page.getByTestId('settings-dialog');
  await dialog.getByTestId('move-key').click();
  await dialog.getByTestId('passphrase').fill(NEW_PASSPHRASE);
  await dialog.getByTestId('passphrase-again').fill(NEW_PASSPHRASE);
  if (process.env.SCREENSHOT_DIR !== undefined)
    await a.page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/move-key-form.png` });
  await dialog.getByTestId('sync-submit').click();
  const newKey = (
    (await dialog.getByTestId('sync-key').textContent({ timeout: 15_000 })) ?? ''
  ).replace(/\s/g, '');
  expect(newKey).toMatch(/^[A-Za-z0-9]{32}$/);
  expect(newKey).not.toBe(key);
  await expect(dialog.getByTestId('move-status')).toHaveText(
    'The vault is under the new key, and your other devices will be told.',
  );
  if (process.env.SCREENSHOT_DIR !== undefined)
    await a.page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/move-key-done.png` });
  await dialog.getByTestId('key-done').click();
  await expect(dialog.getByTestId('settings-key')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });

  // B learns of the move at its next catch-up and stops; a note made now waits on B.
  await b.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(b.page.getByTestId('sync-chip')).toHaveText('Moved · new key needed', {
    timeout: 10_000,
  });
  await b.page.getByTestId('new-note').click();
  await typeName(b.page, 'Feita no B depois');
  await openSyncSettings(b.page);
  const form = b.page.getByTestId('settings-dialog');
  await expect(form.getByText('Your vault moved to a new key')).toBeVisible();
  if (process.env.SCREENSHOT_DIR !== undefined)
    await b.page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/moved-connect.png` });
  await form.getByTestId('sync-key-input').fill(newKey);
  await form.getByTestId('passphrase').fill(NEW_PASSPHRASE);
  await form.getByTestId('device-name').fill('Device B');
  await form.getByTestId('sync-submit').click();
  await expect(form.getByTestId('settings-key')).toBeVisible({ timeout: 15_000 });
  await form.getByRole('button', { name: 'Close' }).click();
  await expect(b.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await expect(treeRow(b.page, 'Antes da mudança')).toHaveCount(1);
  await a.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(treeRow(a.page, 'Feita no B depois')).toBeVisible({ timeout: 10_000 });
  await expect(treeRow(a.page, 'Antes da mudança')).toHaveCount(1);
  // A reload keeps A on the new key.
  await a.page.reload();
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });
  await a.context.close();
  await b.context.close();
});

test('Settings → Data: Remove all data from this device brings back the welcome screen', async ({
  browser,
}) => {
  const a = await newDevice(browser);
  await startLocal(a.page);
  await a.page.getByTestId('new-note').click();
  await typeName(a.page, 'Para apagar');
  await a.page.getByTestId('settings').click();
  await a.page
    .getByTestId('settings-dialog')
    .getByRole('button', { name: 'Data', exact: true })
    .click();
  await a.page.getByTestId('remove-all').click();
  await a.page.getByTestId('confirm').getByRole('button', { name: 'Remove' }).click();
  await expect(a.page.getByRole('button', { name: 'Use only on this device for now' })).toBeVisible(
    {
      timeout: 10_000,
    },
  );
  await a.context.close();
});

test('a change synced from A is found by a search on B (PLAN 4.7, M7)', async ({ browser }) => {
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  const key = await startVault(a);
  await a.page.getByTestId('new-note').click();
  await typeName(a.page, 'Remota');
  await a.page.locator('.cm-content').click();
  await a.page.keyboard.type('Primeira.');
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });

  await connect(b, key);
  await expect(treeRow(b.page, 'Remota')).toBeVisible();
  await b.page.keyboard.press('Control+Shift+F');
  const input = b.page.getByTestId('search-input');
  await input.fill('zebra');
  await expect(b.page.getByTestId('search-status')).toHaveText('No results');

  // A adds the word to a note B does not have open.
  await a.page.locator('.cm-content').click();
  await a.page.keyboard.press('Control+End');
  await a.page.keyboard.type(' zebra');
  await a.page.keyboard.press('Control+s');
  await a.page.waitForTimeout(1000);
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });

  // B catches up at once when its window regains the focus (PLAN 5.8). The results on screen
  // follow by themselves, and a new search finds it too.
  await b.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const group = b.page.getByTestId('search-group').filter({ hasText: 'Remota' });
  await expect(group).toBeVisible({ timeout: 10_000 });
  await input.fill('');
  await input.fill('zebra');
  await expect(b.page.getByTestId('search-line')).toHaveText(['Primeira. zebra']);
  await a.context.close();
  await b.context.close();
});

test('appearance and editor settings changed on A apply on B, at once (PLAN 4.2, 4.9, 4.21, M8)', async ({
  browser,
}) => {
  const a = await newDevice(browser);
  const b = await newDevice(browser);
  const key = await startVault(a);
  const fontSize = (page: Page) =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-size'));
  const paper = (page: Page) =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--paper'));
  const noteFont = (page: Page) =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-text'));

  await a.page.keyboard.press('Control+Comma');
  await a.page.getByTestId('theme-tamandua').click();
  await a.page.getByTestId('font-merriweather').check();
  await a.page.getByTestId('font-size').fill('19');
  // An editor setting too (PLAN 4.2).
  await a.page.getByTestId('settings-section-editor').click();
  await a.page.getByTestId('strike-checked').check();
  await a.page.getByTestId('show-note-title').uncheck();
  await a.page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).last().click();
  await expect(a.page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 10_000 });

  // B connects and takes A's appearance.
  await connect(b, key);
  await expect.poll(() => paper(b.page)).toBe('#FCFCFD');
  expect(await noteFont(b.page)).toContain('Merriweather');
  expect(await fontSize(b.page)).toBe('19px');
  expect(
    await b.page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--done-decoration'),
    ),
  ).toBe('line-through');
  await b.page.keyboard.press('Control+Comma');
  await b.page.getByTestId('settings-section-editor').click();
  await expect(b.page.getByTestId('show-note-title')).not.toBeChecked();
  await b.page.getByTestId('settings-dialog').getByRole('button', { name: 'Close' }).last().click();

  // A later change reaches B while it is open, with no reload.
  await a.page.keyboard.press('Alt+Equal');
  await expect.poll(() => fontSize(a.page)).toBe('20px');
  // A uploads a moment later, and its chip can still say Synced before the change is queued, so
  // B is brought to the front on each look: a settings change from the stream alone waits 20 s.
  await expect
    .poll(
      async () => {
        await b.page.evaluate(() => window.dispatchEvent(new Event('focus')));
        return fontSize(b.page);
      },
      { timeout: 10_000, intervals: [500] },
    )
    .toBe('20px');
  await a.context.close();
  await b.context.close();
});
