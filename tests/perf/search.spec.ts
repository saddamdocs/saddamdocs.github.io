/**
 * The search budgets of PLAN 8 ("Budgets"), measured in M7:
 *
 * - 500 notes with 2.5 MB of text, two and a half times the expected vault: first results within
 *   150 ms and complete within 500 ms, the reading of the notes from IndexedDB included.
 * - 5,000 notes with 25 MB of text: no budget; the time is recorded in `DECISIONS.md`.
 *
 * The vault is written straight into this profile's IndexedDB (notes of about 5 KB each, as the
 * plan's sizes imply), then the page reloads and opens it like any vault. Each query is searched
 * several times through the search view; the times come from the view's User Timing entries
 * (`ui/SearchView.svelte`): from the start of a search, after pending edits are saved, to the
 * first results painted and to the last, with the worker's own read and total times. Results go to
 * `test-results/search.json`. Run with `npm run test:perf`; not part of CI. Felipe's laptop is the
 * reference machine (PLAN 8); this measures the machine it runs on.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { startLocal } from '../support/app.ts';

/** Times each query is searched; the median is reported. */
const RUNS = 7;

/**
 * The queries: a word in one note in ten, a word once in every note, a word in none (the whole
 * vault scanned for nothing), and a word on every line, which stops at the 1,000-match cap.
 */
const QUERIES = ['orçamento', 'Registo', 'xilofone', 'notas'] as const;

/** One search's times, in ms. */
interface Times {
  first: number | null;
  done: number;
  readMs: number;
  workerMs: number;
  groups: number;
}

/** Writes `count` notes of about 5 KB into the vault's database, in the page. */
async function seed(page: Page, count: number): Promise<number> {
  return page.evaluate(async (n) => {
    const line = 'Uma linha de texto de exemplo para medir a pesquisa em todas as notas do cofre. ';
    const now = Date.now();
    const open = indexedDB.open('tamandua-next');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(new Error('open failed'));
    });
    let bytes = 0;
    const tx = db.transaction(['items', 'texts'], 'readwrite');
    for (let i = 0; i < n; i += 1) {
      const id = `perf${String(i).padStart(16, '0')}`;
      const middle = i % 10 === 0 ? 'Rever o orçamento deste mês. ' : '';
      const text = `# Registo ${String(i)}\n\n${line.repeat(31)}\n${middle}${line.repeat(31)}\n`;
      bytes += text.length;
      tx.objectStore('items').put({
        id,
        kind: 'note',
        name: `nota ${String(i)}`,
        parent: '',
        created: now,
        updated: now,
        device: 'perf',
        deleted: false,
        deletedAt: null,
        mime: null,
        sha256: null,
        extra: {},
        size: text.length,
        gone: false,
        rev: 0,
        ts: null,
        dirty: false,
        dirtySince: null,
        seq: 1,
        base: null,
        unreadable: false,
      });
      tx.objectStore('texts').put({ id, text, baseText: null });
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error('write failed'));
    });
    db.close();
    return bytes;
  }, count);
}

/** Searches once through the view and returns its times. */
async function searchOnce(page: Page, query: string): Promise<Times> {
  const input = page.getByTestId('search-input');
  await input.fill('');
  await page.evaluate(() => {
    performance.clearMeasures('tamandua-search-first');
    performance.clearMeasures('tamandua-search-done');
  });
  await input.fill(query);
  await page.waitForFunction(
    () => performance.getEntriesByName('tamandua-search-done').length > 0,
    null,
    { timeout: 30_000 },
  );
  return page.evaluate(() => {
    const done = performance.getEntriesByName('tamandua-search-done')[0] as PerformanceMeasure;
    const first = performance.getEntriesByName('tamandua-search-first')[0];
    const detail = done.detail as { readMs: number; totalMs: number };
    return {
      first: first === undefined ? null : first.duration,
      done: done.duration,
      readMs: detail.readMs,
      workerMs: detail.totalMs,
      groups: document.querySelectorAll('[data-testid="search-group"]').length,
    };
  });
}

/** The median of a list of numbers. */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/** Seeds a vault, then measures every query. */
async function measure(page: Page, notes: number): Promise<Record<string, unknown>> {
  await startLocal(page);
  const bytes = await seed(page, notes);
  await page.reload();
  await expect(page.getByTestId('shell')).toBeVisible();
  await page.keyboard.press('Control+Shift+F');
  const result: Record<string, unknown> = {
    notes,
    textMB: +(bytes / 1024 / 1024).toFixed(2),
  };
  for (const query of QUERIES) {
    const runs: Times[] = [];
    for (let i = 0; i < RUNS; i += 1) runs.push(await searchOnce(page, query));
    const firsts = runs.map((r) => r.first).filter((f): f is number => f !== null);
    result[query] = {
      groups: runs[0]?.groups,
      firstMs: firsts.length === 0 ? null : Math.round(median(firsts)),
      doneMs: Math.round(median(runs.map((r) => r.done))),
      readMs: Math.round(median(runs.map((r) => r.readMs))),
      workerMs: Math.round(median(runs.map((r) => r.workerMs))),
      worstDoneMs: Math.round(Math.max(...runs.map((r) => r.done))),
    };
  }
  return result;
}

test('search over 500 notes (budget) and 5,000 notes (recorded)', async ({ browser }) => {
  test.setTimeout(10 * 60_000);
  const results: Record<string, unknown>[] = [];
  for (const notes of [500, 5000]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    results.push(await measure(page, notes));
    await context.close();
  }
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/search.json', `${JSON.stringify(results, null, 2)}\n`);
  console.log(JSON.stringify(results, null, 2));

  // PLAN 8: over 500 notes, first results within 150 ms and complete within 500 ms.
  const small = results[0] as Record<string, { firstMs: number | null; doneMs: number }>;
  for (const query of QUERIES) {
    const times = small[query];
    expect(times?.doneMs, `${query}: complete`).toBeLessThanOrEqual(500);
    if (times?.firstMs !== null) {
      expect(times?.firstMs, `${query}: first results`).toBeLessThanOrEqual(150);
    }
  }
});
