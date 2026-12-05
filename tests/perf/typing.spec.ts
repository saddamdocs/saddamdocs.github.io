/**
 * The typing budget of PLAN 8 ("Budgets"): keystroke to paint in the 10,000-line note with live
 * preview on, 95th percentile, 16 ms or less. Measured before M5 is called done (PLAN 6.1).
 *
 * The note comes from `tests/support/largeNote.ts` (`PERF_LINES` changes its length); it is
 * written, then opened again, so a note over `LARGE_NOTE_CHARS` is measured as plain text. Typing
 * happens in three places: the start of the note, its middle (beside tables, code and images) and
 * its end, at a typist's pace, while Chromium records a performance trace. For each key press:
 *
 * - **work**: the renderer main thread's busy time from the keydown to the end of the first paint
 *   after the key's input event: handling the key, CodeMirror's update and decorations, style,
 *   layout and paint. This is what the budget is checked on.
 * - **latency**: the same span in wall time, idle gaps included. It also holds the wait for the
 *   next frame, up to one frame interval (16.7 ms at 60 Hz) even with no work at all, so it cannot
 *   tell a slow editor from the display's clock; it is reported, not checked.
 *
 * `PERF_CALLOUTS=1` uses the variant with 510 callouts (PLAN-ADDENDUM-1 7.1). `PERF_MODE=source`
 * measures source mode; `PERF_TRACE=1` keeps each place's Chromium trace in
 * `test-results/` for the DevTools Performance panel. Results go to `test-results/typing.json`. Run with `npm run test:perf`; not part of CI. Felipe's
 * laptop is the reference machine (PLAN 8); this measures the machine it runs on.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { newNote, startLocal, treeRow } from '../support/app.ts';
import { editorText, setCursor, setText } from '../support/editor.ts';
import { largeNote } from '../support/largeNote.ts';

/** Key presses per place. */
const PRESSES = 150;

/** A trace event, as far as this test reads it. */
interface TraceEvent {
  name: string;
  ph: string;
  ts: number;
  dur?: number;
  tid: number;
  args?: { data?: { type?: string } };
}

/** One key press, in ms. */
interface Press {
  work: number;
  latency: number;
}

/** The 95th percentile of a list of numbers. */
function p95(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
}

/** Reads every key press out of a trace. */
function pressesOf(events: readonly TraceEvent[]): Press[] {
  const dispatch = (type: string): TraceEvent[] =>
    events
      .filter((e) => e.name === 'EventDispatch' && e.args?.data?.type === type)
      .sort((a, b) => a.ts - b.ts);
  const keydowns = dispatch('keydown');
  const main = keydowns[0]?.tid;
  const inputs = dispatch('input');
  const onMain = events.filter((e) => e.tid === main && e.ph === 'X' && e.dur !== undefined);
  const tasks = onMain.filter(
    (e) => e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask',
  );
  const paints = onMain.filter((e) => e.name === 'Paint').sort((a, b) => a.ts - b.ts);
  const presses: Press[] = [];
  for (const [i, key] of keydowns.entries()) {
    const next = keydowns[i + 1]?.ts ?? Number.POSITIVE_INFINITY;
    const input = inputs.find((e) => e.ts > key.ts && e.ts < next);
    if (input === undefined) continue;
    const paint = paints.find((p) => p.ts > input.ts);
    if (paint === undefined || paint.ts > next) continue;
    const end = paint.ts + (paint.dur ?? 0);
    // The union of the task intervals: a task can be recorded under two names, one inside the other.
    const spans = tasks
      .map((t) => [Math.max(t.ts, key.ts), Math.min(t.ts + (t.dur ?? 0), end)] as const)
      .filter(([from, to]) => to > from)
      .sort((a, b) => a[0] - b[0]);
    let busy = 0;
    let reach = key.ts;
    for (const [from, to] of spans) {
      if (to <= reach) continue;
      busy += to - Math.max(from, reach);
      reach = to;
    }
    presses.push({ work: busy / 1000, latency: (end - key.ts) / 1000 });
  }
  return presses;
}

/** Types at a position under a trace and returns the key presses. */
async function typeAt(browser: Browser, page: Page, pos: number): Promise<Press[]> {
  await setCursor(page, pos);
  await browser.startTracing(page, {
    categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel'],
  });
  const words = 'typing a few words in the note ';
  for (let i = 0; i < PRESSES; i += 1) {
    await page.keyboard.type(words[i % words.length] ?? 'x');
    // A typist's pace: about 15 keys a second.
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(200);
  const trace = JSON.parse((await browser.stopTracing()).toString()) as {
    traceEvents: TraceEvent[];
  };
  if (process.env.PERF_TRACE !== undefined) {
    mkdirSync('test-results', { recursive: true });
    writeFileSync(`test-results/trace-${String(pos)}.json`, JSON.stringify(trace));
  }
  return pressesOf(trace.traceEvents);
}

test('keystroke to paint in the 10,000-line note, live preview on', async ({ page, browser }) => {
  test.setTimeout(5 * 60_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await startLocal(page);
  await newNote(page, 'Large');
  await page.locator('.cm-content').click();
  const text = largeNote(
    Number(process.env.PERF_LINES ?? '10000'),
    process.env.PERF_CALLOUTS === '1',
  );
  await setText(page, text, 0);
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
  // Open it again, as a note is opened: a note over LARGE_NOTE_CHARS then opens as plain text.
  await newNote(page, 'Other');
  await treeRow(page, 'Large').click();
  await page.locator('.cm-content').click();
  // Let the background parse finish, as it has by the time anyone types in an open note.
  await page.waitForTimeout(3000);
  // `PERF_MODE=source` measures source mode instead, for comparison.
  if (process.env.PERF_MODE === 'source') {
    await page.keyboard.press('Control+e');
    await expect(page.locator('[data-mode="source"]')).toBeVisible();
  }

  const results = {
    start: await typeAt(browser, page, Math.max(0, text.indexOf('Paragraph 1 with'))),
    middle: await typeAt(browser, page, Math.max(0, text.indexOf('Paragraph 100 with'))),
    end: await typeAt(browser, page, (await editorText(page)).length),
  };
  const summary = Object.fromEntries(
    Object.entries(results).map(([place, presses]) => [
      place,
      {
        presses: presses.length,
        workP95: Number(p95(presses.map((p) => p.work)).toFixed(1)),
        workMax: Number(Math.max(...presses.map((p) => p.work)).toFixed(1)),
        latencyP95: Number(p95(presses.map((p) => p.latency)).toFixed(1)),
      },
    ]),
  );
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/typing.json', JSON.stringify(summary, null, 2));
  const mode = await page.getByTestId('editor').getAttribute('data-mode');
  console.log(JSON.stringify({ mode, ...summary }));
  for (const presses of Object.values(results)) {
    expect(presses.length).toBeGreaterThan(PRESSES * 0.8);
    expect(p95(presses.map((p) => p.work))).toBeLessThanOrEqual(16);
  }
});
