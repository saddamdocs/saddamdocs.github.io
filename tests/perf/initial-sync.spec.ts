/**
 * The initial-sync budget of PLAN 8 ("Budgets"): a device connects to a vault of 5,000 notes with
 * about 25 MB of text. Budget: 60 s or less over broadband, with progress, and no task over 50 ms.
 *
 * The vault is sealed in Node with the app's own record format and written to the emulator in one
 * request; a fresh browser profile then connects with "Connect to my vault". The time from pressing
 * Connect to the chip's "Synced", and every long task the page reports (PerformanceObserver), are
 * written to `test-results/initial-sync.json`. Run with `npm run test:perf`; it is not part of CI.
 * The emulator on this machine stands in for broadband: Felipe's own measurement against the test
 * database is a manual check.
 */

import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { EMULATOR_PORT } from '../../playwright.config.ts';
import { RULES, loadRules, randomKey, rest } from '../support/emulator.ts';
import { deriveKey, makeCheck, newSalt, toBase64 } from '../../src/lib/sync/crypto.ts';
import { SV, encodeItem } from '../../src/lib/sync/format.ts';
import { newRecord } from '../../src/lib/vault/records.ts';

const NS = 'demo-tamandua-default-rtdb';
const NOTES = Number(process.env.PERF_NOTES ?? '5000');
const PASSPHRASE = 'quatro palavras ao acaso para testar';
const APP = `http://127.0.0.1:${String(EMULATOR_PORT)}/`;

test('initial sync of a 5,000-note vault', async ({ browser }) => {
  test.setTimeout(15 * 60_000);
  await loadRules(NS, RULES);
  const key = randomKey();
  const salt = newSalt();
  const cryptoKey = await deriveKey(PASSPHRASE, salt);
  const info = { format: 1, salt: toBase64(salt), check: await makeCheck(cryptoKey), created: SV };
  expect((await rest('PUT', `/tamandua/${key}/info`, info, { ns: NS })).status).toBe(200);

  // 100 folders of 50 notes, about 5 KB of text each.
  const items: Record<string, unknown> = {};
  const line = 'Uma linha de texto de exemplo para medir a sincronização inicial do cofre. ';
  const now = Date.now();
  let textBytes = 0;
  for (let f = 0; f < NOTES / 50; f += 1) {
    const folder = newRecord(
      {
        id: `perf${String(f).padStart(6, '0')}0000000000`,
        kind: 'folder',
        name: `pasta ${String(f)}`,
        parent: '',
      },
      now,
      'perf',
    );
    items[folder.id] = { ...(await encodeItem(cryptoKey, folder, null, 1)), ts: now };
    for (let n = 0; n < 50; n += 1) {
      const id = `perf${String(f).padStart(6, '0')}${String(n + 1).padStart(10, '0')}`;
      const text = `# Nota ${String(n)}\n\n${line.repeat(66)}\n`;
      textBytes += text.length;
      const note = newRecord(
        { id, kind: 'note', name: `nota ${String(n)}`, parent: folder.id, size: text.length },
        now,
        'perf',
      );
      items[id] = { ...(await encodeItem(cryptoKey, note, text, 1)), ts: now + n };
    }
  }
  const put = await rest('PUT', `/tamandua/${key}/items`, items, { ns: NS, owner: true });
  expect(put.status).toBe(200);

  const context = await browser.newContext({ baseURL: APP });
  await context.addInitScript(() => {
    const w = window as unknown as { longTasks: number[] };
    w.longTasks = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) w.longTasks.push(entry.duration);
    }).observe({ type: 'longtask', buffered: true });
  });
  const page = await context.newPage();
  await page.goto(APP);
  await page.getByRole('button', { name: 'Connect to my vault' }).click();
  await page.getByTestId('sync-key-input').fill(key);
  await page.getByTestId('passphrase').fill(PASSPHRASE);
  await page.getByTestId('device-name').fill('Perf');
  // Only the tasks of the connection count, not the page's start-up.
  await page.evaluate(() => {
    (window as unknown as { longTasks: number[] }).longTasks = [];
  });
  const started = Date.now();
  await page.getByTestId('sync-submit').click();
  let sawProgress = false;
  page.on('console', () => undefined);
  await expect(async () => {
    if ((await page.getByRole('status').count()) > 0) sawProgress = true;
    await expect(page.getByTestId('sync-chip')).toHaveText('Synced', { timeout: 500 });
  }).toPass({ timeout: 14 * 60_000, intervals: [200] });
  const seconds = (Date.now() - started) / 1000;
  const longTasks = await page.evaluate(
    () => (window as unknown as { longTasks: number[] }).longTasks,
  );
  const rows = await page.locator('[role="treeitem"]').count();
  // Proof that everything arrived: the items stored in this profile's IndexedDB.
  const stored = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('tamandua-next');
        open.onsuccess = () => {
          const count = open.result.transaction('items').objectStore('items').count();
          count.onsuccess = () => resolve(count.result);
          count.onerror = () => reject(new Error('count failed'));
        };
        open.onerror = () => reject(new Error('open failed'));
      }),
  );
  const result = {
    notes: NOTES,
    textMB: +(textBytes / 1024 / 1024).toFixed(1),
    seconds: +seconds.toFixed(1),
    longTasks: longTasks.length,
    longestTaskMs: Math.round(Math.max(0, ...longTasks)),
    tasksOver50ms: longTasks.filter((d) => d > 50).length,
    sawProgress,
    treeRows: rows,
    itemsStored: stored,
  };
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/initial-sync.json', `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result));
  // Every folder and note, plus the settings item.
  expect(stored).toBeGreaterThanOrEqual(NOTES + NOTES / 50);
  await context.close();
});
