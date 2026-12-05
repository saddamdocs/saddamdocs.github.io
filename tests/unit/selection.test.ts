/**
 * The arithmetic of the drawn selection (`editor/selection.ts`, Felipe at the M10b gate): rows
 * from the browser's rectangles, each row's share of the line's height, and the boxes that cover
 * only the selected text of each row, with a narrow strip for a selected line break.
 */

import { describe, expect, it } from 'vitest';
import {
  groupRows,
  lineSelectionBoxes,
  rowBands,
  type Box,
} from '../../src/lib/editor/selection.ts';

/** A rectangle from its edges. */
function box(left: number, right: number, top: number, bottom: number): Box {
  return { left, right, top, bottom };
}

describe('groupRows', () => {
  it('merges the pieces of one row and keeps rows apart', () => {
    const rows = groupRows([
      box(40, 90, 26, 44),
      box(10, 40, 2, 20),
      box(40, 60, 0, 22), // inline code, a little taller, on the first row
      box(10, 30, 24, 42),
    ]);
    expect(rows).toEqual([box(10, 60, 0, 22), box(10, 90, 24, 44)]);
  });

  it('keeps a tall inline formula on the row of the text around it', () => {
    expect(groupRows([box(0, 20, 6, 24), box(20, 60, -4, 34), box(60, 80, 6, 24)])).toEqual([
      box(0, 80, -4, 34),
    ]);
  });

  it('drops empty rectangles', () => {
    expect(groupRows([box(5, 5, 0, 20), box(0, 10, 0, 0)])).toEqual([]);
  });
});

describe('rowBands', () => {
  it('gives an empty line one band, the whole line', () => {
    expect(rowBands([], 100, 125)).toEqual([[100, 125]]);
  });

  it('shares a wrapped line between its rows, cut halfway between them', () => {
    expect(rowBands([box(0, 90, 104, 121), box(0, 40, 129, 146)], 100, 150)).toEqual([
      [100, 125],
      [125, 150],
    ]);
  });
});

describe('lineSelectionBoxes', () => {
  const rows = [box(10, 300, 104, 121), box(10, 120, 129, 146)];
  const band = [100, 150] as const;

  it('covers the selected text of each row, not the width of the column', () => {
    const boxes = lineSelectionBoxes(
      rows,
      band,
      [box(50, 300, 104, 121), box(10, 80, 129, 146)],
      null,
    );
    expect(boxes).toEqual([box(50, 300, 100, 125), box(10, 80, 125, 150)]);
  });

  it('adds the line break as a strip after the text of the last row', () => {
    const boxes = lineSelectionBoxes(rows, band, [box(10, 120, 129, 146)], { x: 120, width: 5 });
    expect(boxes).toEqual([box(10, 125, 125, 150)]);
  });

  it('draws a selected empty line as the strip alone', () => {
    expect(lineSelectionBoxes([], [200, 225], [], { x: 30, width: 5 })).toEqual([
      box(30, 35, 200, 225),
    ]);
  });

  it('puts the strip where the text ends when no selected text is on the last row', () => {
    const boxes = lineSelectionBoxes(rows, band, [box(250, 300, 104, 121)], { x: 120, width: 5 });
    expect(boxes).toEqual([box(250, 300, 100, 125), box(120, 125, 125, 150)]);
  });

  it('draws nothing for a line with nothing selected', () => {
    expect(lineSelectionBoxes(rows, band, [], null)).toEqual([]);
  });
});
