/**
 * Helpers for Playwright tests that need the editor's exact state: put text in, place the cursor
 * at a character offset, read the text and the selection, and measure positions on screen.
 *
 * They reach the CodeMirror view through the `cmTile` property CodeMirror 6.43 keeps on
 * `.cm-content` (what `EditorView.findFromDOM` reads). That is an internal of the pinned version,
 * used here only because a test cannot import the page's modules; if an update renames it, these
 * helpers fail loudly and must follow. The app itself exposes nothing for tests.
 */

import type { Page } from '@playwright/test';

/** The part of an `EditorView` the helpers use. */
export interface ViewLike {
  state: {
    doc: {
      length: number;
      toString(): string;
      lineAt(pos: number): { from: number; to: number; number: number };
    };
    selection: { main: { anchor: number; head: number } };
  };
  dispatch(spec: unknown): void;
  focus(): void;
  coordsAtPos(
    pos: number,
    side?: number,
  ): { left: number; right: number; top: number; bottom: number } | null;
  posAtCoords(coords: { x: number; y: number }, precise: false): number;
  scrollDOM: HTMLElement;
}

/** The source of a function that finds the view of the first editor matching a selector. */
function findView(selector: string): string {
  return `(() => {
  const content = document.querySelector(${JSON.stringify(selector)});
  const view = content && content.cmTile && content.cmTile.root && content.cmTile.root.view;
  if (!view) throw new Error('No CodeMirror view on ${selector} (cmTile changed?)');
  return view;
})()`;
}

/** The source of a function that finds the view of the first editor on the page. */
const FIND_VIEW = findView('.cm-content');

/** How long the helpers wait for an editor to mount, in ms. */
const MOUNT_TIMEOUT_MS = 5000;

/**
 * Evaluates an expression that uses an editor's view, waiting while there is no editor. Opening a
 * note mounts its editor only after the note's text is read, so right after a click on the tree
 * or on a search result there can be a moment with no editor; a fast machine rarely sees it, CI
 * does.
 */
async function evaluateWithView<R>(page: Page, expression: string): Promise<R> {
  const deadline = Date.now() + MOUNT_TIMEOUT_MS;
  for (;;) {
    try {
      return await page.evaluate<R>(expression);
    } catch (error) {
      const missing = error instanceof Error && error.message.includes('No CodeMirror view');
      if (!missing || Date.now() > deadline) throw error;
      await page.waitForTimeout(50);
    }
  }
}

/**
 * Runs a function with the editor's view inside the page.
 *
 * @param page - The page.
 * @param fn - Receives the view and the argument; must be self-contained.
 * @param arg - A serialisable argument.
 * @returns The function's result.
 */
export async function withView<A, R>(
  page: Page,
  fn: (view: ViewLike, arg: A) => R,
  arg: A,
): Promise<R> {
  // A string expression is evaluated over the DevTools protocol, outside the page's content
  // security policy, which forbids building functions from strings inside the page.
  const expression = `(${fn.toString()})(${FIND_VIEW}, ${JSON.stringify(arg)})`;
  return evaluateWithView<R>(page, expression);
}

/**
 * Runs a function with the view of the editor in one pane (PLAN 4.6), inside the page.
 *
 * @param page - The page.
 * @param pane - 0 for the left pane, 1 for the right one.
 * @param fn - Receives the view and the argument; must be self-contained.
 * @param arg - A serialisable argument.
 * @returns The function's result.
 */
export async function withPaneView<A, R>(
  page: Page,
  pane: number,
  fn: (view: ViewLike, arg: A) => R,
  arg: A,
): Promise<R> {
  const view = findView(`[data-pane="${String(pane)}"] .cm-content`);
  return evaluateWithView<R>(page, `(${fn.toString()})(${view}, ${JSON.stringify(arg)})`);
}

/**
 * Replaces the note's text, as one local edit, and puts the cursor at `cursor` (default: the end).
 *
 * @param page - The page.
 * @param text - The new text.
 * @param cursor - Cursor offset.
 * @returns Resolves when the editor holds the text.
 */
export async function setText(page: Page, text: string, cursor?: number): Promise<void> {
  await withView(
    page,
    (view, a) => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: a.text },
        selection: { anchor: a.cursor ?? a.text.length },
      });
      view.focus();
    },
    { text, cursor },
  );
}

/**
 * Places the cursor (or a selection) and waits two frames for the decorations to follow.
 *
 * @param page - The page.
 * @param anchor - Anchor offset.
 * @param head - Head offset; the anchor when omitted.
 * @returns Resolves after the editor has redrawn.
 */
export async function setCursor(page: Page, anchor: number, head?: number): Promise<void> {
  await withView(
    page,
    (view, a) => {
      view.dispatch({ selection: { anchor: a.anchor, head: a.head ?? a.anchor } });
    },
    { anchor, head },
  );
  await nextFrames(page);
}

/**
 * The editor's text.
 *
 * @param page - The page.
 * @returns The document as a string.
 */
export async function editorText(page: Page): Promise<string> {
  return withView(page, (view) => view.state.doc.toString(), null);
}

/**
 * The main selection.
 *
 * @param page - The page.
 * @returns Anchor and head offsets.
 */
export async function selection(page: Page): Promise<{ anchor: number; head: number }> {
  return withView(
    page,
    (view) => ({ anchor: view.state.selection.main.anchor, head: view.state.selection.main.head }),
    null,
  );
}

/**
 * Screen coordinates of a position.
 *
 * @param page - The page.
 * @param pos - Character offset.
 * @param side - -1 or 1: which side of the position.
 * @returns Its rectangle, or null when it is not drawn.
 */
export async function coordsAt(
  page: Page,
  pos: number,
  side = 1,
): Promise<{ left: number; top: number; bottom: number } | null> {
  return withView(page, (view, a) => view.coordsAtPos(a.pos, a.side), { pos, side });
}

/**
 * Waits for two animation frames, so CodeMirror has measured and drawn.
 *
 * @param page - The page.
 * @returns Resolves after the frames.
 */
export async function nextFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

/**
 * The height of every line element in the editor, in document order.
 *
 * @param page - The page.
 * @returns Heights in px.
 */
export async function lineHeights(page: Page): Promise<number[]> {
  return page
    .locator('.cm-content > .cm-line')
    .evaluateAll((lines) => lines.map((line) => line.getBoundingClientRect().height));
}
