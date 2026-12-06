/**
 * The drawn selection, covering each line's text only (Felipe at the M10b gate: "Don't make the
 * selected area occupy the whole width of the line, only the part with content").
 *
 * CodeMirror's `drawSelection` draws a selection over several lines as three blocks: the first line
 * from the start to the right edge, every line between across the whole width, the last line from
 * the left edge. This layer draws one rectangle per visual row instead, from the first selected
 * character's left edge to the last one's right edge, as the browser measures them. A row's height
 * is its share of the line's height, so selected rows still meet without gaps. A selected line
 * break is a narrow strip after the line's text, as in a native selection, so an empty line in the
 * selection still shows. A selected block widget (a rendered table, image or block formula) gets
 * its own box. Lines inside a block wrapper (a callout's box) are found inside it.
 *
 * `drawSelection` stays in the editor for its cursor and for hiding the native selection; its own
 * selection layer is hidden by `selectionTheme`. The rectangles keep the class
 * `cm-selectionBackground`, so the colour rule of `setup.ts` and PLAN 6.1's translucent
 * backgrounds (A1 6.1) work unchanged.
 *
 * The arithmetic (rows, their heights, the boxes) is pure and unit-tested
 * (`tests/unit/selection.test.ts`); the layer only measures the DOM in CodeMirror's measure phase.
 *
 * Talks to: `@codemirror/view` (`layer`, `RectangleMarker`, the view's DOM mapping).
 */

import type { Extension } from '@codemirror/state';
import { BlockType, EditorView, RectangleMarker, layer } from '@codemirror/view';

/** A rectangle in client coordinates. */
export interface Box {
  /** Left edge, px. */
  readonly left: number;
  /** Right edge, px. */
  readonly right: number;
  /** Top edge, px. */
  readonly top: number;
  /** Bottom edge, px. */
  readonly bottom: number;
}

/** The class of a drawn selection rectangle, shared with CodeMirror's for the colour rule. */
const RECT_CLASS = 'cm-selectionBackground';

/** The width of a selected line break, in the line's em: about a space, as a native selection. */
const LINE_BREAK_EM = 0.3;

/** Drops the empty rectangles a Range reports at element edges. */
function visible(rects: readonly Box[]): Box[] {
  return rects.filter((r) => r.right - r.left > 0.5 && r.bottom - r.top > 0.5);
}

/**
 * Groups rectangles into visual rows: a rectangle joins the last row when its vertical middle lies
 * inside that row, or the row's middle inside it (taller inline formulas and code share a row with
 * the text around them).
 *
 * @param rects - Rectangles of one line, any order.
 * @returns The rows, top to bottom, each the union of its rectangles.
 */
export function groupRows(rects: readonly Box[]): Box[] {
  const rows: Box[] = [];
  for (const r of [...visible(rects)].sort((a, b) => a.top - b.top || a.left - b.left)) {
    const last = rows.at(-1);
    const mid = (r.top + r.bottom) / 2;
    if (
      last !== undefined &&
      ((mid >= last.top && mid <= last.bottom) ||
        ((last.top + last.bottom) / 2 >= r.top && (last.top + last.bottom) / 2 <= r.bottom))
    ) {
      rows[rows.length - 1] = {
        left: Math.min(last.left, r.left),
        right: Math.max(last.right, r.right),
        top: Math.min(last.top, r.top),
        bottom: Math.max(last.bottom, r.bottom),
      };
    } else {
      rows.push(r);
    }
  }
  return rows;
}

/**
 * The vertical band of each row: the line's content box shared out between its rows, the
 * boundary halfway between one row's bottom and the next row's top. Rows of consecutive lines then
 * meet, as the lines do.
 *
 * @param rows - The line's rows, from `groupRows`; none for an empty line.
 * @param top - The top of the line's content box.
 * @param bottom - The bottom of the line's content box.
 * @returns One `[top, bottom]` per row, or a single band for a line without rows.
 */
export function rowBands(
  rows: readonly Box[],
  top: number,
  bottom: number,
): (readonly [number, number])[] {
  if (rows.length === 0) return [[top, bottom]];
  const cuts = [top];
  for (let i = 1; i < rows.length; i += 1) {
    const prev = rows[i - 1];
    const next = rows[i];
    if (prev === undefined || next === undefined) continue;
    cuts.push(Math.min(bottom, Math.max(cuts.at(-1) ?? top, (prev.bottom + next.top) / 2)));
  }
  cuts.push(bottom);
  return rows.map((_, i) => [cuts[i] ?? top, cuts[i + 1] ?? bottom] as const);
}

/** How a selected line break is drawn: where the line's text ends, and the strip's width. */
export interface LineBreak {
  /** The x where the strip starts when the line's selected text does not reach its last row. */
  readonly x: number;
  /** The strip's width, px. */
  readonly width: number;
}

/**
 * The selection's boxes on one line.
 *
 * @param lineRows - All rows of the line (`groupRows` of the whole line's rectangles).
 * @param band - The line's content box, `[top, bottom]`.
 * @param selected - The rectangles of the selected part of the line.
 * @param lineBreak - Set when the selection continues past the line's end.
 * @returns One box per row that holds selected text, the last widened by the line-break strip.
 */
export function lineSelectionBoxes(
  lineRows: readonly Box[],
  band: readonly [number, number],
  selected: readonly Box[],
  lineBreak: LineBreak | null,
): Box[] {
  const bands = rowBands(lineRows, band[0], band[1]);
  const spans: ({ left: number; right: number } | null)[] = bands.map(() => null);
  for (const r of visible(selected)) {
    const mid = (r.top + r.bottom) / 2;
    let index = bands.findIndex(([top, bottom]) => mid >= top && mid < bottom);
    if (index < 0) index = mid < band[0] ? 0 : bands.length - 1;
    const span = spans[index];
    spans[index] =
      span === null || span === undefined
        ? { left: r.left, right: r.right }
        : { left: Math.min(span.left, r.left), right: Math.max(span.right, r.right) };
  }
  if (lineBreak !== null) {
    const last = bands.length - 1;
    const span = spans[last];
    spans[last] =
      span === null || span === undefined
        ? { left: lineBreak.x, right: lineBreak.x + lineBreak.width }
        : { left: span.left, right: span.right + lineBreak.width };
  }
  const boxes: Box[] = [];
  spans.forEach((span, i) => {
    const b = bands[i];
    if (span !== null && span !== undefined && b !== undefined) {
      boxes.push({ left: span.left, right: span.right, top: b[0], bottom: b[1] });
    }
  });
  return boxes;
}

/** Whether `from..to` (a block widget's range, a point when equal) lies in a selection range. */
function widgetSelected(from: number, to: number, selFrom: number, selTo: number): boolean {
  if (from === to) return (selFrom < from && selTo >= from) || (selFrom <= from && selTo > from);
  // A selection inside a drawn table's cell is the cell editor's to draw, not the whole table's.
  const inside = selFrom >= from && selTo <= to && (selFrom > from || selTo < to);
  return selFrom < to && selTo > from && !inside;
}

/** The document range a block widget's element stands for. */
function widgetRange(view: EditorView, el: Element): { from: number; to: number } {
  const pos = view.posAtDOM(el, 0);
  const block = view.lineBlockAt(pos);
  const parts = Array.isArray(block.type) ? (block.type as readonly (typeof block)[]) : [block];
  for (const part of parts) {
    if (part.from === pos && part.type !== BlockType.Text) return { from: part.from, to: part.to };
  }
  return { from: pos, to: pos };
}

/** The rectangles of a DOM range between two document positions. */
function rectsBetween(view: EditorView, from: number, to: number): Box[] {
  const start = view.domAtPos(from, 1);
  const end = view.domAtPos(to, -1);
  const range = document.createRange();
  try {
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
  } catch {
    return [];
  }
  return [...range.getClientRects()];
}

/** The selection's boxes on one rendered line, `.cm-line`, in client coordinates. */
function lineBoxes(view: EditorView, line: HTMLElement, selFrom: number, selTo: number): Box[] {
  const lineFrom = view.posAtDOM(line, 0);
  const lineTo = view.posAtDOM(line, line.childNodes.length);
  const from = Math.max(selFrom, lineFrom);
  const to = Math.min(selTo, lineTo);
  if (from > to) return [];
  const breakSelected = selTo > lineTo && selFrom <= lineTo;
  if (from === to && !breakSelected) return [];

  const whole = document.createRange();
  whole.selectNodeContents(line);
  const rows = groupRows([...whole.getClientRects()]);
  const rect = line.getBoundingClientRect();
  const style = getComputedStyle(line);
  const band = [
    rect.top + (parseFloat(style.paddingTop) || 0),
    rect.bottom - (parseFloat(style.paddingBottom) || 0),
  ] as const;
  const selected = from < to ? rectsBetween(view, from, to) : [];
  let lineBreak: LineBreak | null = null;
  if (breakSelected) {
    const end = view.coordsAtPos(lineTo, -1);
    const x = end?.right ?? rect.left + (parseFloat(style.paddingLeft) || 0);
    lineBreak = { x, width: (parseFloat(style.fontSize) || 16) * LINE_BREAK_EM };
  }
  return lineSelectionBoxes(rows, band, selected, lineBreak);
}

/** The selection rectangles of the visible part of the document. */
function selectionMarkers(view: EditorView): RectangleMarker[] {
  const ranges = view.state.selection.ranges.filter((r) => !r.empty);
  if (ranges.length === 0) return [];
  const scroller = view.scrollDOM.getBoundingClientRect();
  const baseLeft = scroller.left - view.scrollDOM.scrollLeft * view.scaleX;
  const baseTop = scroller.top - view.scrollDOM.scrollTop * view.scaleY;
  const first = Math.min(...ranges.map((r) => r.from));
  const last = Math.max(...ranges.map((r) => r.to));
  const markers: RectangleMarker[] = [];
  const add = (b: Box): void => {
    markers.push(
      new RectangleMarker(
        RECT_CLASS,
        b.left - baseLeft,
        b.top - baseTop,
        Math.max(0, b.right - b.left),
        b.bottom - b.top,
      ),
    );
  };
  // Lines and block widgets, also inside block wrappers (a callout's box, `calloutBoxes.ts`).
  const walk = (parent: Element): boolean => {
    for (const child of parent.children) {
      if (!(child instanceof HTMLElement) || child.classList.contains('cm-gap')) continue;
      // The note's title is not part of the note: never drawn as selected (PLAN-ADDENDUM-1 8.6).
      if (child.classList.contains('cm-note-title')) continue;
      const start = view.posAtDOM(child, 0);
      if (start > last) return false;
      if (child.classList.contains('cm-line')) {
        for (const r of ranges) for (const b of lineBoxes(view, child, r.from, r.to)) add(b);
      } else if (
        child.querySelector('.cm-line') !== null &&
        child.querySelector('.cm-lp-cell-editor') === null
      ) {
        if (!walk(child)) return false;
      } else {
        const { from, to } = widgetRange(view, child);
        if (ranges.some((r) => widgetSelected(from, to, r.from, r.to)) && to >= first) {
          add(child.getBoundingClientRect());
        }
      }
    }
    return true;
  };
  walk(view.contentDOM);
  return markers;
}

/** The selection layer, drawn under the text like CodeMirror's. */
const textSelectionLayer = layer({
  above: false,
  markers: selectionMarkers,
  update: (update) => update.docChanged || update.selectionSet || update.viewportChanged,
  class: 'cm-textSelectionLayer',
});

/** Hides `drawSelection`'s own full-width layer; its cursor layer stays. */
const selectionTheme = EditorView.theme({
  '.cm-selectionLayer': { display: 'none' },
});

/**
 * The selection drawn over each line's text only. Use with `drawSelection()`, which still draws
 * the cursor and hides the native selection.
 *
 * @returns The extension.
 */
export function textSelection(): Extension {
  return [textSelectionLayer, selectionTheme];
}
