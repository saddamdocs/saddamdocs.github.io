/**
 * Unit tests for the second pane of the workspace model (`src/lib/workspace/model.ts`, PLAN 4.6):
 * splitting, closing the split, closing a pane's last tab, moving tabs within and between panes,
 * focusing panes, cycling tabs, the divider's limits, and reading a stored split workspace; and the
 * Calendar tab (PLAN 4.8).
 */

import { describe, expect, it } from 'vitest';
import {
  activateTab,
  CALENDAR_ID,
  closeMissing,
  activeTab,
  clampDivider,
  closeSplit,
  closeTab,
  cycleTab,
  emptyWorkspace,
  focusPane,
  moveTab,
  openCalendar,
  openNote,
  parseWorkspace,
  splitRight,
  type Workspace,
} from '../../src/lib/workspace/model.ts';

/** A workspace with these notes open, in order, in one pane; the last one active. */
function withNotes(...ids: string[]): Workspace {
  let ws = emptyWorkspace();
  for (const id of ids) ws = openNote(ws, id, { newTab: true });
  return ws;
}

/** The notes of each pane, with the active one marked by a star. */
function layout(ws: Workspace): string[][] {
  return ws.panes.map((p) => p.tabs.map((t) => (t.id === p.active ? `${t.itemId}*` : t.itemId)));
}

/** The id of the tab that shows a note. */
function tabOf(ws: Workspace, itemId: string): string {
  const tab = ws.panes.flatMap((p) => p.tabs).find((t) => t.itemId === itemId);
  if (tab === undefined) throw new Error(`no tab for ${itemId}`);
  return tab.id;
}

describe('splitting (PLAN 4.6)', () => {
  it('moves the active tab into a new right pane, which takes the focus', () => {
    const ws = splitRight(withNotes('a', 'b', 'c'));
    expect(layout(ws)).toEqual([['a', 'b*'], ['c*']]);
    expect(ws.focused).toBe(1);
    expect(ws.divider).toBe(0.5);
    expect(activeTab(ws)?.itemId).toBe('c');
  });

  it('moves the tab it is given, not the active one', () => {
    const start = withNotes('a', 'b', 'c');
    const ws = splitRight(start, tabOf(start, 'a'));
    expect(layout(ws)).toEqual([['b', 'c*'], ['a*']]);
  });

  it("keeps a pane's only tab in place and opens an empty right pane", () => {
    const ws = splitRight(withNotes('a'));
    expect(layout(ws)).toEqual([['a*'], []]);
    expect(ws.focused).toBe(1);
    // A note opened now lands in the empty right pane.
    expect(layout(openNote(ws, 'b'))).toEqual([['a*'], ['b*']]);
  });

  it('does nothing when the area is already split (two panes is the limit)', () => {
    const ws = splitRight(withNotes('a', 'b'));
    expect(splitRight(ws)).toBe(ws);
  });

  it('closing the split keeps every tab, the focused pane’s active tab staying active', () => {
    let ws = splitRight(withNotes('a', 'b', 'c'));
    expect(layout(closeSplit(ws))).toEqual([['a', 'b', 'c*']]);
    ws = focusPane(ws, 0);
    const closed = closeSplit(ws);
    expect(layout(closed)).toEqual([['a', 'b*', 'c']]);
    expect(closed.focused).toBe(0);
  });
});

describe('closing tabs in a split', () => {
  it('closes a pane with its last tab; the other pane takes the focus (PLAN 4.6)', () => {
    const ws = splitRight(withNotes('a', 'b'));
    const closed = closeTab(ws, tabOf(ws, 'b'));
    expect(layout(closed)).toEqual([['a*']]);
    expect(closed.focused).toBe(0);
  });

  it('closing the left pane’s last tab leaves the right pane as the only one', () => {
    const ws = focusPane(splitRight(withNotes('a', 'b')), 1);
    const closed = closeTab(ws, tabOf(ws, 'a'));
    expect(layout(closed)).toEqual([['b*']]);
    expect(closed.focused).toBe(0);
  });

  it('keeps the only pane when its last tab closes', () => {
    const ws = withNotes('a');
    const closed = closeTab(ws, tabOf(ws, 'a'));
    expect(layout(closed)).toEqual([[]]);
  });

  it('a note is open in at most one tab, counting both panes', () => {
    const ws = focusPane(splitRight(withNotes('a', 'b')), 0);
    const again = openNote(ws, 'b', { newTab: true });
    expect(layout(again)).toEqual([['a*'], ['b*']]);
    expect(again.focused).toBe(1);
  });
});

describe('moving tabs (PLAN 4.6)', () => {
  it('reorders within a pane, before and after', () => {
    const ws = withNotes('a', 'b', 'c', 'd');
    // Positions count the tabs as they are before the move.
    expect(layout(moveTab(ws, tabOf(ws, 'a'), 0, 3))).toEqual([['b', 'c', 'a*', 'd']]);
    expect(layout(moveTab(ws, tabOf(ws, 'a'), 0, 4))).toEqual([['b', 'c', 'd', 'a*']]);
    expect(layout(moveTab(ws, tabOf(ws, 'd'), 0, 0))).toEqual([['d*', 'a', 'b', 'c']]);
    expect(layout(moveTab(ws, tabOf(ws, 'b'), 0, 1))).toEqual([['a', 'b*', 'c', 'd']]);
  });

  it('moves a tab to the other pane, which takes the focus', () => {
    const ws = focusPane(splitRight(withNotes('a', 'b', 'c')), 0);
    const moved = moveTab(ws, tabOf(ws, 'a'), 1, 1);
    expect(layout(moved)).toEqual([['b*'], ['c', 'a*']]);
    expect(moved.focused).toBe(1);
    expect(moved.selected).toBe('a');
  });

  it('moving the last tab out of a pane closes that pane', () => {
    const ws = splitRight(withNotes('a', 'b'));
    const left = moveTab(ws, tabOf(ws, 'b'), 0, 0);
    expect(layout(left)).toEqual([['b*', 'a']]);
    expect(left.focused).toBe(0);
    const right = moveTab(ws, tabOf(ws, 'a'), 1, 0);
    expect(layout(right)).toEqual([['a*', 'b']]);
    expect(right.focused).toBe(0);
  });

  it('ignores a tab or a pane that does not exist', () => {
    const ws = withNotes('a', 'b');
    expect(moveTab(ws, 'nope', 0, 0)).toBe(ws);
    expect(moveTab(ws, tabOf(ws, 'a'), 1, 0)).toBe(ws);
  });
});

describe('focus and cycling', () => {
  it('Alt+1 and Alt+2 focus a pane and select its note; a missing pane is ignored', () => {
    const ws = splitRight(withNotes('a', 'b'));
    const left = focusPane(ws, 0);
    expect(left.focused).toBe(0);
    expect(left.selected).toBe('a');
    expect(focusPane(withNotes('a'), 1).focused).toBe(0);
  });

  it('activating a tab focuses its pane', () => {
    const ws = splitRight(withNotes('a', 'b', 'c'));
    const next = activateTab(ws, tabOf(ws, 'a'));
    expect(next.focused).toBe(0);
    expect(layout(next)).toEqual([['a*', 'b'], ['c*']]);
    expect(next.selected).toBe('a');
  });

  it('Alt+PageDown and Alt+PageUp cycle within the focused pane, wrapping around', () => {
    let ws = withNotes('a', 'b', 'c');
    ws = cycleTab(ws, 1);
    expect(activeTab(ws)?.itemId).toBe('a');
    ws = cycleTab(ws, -1);
    expect(activeTab(ws)?.itemId).toBe('c');
    ws = cycleTab(ws, -1);
    expect(activeTab(ws)?.itemId).toBe('b');
    const one = withNotes('a');
    expect(cycleTab(one, 1)).toBe(one);
  });

  it('cycling stays inside the focused pane', () => {
    const ws = focusPane(splitRight(withNotes('a', 'b', 'c')), 0);
    expect(layout(cycleTab(ws, 1))).toEqual([['a*', 'b'], ['c*']]);
  });
});

describe('the divider (PLAN 4.6: 320 px per pane at least)', () => {
  it('keeps each pane at least the minimum wide', () => {
    expect(clampDivider(0.5, 1000, 320)).toBe(0.5);
    expect(clampDivider(0.1, 1000, 320)).toBeCloseTo(0.32);
    expect(clampDivider(0.9, 1000, 320)).toBeCloseTo(0.68);
  });

  it('shares an area too narrow for two minimum panes equally', () => {
    expect(clampDivider(0.2, 600, 320)).toBe(0.5);
  });
});

describe('reading a stored split workspace (PLAN 4.6, restore)', () => {
  it('keeps both panes, the focus, the divider and every tab position', () => {
    let ws = splitRight(withNotes('a', 'b', 'c'));
    ws = { ...ws, divider: 0.62 };
    const stored = JSON.parse(JSON.stringify(ws)) as unknown;
    expect(parseWorkspace(stored)).toEqual(ws);
  });

  it('an active id that names no tab falls back to the first tab', () => {
    const ws = withNotes('a', 'b');
    const stored = { ...ws, panes: [{ ...ws.panes[0], active: 'gone' }] };
    expect(layout(parseWorkspace(stored))).toEqual([['a*', 'b']]);
  });

  it('more than two panes is not a valid workspace', () => {
    const ws = splitRight(withNotes('a', 'b'));
    const three = { ...ws, panes: [...ws.panes, ...ws.panes] };
    expect(parseWorkspace(three).panes).toHaveLength(1);
  });
});

describe('the Calendar tab (PLAN 4.8)', () => {
  it('opens in a new tab after the current one, and the tree keeps its selection', () => {
    const two = withNotes('a', 'b');
    const ws = openCalendar(activateTab(two, tabOf(two, 'a')));
    expect(layout(ws)).toEqual([['a', CALENDAR_ID + '*', 'b']]);
    expect(ws.selected).toBe('a');
  });

  it('opening it again focuses its tab, in whichever pane it is', () => {
    let ws = splitRight(openCalendar(withNotes('a', 'b')));
    expect(layout(ws)).toEqual([['a', 'b*'], [CALENDAR_ID + '*']]);
    ws = focusPane(ws, 0);
    ws = openCalendar(ws);
    expect(ws.focused).toBe(1);
    expect(layout(ws)).toEqual([['a', 'b*'], [CALENDAR_ID + '*']]);
  });

  it('a note opened over it goes to a new tab, so the Calendar stays', () => {
    const ws = openNote(openCalendar(withNotes('a')), 'b');
    expect(layout(ws)).toEqual([['a', CALENDAR_ID, 'b*']]);
  });

  it('activating, moving or focusing it leaves the tree selection alone', () => {
    let ws = openCalendar(withNotes('a', 'b'));
    ws = activateTab(ws, tabOf(ws, 'b'));
    expect(ws.selected).toBe('b');
    ws = activateTab(ws, tabOf(ws, CALENDAR_ID));
    expect(ws.selected).toBe('b');
    ws = splitRight(ws, tabOf(ws, CALENDAR_ID));
    expect(ws.selected).toBe('b');
    ws = moveTab(ws, tabOf(ws, CALENDAR_ID), 0, 0);
    expect(ws.selected).toBe('b');
  });

  it('is never closed as a missing note, and survives a restore', () => {
    const ws = openCalendar(withNotes('a'));
    const { workspace, closed } = closeMissing(ws, (id) => id !== 'a');
    expect(closed.map((t) => t.itemId)).toEqual(['a']);
    expect(layout(workspace)).toEqual([[CALENDAR_ID + '*']]);
    expect(layout(parseWorkspace(JSON.parse(JSON.stringify(ws))))).toEqual(layout(ws));
  });
});
