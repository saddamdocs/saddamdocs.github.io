/**
 * Sideways scrolling for wide blocks (PLAN-ADDENDUM-1 7.3, request C16): a rendered table or a
 * block formula wider than the text column scrolls inside its own box, so the note never scrolls
 * sideways. Shift+wheel and a touchpad's sideways swipe scroll the box, as the browser does for
 * any box that overflows. A soft shadow at the box's left or right edge shows that columns are
 * hidden there; it follows the scroll and the box's size.
 *
 * The box keeps its scroll position while its content is unchanged: CodeMirror reuses the widget's
 * DOM when the widget compares equal, and when the DOM is built again (after the cursor showed a
 * table's source) the last position is put back from a small memory keyed by the content.
 *
 * Talks to: nothing; the table and math widgets wrap their DOM with `sideScroll`. Styled by
 * `livePreview/theme.ts` (`.cm-lp-scroll-frame`).
 */

/** How many boxes' positions are remembered; older ones are forgotten first. */
const REMEMBERED = 100;

/** The last scroll position of each box, by its content's key. */
const positions = new Map<string, number>();

/** Stops watching a box's size, kept on the frame for `releaseSideScroll`. */
const observers = new WeakMap<HTMLElement, ResizeObserver>();

/** Remembers a box's position, as the most recent. */
function remember(key: string, left: number): void {
  positions.delete(key);
  if (left > 0) positions.set(key, left);
  if (positions.size > REMEMBERED) {
    const oldest = positions.keys().next().value;
    if (oldest !== undefined) positions.delete(oldest);
  }
}

/**
 * Puts a box that may be wider than the column in a frame that shows which side has more.
 *
 * @param box - The element that scrolls sideways (its CSS has `overflow-x: auto`).
 * @param key - What the box shows (the table's or the formula's text), to keep its position.
 * @returns The frame, to return from `toDOM`.
 */
export function sideScroll(box: HTMLElement, key: string): HTMLElement {
  const frame = document.createElement('div');
  frame.className = 'cm-lp-scroll-frame';
  frame.append(box);
  const update = (): void => {
    const max = box.scrollWidth - box.clientWidth;
    frame.classList.toggle('cm-lp-more-left', box.scrollLeft > 1);
    frame.classList.toggle('cm-lp-more-right', box.scrollLeft < max - 1);
  };
  box.addEventListener(
    'scroll',
    () => {
      remember(key, box.scrollLeft);
      update();
    },
    { passive: true },
  );
  let restored = false;
  const observer = new ResizeObserver(() => {
    // The first call comes once the box is laid out: the moment to put its position back.
    if (!restored) {
      restored = true;
      const left = positions.get(key);
      if (left !== undefined) box.scrollLeft = left;
    }
    update();
  });
  observer.observe(box);
  observers.set(frame, observer);
  return frame;
}

/**
 * Stops watching a frame's box, when CodeMirror drops the widget's DOM.
 *
 * @param frame - A frame from `sideScroll`.
 * @returns Nothing.
 */
export function releaseSideScroll(frame: HTMLElement): void {
  observers.get(frame)?.disconnect();
  observers.delete(frame);
}
