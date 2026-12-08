/**
 * Makes the pictures of the manual's "The window" section (Felipe, M11 gate) into
 * `src/lib/vault/guides/attachments/`: the whole window with numbered marks, and close-ups of the
 * sidebar's buttons, the tab bar and the status bar, each part named beside it. They are bundled
 * with the guide notes and put in the vault's `attachments` folder (`vault/guides/index.ts`).
 *
 * Needs the emulator build served on port 4174 and the database emulator, so the status bar shows
 * the sync chip:
 *
 *   npm run build:emulator
 *   firebase emulators:exec --project demo-tamandua --only database \
 *     "sh -c 'npx vite preview --mode emulator --port 4174 --strictPort & sleep 3; \
 *      node scripts/guide-images.ts'"
 *
 * Run it again when the window changes, then build: the next build carries the new pictures. They
 * reach new vaults and "Add the guide notes" only; pictures already in a vault stay as they are.
 *
 * Talks to: Playwright's Chromium, the preview server, the emulator.
 */

import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Locator, type Page } from '@playwright/test';
import { RULES, loadRules } from '../tests/support/emulator.ts';
import { newFolder, newNote, treeRow } from '../tests/support/app.ts';

const [base = 'http://127.0.0.1:4174/'] = process.argv.slice(2);
const OUT = fileURLToPath(new URL('../src/lib/vault/guides/attachments/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const PASSPHRASE = 'quatro palavras ao acaso para as figuras';

/** The window's size in the pictures, in CSS px. */
const VIEW = { width: 1180, height: 720 };

/** A box on the page, in CSS px. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A numbered mark: a gold frame around a part of the window and its number beside it. */
interface Mark {
  box: Box;
  n: number;
  /** Where the number sits against the frame. */
  at: 'bottom-left' | 'left' | 'right' | 'below' | 'center';
}

/** A part named in a close-up: a dot on it, a line, and its name. */
interface Callout {
  /** The point on the part, in CSS px. */
  x: number;
  y: number;
  label: string;
}

/** The colours of the marks: the theme's dark green, gold and paper (Solarized Light). */
const INK = { dark: '#1F3A34', gold: '#E0A43A', paper: '#FCF9F3', cream: '#F2E6CF' };

/** The box of a locator, or an error naming what was not found. */
async function boxOf(locator: Locator, what: string): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error(`not on screen: ${what}`);
  return box;
}

/** Puts a note's text in through its editor view (`cmTile`, as the screens scripts do). */
async function setNoteText(page: Page, pane: number, text: string): Promise<void> {
  await page.evaluate(
    `(() => { const view = document.querySelector('[data-pane="${String(pane)}"] .cm-content').cmTile.root.view;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: ${JSON.stringify(text)} }, selection: { anchor: 0 } }); })()`,
  );
}

/**
 * Draws the marks over the page: an SVG laid over everything, made with the DOM (the page's
 * content security policy allows that, not inline styles in markup).
 */
async function drawMarks(page: Page, marks: readonly Mark[]): Promise<void> {
  await page.evaluate(
    ({ marks, ink }) => {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.classList.add('guide-overlay');
      svg.style.position = 'fixed';
      svg.style.inset = '0';
      svg.style.width = '100vw';
      svg.style.height = '100vh';
      svg.style.pointerEvents = 'none';
      svg.style.zIndex = '9999';
      const add = (name: string, attrs: Record<string, string | number>): SVGElement => {
        const el = document.createElementNS(ns, name);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
        svg.append(el);
        return el;
      };
      for (const m of marks) {
        add('rect', {
          x: m.box.x + 1,
          y: m.box.y + 1,
          width: Math.max(0, m.box.width - 2),
          height: Math.max(0, m.box.height - 2),
          rx: 6,
          fill: 'none',
          stroke: ink.gold,
          'stroke-width': 2.5,
        });
        const r = 13;
        const middle = { x: m.box.x + m.box.width / 2, y: m.box.y + m.box.height / 2 };
        const places: Record<Mark['at'], readonly [number, number]> = {
          'bottom-left': [m.box.x + r + 6, m.box.y + m.box.height - r - 6],
          left: [m.box.x - r - 4, middle.y],
          right: [m.box.x + m.box.width + r + 4, middle.y],
          below: [middle.x, m.box.y + m.box.height + r + 4],
          center: [middle.x, middle.y],
        };
        const [cx, cy] = places[m.at];
        add('circle', { cx, cy, r, fill: ink.dark, stroke: ink.gold, 'stroke-width': 2.5 });
        const label = add('text', {
          x: cx,
          y: cy + 5,
          'text-anchor': 'middle',
          fill: ink.paper,
          'font-size': 14,
          'font-weight': 700,
          'font-family': 'Inter, sans-serif',
        });
        label.textContent = String(m.n);
      }
      document.body.append(svg);
    },
    { marks, ink: INK },
  );
}

/**
 * Draws callouts in a band of paper laid over part of the window: from each part a line runs
 * into the band and turns to its name. `direction` says whether the band is below the parts
 * (`down`) or above them (`up`); `side` whether the names stand to the right of the lines or to
 * their left. The part nearest the names takes the row nearest the parts, so no lines cross.
 */
async function drawCallouts(
  page: Page,
  band: Box,
  groups: readonly {
    callouts: readonly Callout[];
    side: 'right' | 'left';
    direction: 'down' | 'up';
  }[],
): Promise<void> {
  await page.evaluate(
    ({ band, groups, ink }) => {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.classList.add('guide-overlay');
      svg.style.position = 'fixed';
      svg.style.inset = '0';
      svg.style.width = '100vw';
      svg.style.height = '100vh';
      svg.style.pointerEvents = 'none';
      svg.style.zIndex = '9999';
      const add = (name: string, attrs: Record<string, string | number>): SVGElement => {
        const el = document.createElementNS(ns, name);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
        svg.append(el);
        return el;
      };
      add('rect', { ...band, fill: ink.paper });
      const ROW = 27;
      for (const group of groups) {
        const items = [...group.callouts].sort((a, b) => a.x - b.x);
        // Rows from the parts outwards: the part nearest the names first.
        const order = group.side === 'right' ? [...items].reverse() : items;
        const column =
          group.side === 'right'
            ? Math.max(...items.map((c) => c.x)) + 26
            : Math.min(...items.map((c) => c.x)) - 26;
        order.forEach((c, i) => {
          const y =
            group.direction === 'down'
              ? band.y + 22 + i * ROW
              : band.y + band.height - 22 - i * ROW;
          add('path', {
            d: `M${String(c.x)} ${String(c.y)}V${String(y)}H${String(column)}`,
            fill: 'none',
            stroke: ink.gold,
            'stroke-width': 2,
          });
          add('circle', { cx: c.x, cy: c.y, r: 3.5, fill: ink.gold });
          const text = add('text', {
            x: column + (group.side === 'right' ? 8 : -8),
            y: y + 5,
            'text-anchor': group.side === 'right' ? 'start' : 'end',
            fill: ink.dark,
            'font-size': 14,
            'font-weight': 600,
            'font-family': 'Inter, sans-serif',
          });
          text.textContent = c.label;
        });
      }
      document.body.append(svg);
    },
    { band, groups, ink: INK },
  );
}

/** Removes the marks and callouts. */
async function clearOverlay(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('.guide-overlay')) el.remove();
  });
}

/** Saves a picture of the page, or of part of it, once fonts are ready. */
async function shot(page: Page, name: string, clip?: Box): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const path = join(OUT, name);
  await page.screenshot({ path, ...(clip === undefined ? {} : { clip }) });
  console.log(`wrote ${name} (${String(Math.round(statSync(path).size / 1024))} KB)`);
}

/** The bottom centre of a box: where a callout below it starts. */
function below(box: Box): { x: number; y: number } {
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height - 4) };
}

/** The top centre of a box: where a callout above it starts. */
function above(box: Box): { x: number; y: number } {
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + 3) };
}

await loadRules('demo-tamandua-default-rtdb', RULES);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(base);
  await page.getByRole('button', { name: 'Start a new synced vault' }).click();
  await page.getByTestId('passphrase').fill(PASSPHRASE);
  await page.getByTestId('passphrase-again').fill(PASSPHRASE);
  await page.getByTestId('device-name').fill('Fedora · Brave');
  await page.getByTestId('sync-submit').click();
  await page.getByTestId('key-done').click();
  await page.getByTestId('shell').waitFor();
  // The snackbar ("ready to work offline") comes and goes with the service worker's timing.
  await page.addStyleTag({
    path: fileURLToPath(new URL('../tests/ui/no-snackbar.css', import.meta.url)),
  });

  // A small vault: a folder with two notes, one open on each side.
  await newFolder(page, 'Garden');
  await newNote(page, 'Spring planting');
  await setNoteText(
    page,
    0,
    '## Beds\n\n- [x] Compost the north bed\n- [ ] Sow peas and broad beans\n- [ ] Mulch the strawberries\n\n## Timing\n\nPlant the tomatoes out after the last frost, usually in the middle of May. Water in the morning, not at night.\n\n## Tools\n\n| Tool | Where |\n| --- | --- |\n| Spade | Shed |\n| Hose | Garage |\n',
  );
  await treeRow(page, 'Garden').click();
  await newNote(page, 'Seeds to buy');
  await setNoteText(
    page,
    0,
    'Order before the end of **February**.\n\n1. Peas, *Kelvedon Wonder*\n2. Broad beans\n3. Basil and parsley\n\nAsk at the market about ==heritage tomatoes==.\n',
  );
  // "Spring planting" on the left, "Seeds to buy" moved to the right by the split button.
  await treeRow(page, 'Spring planting').click();
  await page.locator('[data-pane="0"] .cm-content', { hasText: 'Compost' }).waitFor();
  await treeRow(page, 'Seeds to buy').click({ modifiers: ['Control'] });
  await page.locator('[data-pane="0"] .cm-content', { hasText: 'February' }).waitFor();
  await page.getByTestId('split-button').click();
  await page.locator('[data-pane="1"] .cm-content', { hasText: 'February' }).waitFor();
  await page.locator('[data-pane="0"] .cm-content', { hasText: 'Compost' }).waitFor();
  // The cursor at the end of the left note, so its first heading is drawn without its `##`.
  await page.evaluate(
    `(() => { const view = document.querySelector('[data-pane="0"] .cm-content').cmTile.root.view;
      view.dispatch({ selection: { anchor: view.state.doc.length } }); })()`,
  );
  await page.getByTestId('sync-chip').filter({ hasText: 'Synced' }).waitFor({ timeout: 30_000 });
  await page.mouse.move(VIEW.width / 2, VIEW.height - 120);

  // 1. The whole window, numbered as the manual's list.
  const sidebar = await boxOf(page.getByTestId('sidebar'), 'sidebar');
  const tabs0 = await boxOf(page.locator('[data-pane="0"] [role="tablist"]'), 'tabs');
  const split = await boxOf(
    page.locator('[data-pane="1"]').getByTestId('split-button'),
    'split button',
  );
  const status = await boxOf(page.getByTestId('statusbar'), 'status bar');
  const title = await boxOf(page.locator('[data-pane="0"] .cm-note-title'), 'note title');
  const outline = await boxOf(page.getByTestId('outline-button'), 'outline button');
  // Tamanduá's menu, opened on the right side's text.
  const word = await boxOf(
    page.locator('[data-pane="1"] .cm-line', { hasText: 'Broad beans' }),
    'right text',
  );
  await page.mouse.click(word.x + 60, word.y + word.height / 2, { button: 'right' });
  const menu = await boxOf(page.getByTestId('context-menu'), 'menu');
  const pad = (b: Box, p: number): Box => ({
    x: b.x - p,
    y: b.y - p,
    width: b.width + 2 * p,
    height: b.height + 2 * p,
  });
  await drawMarks(page, [
    { box: sidebar, n: 1, at: 'bottom-left' },
    { box: pad(tabs0, -2), n: 2, at: 'right' },
    { box: pad(split, 3), n: 3, at: 'below' },
    { box: { ...status, x: status.x + 2, width: status.width - 4 }, n: 4, at: 'center' },
    { box: pad(title, 2), n: 5, at: 'right' },
    { box: pad(outline, 3), n: 6, at: 'below' },
    { box: pad(menu, 3), n: 7, at: 'right' },
  ]);
  await shot(page, 'tamandua-window.png');
  await clearOverlay(page);
  await page.keyboard.press('Escape');
  await page.locator('[data-pane="1"]').getByTestId('split-button').click();
  await page.locator('[data-pane="1"]').waitFor({ state: 'detached' });

  // 2. The sidebar's buttons, each named.
  const buttonIds: [string, string][] = [
    ['new-note', 'New note (Alt+N)'],
    ['new-folder', 'New folder'],
    ['search', 'Search all notes (Ctrl+Shift+F)'],
    ['calendar', 'Calendar (Alt+C)'],
    ['outline-button', 'Table of contents'],
    ['trash-button', 'Trash'],
    ['settings', 'Settings (Ctrl+,)'],
    ['sidebar-collapse', 'Collapse the sidebar (Ctrl+\\)'],
  ];
  const buttons: Callout[] = [];
  for (const [id, label] of buttonIds)
    buttons.push({ ...below(await boxOf(page.getByTestId(id), id)), label });
  const bandTop = 44;
  const sideBand: Box = { x: 0, y: bandTop, width: 620, height: 22 + buttonIds.length * 27 + 4 };
  await drawCallouts(page, sideBand, [{ callouts: buttons, side: 'right', direction: 'down' }]);
  await shot(page, 'tamandua-sidebar.png', {
    x: 0,
    y: 0,
    ...{ width: 620, height: sideBand.y + sideBand.height },
  });
  await clearOverlay(page);

  // 3. The tab bar: a tab and the new-tab button at the left, the note's buttons at the right.
  await treeRow(page, 'Seeds to buy').click({ modifiers: ['Control'] });
  const tab = await boxOf(page.locator('[role="tab"]').first(), 'tab');
  const close = await boxOf(page.locator('[role="tab"]').first().locator('button'), 'tab close');
  const plus = await boxOf(page.getByTestId('new-tab'), 'new tab');
  const right: Callout[] = [
    {
      ...below(await boxOf(page.getByTestId('delete-checked'), 'delete checked')),
      label: 'Delete checked items',
    },
    {
      ...below(await boxOf(page.getByTestId('text-color'), 'text colour')),
      label: 'Text colour (Alt+T)',
    },
    {
      ...below(await boxOf(page.getByTestId('split-button'), 'split button')),
      label: 'Split right (Ctrl+Shift+\\)',
    },
  ];
  const left: Callout[] = [
    { ...below({ ...tab, width: tab.width - 30 }), label: 'A tab: click to show its note' },
    { ...below(close), label: 'Close the tab (Alt+W)' },
    { ...below(plus), label: 'New note in a new tab' },
  ];
  const tabBand: Box = {
    x: sidebar.width,
    y: 41,
    width: VIEW.width - sidebar.width,
    height: 22 + 3 * 27 + 4,
  };
  await drawCallouts(page, tabBand, [
    { callouts: left, side: 'right', direction: 'down' },
    { callouts: right, side: 'left', direction: 'down' },
  ]);
  await shot(page, 'tamandua-tab-bar.png', {
    x: sidebar.width,
    y: 0,
    width: tabBand.width,
    height: tabBand.y + tabBand.height,
  });
  await clearOverlay(page);

  // 4. The status bar, each part named.
  const parts: Callout[] = [
    { ...above(await boxOf(page.getByTestId('status-path'), 'path')), label: "The note's path" },
  ];
  const rightParts: Callout[] = [
    {
      ...above(await boxOf(page.getByTestId('save-state'), 'save state')),
      label: 'Saving or Saved',
    },
    {
      ...above(await boxOf(page.getByTestId('sync-chip'), 'sync chip')),
      label: 'The sync chip: click it for details',
    },
    { ...above(await boxOf(page.getByTestId('word-count'), 'words')), label: 'Words in the note' },
    {
      ...above(await boxOf(page.getByTestId('week-chip'), 'week')),
      label: 'The week: click it for the calendar',
    },
  ];
  const statusBand: Box = {
    x: 0,
    y: status.y - (22 + 4 * 27 + 4),
    width: VIEW.width,
    height: 22 + 4 * 27 + 4,
  };
  await drawCallouts(page, statusBand, [
    { callouts: parts, side: 'right', direction: 'up' },
    { callouts: rightParts, side: 'left', direction: 'up' },
  ]);
  await shot(page, 'tamandua-status-bar.png', {
    x: 0,
    y: statusBand.y,
    width: VIEW.width,
    height: VIEW.height - statusBand.y,
  });
} finally {
  await browser.close();
}
