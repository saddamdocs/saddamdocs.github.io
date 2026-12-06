/**
 * The app-wide keyboard shortcuts of PLAN 4.12, as spike B settled them (every primary stands; the
 * fallbacks are not bound). Each row names an action; `Shell.svelte` listens on the window and runs
 * the action through the session.
 *
 * Only the shortcuts of features that exist are here. Those that act inside one component are
 * bound there and are not repeated: Ctrl+B, Ctrl+I, Ctrl+K, Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z in
 * the editor (`editor/setup.ts`, `editor/typing.ts`), F2 and Delete in the tree
 * (`ui/FileTree.svelte`). Ctrl+S, Ctrl+E, Ctrl+F and Ctrl+H are bound in the editor too
 * (`editor/find.ts` for the last two), so they work the same with the focus inside it; here they
 * serve the rest of the window, where Ctrl+F and Ctrl+H open the find bar of the focused pane's
 * note. Ctrl+Shift+F opens the search across all notes from anywhere. Alt+=, Alt+- and Alt+0 step
 * and reset the font size (M8), also while a dialog is open, so the Settings dialog shows the
 * change. Alt+C opens the calendar (M9). Alt+T opens the text-colour palette for the selection, and
 * Ctrl+P exports the focused note to PDF through the print dialog (M10); Ctrl+P is always
 * cancelled, so the browser never prints the app's own window.
 *
 * Talks to: `app/keys.ts`.
 */

import { matches, parseCombo, type Combo } from './keys.ts';

/** What an app-wide shortcut does. */
export type ShortcutAction =
  | 'new-note'
  | 'quick-switcher'
  | 'close-tab'
  | 'next-tab'
  | 'previous-tab'
  | 'toggle-split'
  | 'focus-left'
  | 'focus-right'
  | 'save'
  | 'toggle-mode'
  | 'find'
  | 'replace'
  | 'search-all'
  | 'settings'
  | 'toggle-sidebar'
  | 'font-larger'
  | 'font-smaller'
  | 'font-reset'
  | 'calendar'
  | 'text-color'
  | 'print';

/** One app-wide shortcut. */
export interface AppShortcut {
  /** The keys as the manual and the README write them, for example `Ctrl+Shift+\\`. */
  readonly label: string;
  readonly combo: Combo;
  readonly action: ShortcutAction;
  /** Runs even while a dialog is open: saving is always safe, and so is the font size. */
  readonly inDialogs: boolean;
}

/** Builds a row. */
function bind(label: string, action: ShortcutAction, inDialogs = false): AppShortcut {
  return { label, combo: parseCombo(label), action, inDialogs };
}

/** The app-wide shortcuts, in the order of PLAN 4.12. */
export const APP_SHORTCUTS: readonly AppShortcut[] = [
  bind('Alt+N', 'new-note'),
  bind('Ctrl+O', 'quick-switcher'),
  bind('Alt+W', 'close-tab'),
  bind('Alt+PageDown', 'next-tab'),
  bind('Alt+PageUp', 'previous-tab'),
  bind('Ctrl+Shift+\\', 'toggle-split'),
  bind('Alt+1', 'focus-left'),
  bind('Alt+2', 'focus-right'),
  bind('Ctrl+S', 'save', true),
  bind('Ctrl+E', 'toggle-mode'),
  bind('Ctrl+F', 'find'),
  bind('Ctrl+H', 'replace'),
  bind('Ctrl+Shift+F', 'search-all'),
  bind('Ctrl+P', 'print'),
  bind('Alt+C', 'calendar'),
  bind('Alt+T', 'text-color'),
  bind('Ctrl+,', 'settings'),
  bind('Ctrl+\\', 'toggle-sidebar'),
  bind('Alt+=', 'font-larger', true),
  bind('Alt+-', 'font-smaller', true),
  bind('Alt+0', 'font-reset', true),
];

/**
 * The shortcuts bound inside one component rather than app-wide (see the header), and the mouse
 * gesture that opens the browser's own menu (PLAN 4.18). With `APP_SHORTCUTS` they are every
 * shortcut the app has: the manual's shortcut table and the README list exactly these
 * (`tests/unit/guides.test.ts`).
 */
export const COMPONENT_SHORTCUTS: readonly { readonly label: string; readonly where: string }[] = [
  { label: 'Ctrl+B', where: 'editor/setup.ts, commands/editor.ts' },
  { label: 'Ctrl+I', where: 'editor/setup.ts, commands/editor.ts' },
  { label: 'Ctrl+K', where: 'editor/setup.ts, commands/editor.ts' },
  { label: 'Ctrl+Z', where: 'CodeMirror history, editor/setup.ts' },
  { label: 'Ctrl+Y', where: 'CodeMirror history, editor/setup.ts' },
  { label: 'Ctrl+Shift+Z', where: 'CodeMirror history, editor/setup.ts' },
  { label: 'Shift+F10', where: 'editor/contextMenu.ts' },
  { label: 'Menu key', where: 'editor/contextMenu.ts' },
  { label: 'Shift+right-click', where: 'editor/contextMenu.ts (leaves the browser its menu)' },
  { label: 'F2', where: 'ui/FileTree.svelte' },
  { label: 'Delete', where: 'ui/FileTree.svelte' },
];

/**
 * Every shortcut's keys, app-wide and inside components, as the manual writes them.
 *
 * @returns The labels, app-wide ones first.
 */
export function allShortcutLabels(): string[] {
  return [...APP_SHORTCUTS.map((s) => s.label), ...COMPONENT_SHORTCUTS.map((s) => s.label)];
}

/**
 * The app-wide shortcut a key press is, if any.
 *
 * @param event - The key press, or any object with the same fields.
 * @returns The shortcut, or null.
 */
export function shortcutFor(
  event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>,
): AppShortcut | null {
  return APP_SHORTCUTS.find((s) => matches(s.combo, event)) ?? null;
}
