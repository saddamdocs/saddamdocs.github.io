/**
 * The workspace of this device (PLAN 4.6, 5.4): panes, their tabs, the focused pane, the divider,
 * the sidebar and the expanded folders. It never syncs.
 *
 * The model holds a list of panes, one or two (PLAN 4.6, 7 "Panes from the start"): splitting,
 * closing the split, moving tabs within and between panes, and the divider's limits live here.
 * All functions are pure and return a new workspace.
 *
 * Talks to: nothing. Stored by `workspace/store.ts`; drawn by the UI.
 */

/**
 * The item id of the Calendar tab (PLAN 4.8). Item ids are 20 characters (`vault/ids.ts`), so this
 * one can never be a note's.
 */
export const CALENDAR_ID = 'calendar';

/** One tab: a note or an image open in a pane, or the Calendar (`itemId` is `CALENDAR_ID`). */
export interface Tab {
  readonly id: string;
  readonly itemId: string;
  /** Live preview or source (PLAN 4.2, rule 4); Ctrl+E switches it (M4). */
  readonly mode: 'preview' | 'source';
  /** Cursor position, as a character offset. */
  readonly cursor: number;
  /** Vertical scroll position, in px; used only when `top` is unknown. */
  readonly scroll: number;
  /**
   * The offset in the text of the line at the top of the view, or -1 when unknown (a workspace
   * saved by an earlier version). The view comes back to this line, not to `scroll`: an editor
   * built again knows only estimates of the heights of lines it has not drawn, so the same pixel
   * offset would show another part of the note (M11 gate).
   */
  readonly top: number;
  /** How far the top of the view was below that line's top, in px. */
  readonly gap: number;
}

/** Where a tab's note was scrolled to (`Tab.scroll`, `Tab.top`, `Tab.gap`). */
export type ScrollSpot = Pick<Tab, 'scroll' | 'top' | 'gap'>;

/** One editor pane with its tab bar. */
export interface Pane {
  readonly id: string;
  readonly tabs: readonly Tab[];
  /** Id of the active tab, or null when the pane is empty. */
  readonly active: string | null;
}

/** The whole workspace. */
export interface Workspace {
  /** One or two panes (PLAN 4.6); never empty. */
  readonly panes: readonly Pane[];
  /** Index of the focused pane. */
  readonly focused: number;
  /** Share of the editor area given to the left pane, 0 to 1. */
  readonly divider: number;
  /** Sidebar width in px, 180 to 480 (PLAN 4.1). */
  readonly sidebarWidth: number;
  /**
   * Whether the sidebar is expanded; false shows the collapsed bar (PLAN 4.22). The
   * width is kept while collapsed. The name is from PLAN 4.1, when Ctrl+\ hid it entirely.
   */
  readonly sidebarVisible: boolean;
  /** Ids of expanded folders (PLAN 4.3). */
  readonly expanded: readonly string[];
  /** Id of the selected tree row, or null. */
  readonly selected: string | null;
}

/** Narrowest and widest sidebar, in px (PLAN 4.1). */
export const SIDEBAR_LIMITS = [180, 480] as const;

let counter = 0;
/** A short id for a pane or tab, unique within this page. */
function localId(prefix: string): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${String(counter)}`;
}

/**
 * The workspace of a device that has none yet.
 *
 * @returns One empty pane and a sidebar of 260 px.
 */
export function emptyWorkspace(): Workspace {
  return {
    panes: [{ id: localId('p'), tabs: [], active: null }],
    focused: 0,
    divider: 0.5,
    sidebarWidth: 260,
    sidebarVisible: true,
    expanded: [],
    selected: null,
  };
}

/**
 * The tree row a tab selects: its item, or the current selection for the Calendar, which has no row.
 */
function rowOf(ws: Workspace, itemId: string): string | null {
  return itemId === CALENDAR_ID ? ws.selected : itemId;
}

/** Replaces one pane. */
function withPane(ws: Workspace, index: number, pane: Pane): Workspace {
  return { ...ws, panes: ws.panes.map((p, i) => (i === index ? pane : p)) };
}

/**
 * Finds the tab that shows a note, in any pane (PLAN 4.6: a note is open in at most one tab).
 *
 * @param ws - The workspace.
 * @param itemId - The note.
 * @returns The pane index and the tab, or null.
 */
export function findTab(ws: Workspace, itemId: string): { pane: number; tab: Tab } | null {
  for (const [pane, p] of ws.panes.entries()) {
    const tab = p.tabs.find((t) => t.itemId === itemId);
    if (tab !== undefined) return { pane, tab };
  }
  return null;
}

/**
 * The active tab of the focused pane.
 *
 * @param ws - The workspace.
 * @returns The tab, or null when the pane is empty.
 */
export function activeTab(ws: Workspace): Tab | null {
  const pane = ws.panes[ws.focused];
  return pane?.tabs.find((t) => t.id === pane.active) ?? null;
}

/**
 * Opens a note (PLAN 4.6): focuses its tab if it has one; otherwise shows it in the current tab of
 * the focused pane, or in a new tab when asked, when the pane is empty, or when the current tab is
 * the Calendar, which a note never replaces.
 *
 * @param ws - The workspace.
 * @param itemId - The note.
 * @param options - How to open it.
 * @param options.newTab - Open a new tab even when the pane has a current tab.
 * @param options.mode - The mode of a new tab.
 * @returns The new workspace.
 */
export function openNote(
  ws: Workspace,
  itemId: string,
  options: { newTab?: boolean; mode?: Tab['mode'] } = {},
): Workspace {
  const existing = findTab(ws, itemId);
  if (existing !== null) {
    const pane = ws.panes[existing.pane];
    if (pane === undefined) return ws;
    return {
      ...withPane(ws, existing.pane, { ...pane, active: existing.tab.id }),
      focused: existing.pane,
      selected: itemId,
    };
  }
  const index = ws.focused;
  const pane = ws.panes[index];
  if (pane === undefined) return ws;
  const tab: Tab = {
    id: localId('t'),
    itemId,
    mode: options.mode ?? 'preview',
    cursor: 0,
    scroll: 0,
    top: -1,
    gap: 0,
  };
  const current = pane.tabs.findIndex((t) => t.id === pane.active);
  const tabs =
    options.newTab === true || current === -1 || pane.tabs[current]?.itemId === CALENDAR_ID
      ? [...pane.tabs.slice(0, current + 1), tab, ...pane.tabs.slice(current + 1)]
      : pane.tabs.map((t, i) => (i === current ? tab : t));
  return { ...withPane(ws, index, { ...pane, tabs, active: tab.id }), selected: itemId };
}

/**
 * Opens the Calendar (PLAN 4.8): focuses its tab if it has one, in either pane; otherwise opens it
 * in a new tab of the focused pane, after the current tab. The tree keeps its selection.
 *
 * @param ws - The workspace.
 * @returns The new workspace.
 */
export function openCalendar(ws: Workspace): Workspace {
  const opened = openNote(ws, CALENDAR_ID, { newTab: true });
  return { ...opened, selected: ws.selected };
}

/** Index of the pane that holds a tab, or -1. */
function paneOf(ws: Workspace, tabId: string): number {
  return ws.panes.findIndex((p) => p.tabs.some((t) => t.id === tabId));
}

/**
 * Takes a tab out of its pane. The neighbour to its right, else to its left, becomes the pane's
 * active tab when the tab was active (as in Obsidian). Panes are not removed here.
 */
function withoutTab(pane: Pane, tabId: string): Pane {
  const at = pane.tabs.findIndex((t) => t.id === tabId);
  const tabs = pane.tabs.filter((t) => t.id !== tabId);
  const active =
    pane.active === tabId ? (tabs[Math.min(at, tabs.length - 1)]?.id ?? null) : pane.active;
  return { ...pane, tabs, active };
}

/**
 * Removes a pane that has become empty while another pane exists (PLAN 4.6: "closing a pane's
 * last tab closes that pane"). The other pane takes the focus when the removed one had it.
 */
function dropEmptyPane(ws: Workspace, index: number): Workspace {
  const pane = ws.panes[index];
  if (ws.panes.length < 2 || pane === undefined || pane.tabs.length > 0) return ws;
  const panes = ws.panes.filter((_p, i) => i !== index);
  const focused = ws.focused > index ? ws.focused - 1 : Math.min(ws.focused, panes.length - 1);
  return { ...ws, panes, focused };
}

/**
 * Closes a tab. The neighbour to its right, else to its left, becomes active (as in Obsidian). A
 * pane left without tabs closes when another pane exists (PLAN 4.6).
 *
 * @param ws - The workspace.
 * @param tabId - The tab.
 * @returns The new workspace.
 */
export function closeTab(ws: Workspace, tabId: string): Workspace {
  const index = paneOf(ws, tabId);
  const pane = ws.panes[index];
  if (pane === undefined) return ws;
  return dropEmptyPane(withPane(ws, index, withoutTab(pane, tabId)), index);
}

/** The tree row of a pane's active tab: its item, or null for none or for the Calendar. */
function activeItem(pane: Pane | undefined): string | null {
  const itemId = pane?.tabs.find((t) => t.id === pane.active)?.itemId ?? null;
  return itemId === CALENDAR_ID ? null : itemId;
}

/**
 * Makes a tab the active one of its pane and focuses that pane; the tree selects its note.
 *
 * @param ws - The workspace.
 * @param tabId - The tab.
 * @returns The new workspace; unchanged when no pane holds the tab.
 */
export function activateTab(ws: Workspace, tabId: string): Workspace {
  const index = paneOf(ws, tabId);
  const pane = ws.panes[index];
  if (pane === undefined) return ws;
  const next = { ...pane, active: tabId };
  return {
    ...withPane(ws, index, next),
    focused: index,
    selected: activeItem(next) ?? ws.selected,
  };
}

/**
 * Focuses a pane (PLAN 4.6: Alt+1, Alt+2, or a click inside it). The tree selects its note.
 *
 * @param ws - The workspace.
 * @param index - 0 for the left pane, 1 for the right one.
 * @returns The new workspace; unchanged when there is no such pane or it already has the focus.
 */
export function focusPane(ws: Workspace, index: number): Workspace {
  const pane = ws.panes[index];
  if (pane === undefined || ws.focused === index) return ws;
  return { ...ws, focused: index, selected: activeItem(pane) ?? ws.selected };
}

/**
 * Activates the next or the previous tab of the focused pane, wrapping around (PLAN 4.6:
 * Alt+PageDown, Alt+PageUp).
 *
 * @param ws - The workspace.
 * @param step - 1 for the next tab, -1 for the previous one.
 * @returns The new workspace; unchanged with fewer than two tabs.
 */
export function cycleTab(ws: Workspace, step: 1 | -1): Workspace {
  const pane = ws.panes[ws.focused];
  if (pane === undefined || pane.tabs.length < 2) return ws;
  const at = pane.tabs.findIndex((t) => t.id === pane.active);
  const next = pane.tabs[(at + step + pane.tabs.length) % pane.tabs.length];
  return next === undefined ? ws : activateTab(ws, next.id);
}

/**
 * Splits the editor area into two panes (PLAN 4.6, "Split right"). The tab moves into the new
 * right pane, which takes the focus. When it is its pane's only tab it stays where it is and the
 * right pane starts empty, so a split never leaves the left pane without a note. The divider goes
 * back to the middle.
 *
 * @param ws - The workspace.
 * @param tabId - The tab to move; the focused pane's active tab when omitted.
 * @returns The new workspace; unchanged when the area is already split.
 */
export function splitRight(ws: Workspace, tabId?: string): Workspace {
  if (ws.panes.length !== 1) return ws;
  const left = ws.panes[0];
  if (left === undefined) return ws;
  const tab = left.tabs.find((t) => t.id === (tabId ?? left.active));
  const moves = tab !== undefined && left.tabs.length > 1;
  const right: Pane = moves
    ? { id: localId('p'), tabs: [tab], active: tab.id }
    : { id: localId('p'), tabs: [], active: null };
  const panes = [moves ? withoutTab(left, tab.id) : left, right];
  return {
    ...ws,
    panes,
    focused: 1,
    divider: 0.5,
    selected: moves ? rowOf(ws, tab.itemId) : ws.selected,
  };
}

/**
 * Closes the split (PLAN 4.12, Ctrl+Shift+\ when split). Nothing closes with it: the right pane's
 * tabs join the left pane's, after them, and the focused pane's active tab stays active.
 *
 * @param ws - The workspace.
 * @returns The new workspace, with one pane; unchanged when there is one pane.
 */
export function closeSplit(ws: Workspace): Workspace {
  const [left, right] = ws.panes;
  if (left === undefined || right === undefined) return ws;
  const focusedPane = ws.focused === 1 ? right : left;
  const other = ws.focused === 1 ? left : right;
  const active = focusedPane.active ?? other.active;
  return { ...ws, panes: [{ ...left, tabs: [...left.tabs, ...right.tabs], active }], focused: 0 };
}

/**
 * Moves a tab to a place in a tab bar (PLAN 4.6: tabs reorder by drag, and drag from one pane to
 * the other). The tab becomes its pane's active tab and that pane takes the focus. A pane left
 * without tabs closes.
 *
 * @param ws - The workspace.
 * @param tabId - The tab.
 * @param toPane - The index of the pane it goes to.
 * @param index - Its position among the target pane's tabs as they are before the move.
 * @returns The new workspace; unchanged when the tab or the pane does not exist.
 */
export function moveTab(ws: Workspace, tabId: string, toPane: number, index: number): Workspace {
  const from = paneOf(ws, tabId);
  const source = ws.panes[from];
  const target = ws.panes[toPane];
  const tab = source?.tabs.find((t) => t.id === tabId);
  if (source === undefined || target === undefined || tab === undefined) return ws;
  if (from === toPane) {
    const at = source.tabs.indexOf(tab);
    // Removing the tab first shifts every later position one to the left.
    const to = Math.max(0, Math.min(index > at ? index - 1 : index, source.tabs.length - 1));
    const tabs = source.tabs.filter((t) => t !== tab);
    tabs.splice(to, 0, tab);
    return { ...withPane(ws, from, { ...source, tabs, active: tab.id }), focused: from };
  }
  const tabs = [...target.tabs];
  tabs.splice(Math.max(0, Math.min(index, tabs.length)), 0, tab);
  let next = withPane(ws, from, withoutTab(source, tabId));
  next = withPane(next, toPane, { ...target, tabs, active: tab.id });
  return dropEmptyPane({ ...next, focused: toPane, selected: rowOf(ws, tab.itemId) }, from);
}

/**
 * The divider's share, kept so that each pane is at least `min` px wide (PLAN 4.6: 320 px). An area
 * too narrow for two such panes is shared equally.
 *
 * @param share - The left pane's share of the area, 0 to 1.
 * @param width - The width of the editor area, in px.
 * @param min - The narrowest a pane may be, in px.
 * @returns The share to use.
 */
export function clampDivider(share: number, width: number, min: number): number {
  if (width < 2 * min) return 0.5;
  return Math.min(1 - min / width, Math.max(min / width, share));
}

/**
 * Closes every tab whose note is no longer live, for example after it was deleted (PLAN 4.3), and
 * forgets expanded folders that no longer exist at all. A folder in the Trash keeps its expanded
 * state, so Undo or Restore brings it back as it was. Used on start-up too: "a tab whose note no
 * longer exists is skipped silently" (PLAN 4.6). The Calendar tab, which shows no item, stays.
 *
 * @param ws - The workspace.
 * @param isLive - Tells whether an item id is live (known, and not in the Trash).
 * @param exists - Tells whether an item id is known at all, in the Trash or not.
 * @returns The new workspace, and the tabs it closed (for Undo).
 */
export function closeMissing(
  ws: Workspace,
  isLive: (id: string) => boolean,
  exists: (id: string) => boolean = isLive,
): { workspace: Workspace; closed: Tab[] } {
  const closed: Tab[] = [];
  let next = ws;
  for (const pane of ws.panes) {
    for (const tab of pane.tabs) {
      if (tab.itemId !== CALENDAR_ID && !isLive(tab.itemId)) {
        closed.push(tab);
        next = closeTab(next, tab.id);
      }
    }
  }
  const expanded = next.expanded.filter(exists);
  const selected = next.selected !== null && isLive(next.selected) ? next.selected : null;
  return { workspace: { ...next, expanded, selected }, closed };
}

/**
 * Points every tab of one item at another (M10f gate: a file outside the vault becomes its copy in
 * the vault). Cursor, scroll and mode stay.
 *
 * @param ws - The workspace.
 * @param from - The item the tabs show now.
 * @param to - The item they show next.
 * @returns The new workspace.
 */
export function replaceItem(ws: Workspace, from: string, to: string): Workspace {
  const panes = ws.panes.map((pane) => ({
    ...pane,
    tabs: pane.tabs.map((tab) => (tab.itemId === from ? { ...tab, itemId: to } : tab)),
  }));
  return { ...ws, panes, selected: ws.selected === from ? to : ws.selected };
}

/**
 * Remembers a tab's cursor and scroll position.
 *
 * @param ws - The workspace.
 * @param tabId - The tab.
 * @param cursor - Character offset.
 * @param spot - Where the note is scrolled to.
 * @returns The new workspace.
 */
export function rememberPosition(
  ws: Workspace,
  tabId: string,
  cursor: number,
  spot: ScrollSpot,
): Workspace {
  const { scroll, top, gap } = spot;
  return {
    ...ws,
    panes: ws.panes.map((p) => ({
      ...p,
      tabs: p.tabs.map((t) => (t.id === tabId ? { ...t, cursor, scroll, top, gap } : t)),
    })),
  };
}

/**
 * Sets a tab's mode: live preview or source (PLAN 4.2, rule 4).
 *
 * @param ws - The workspace.
 * @param tabId - The tab.
 * @param mode - The new mode.
 * @returns The new workspace; unchanged when no tab has that id.
 */
export function setTabMode(ws: Workspace, tabId: string, mode: Tab['mode']): Workspace {
  return {
    ...ws,
    panes: ws.panes.map((p) => ({
      ...p,
      tabs: p.tabs.map((t) => (t.id === tabId ? { ...t, mode } : t)),
    })),
  };
}

/**
 * Expands or collapses a folder in the tree.
 *
 * @param ws - The workspace.
 * @param folderId - The folder.
 * @param open - True to expand.
 * @returns The new workspace.
 */
export function setExpanded(ws: Workspace, folderId: string, open: boolean): Workspace {
  const set = new Set(ws.expanded);
  if (open) set.add(folderId);
  else set.delete(folderId);
  return { ...ws, expanded: [...set] };
}

/**
 * Reads a stored workspace defensively: anything malformed gives an empty workspace, because the
 * workspace is a convenience and must never stop the app.
 *
 * @param value - The stored value.
 * @returns A valid workspace.
 */
export function parseWorkspace(value: unknown): Workspace {
  const fallback = emptyWorkspace();
  if (value === null || typeof value !== 'object') return fallback;
  const v = value as Partial<Workspace>;
  if (!Array.isArray(v.panes) || v.panes.length === 0 || v.panes.length > 2) return fallback;
  const panes = (v.panes as Partial<Pane>[]).map((p) => ({
    id: typeof p.id === 'string' ? p.id : localId('p'),
    tabs: Array.isArray(p.tabs)
      ? (p.tabs as Partial<Tab>[])
          .filter((t): t is Partial<Tab> & { itemId: string } => typeof t.itemId === 'string')
          .map((t) => ({
            id: typeof t.id === 'string' ? t.id : localId('t'),
            itemId: t.itemId,
            mode: t.mode === 'source' ? ('source' as const) : ('preview' as const),
            cursor: typeof t.cursor === 'number' ? t.cursor : 0,
            scroll: typeof t.scroll === 'number' ? t.scroll : 0,
            top: typeof t.top === 'number' && Number.isInteger(t.top) ? t.top : -1,
            gap: typeof t.gap === 'number' && Number.isFinite(t.gap) ? t.gap : 0,
          }))
      : [],
    active: typeof p.active === 'string' ? p.active : null,
  }));
  // An active id that names no tab (a hand-edited or damaged record) falls back to the first tab.
  for (const [i, p] of panes.entries()) {
    if (!p.tabs.some((t) => t.id === p.active)) panes[i] = { ...p, active: p.tabs[0]?.id ?? null };
  }
  const width = typeof v.sidebarWidth === 'number' ? v.sidebarWidth : fallback.sidebarWidth;
  return {
    panes,
    focused:
      typeof v.focused === 'number' && v.focused >= 0 && v.focused < panes.length ? v.focused : 0,
    divider: typeof v.divider === 'number' && v.divider > 0 && v.divider < 1 ? v.divider : 0.5,
    sidebarWidth: Math.min(SIDEBAR_LIMITS[1], Math.max(SIDEBAR_LIMITS[0], width)),
    sidebarVisible: v.sidebarVisible !== false,
    expanded: Array.isArray(v.expanded)
      ? v.expanded.filter((x): x is string => typeof x === 'string')
      : [],
    selected: typeof v.selected === 'string' ? v.selected : null,
  };
}
