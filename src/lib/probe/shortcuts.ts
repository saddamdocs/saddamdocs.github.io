/**
 * Spike B (PLAN 7, M0): the shortcuts of PLAN 4.12 as data. The probe page uses it to show which
 * shortcuts reach the page in Brave.
 *
 * The matcher itself lives in `app/keys.ts`, which the app's own shortcuts use since M6; this
 * table stays the record of what spike B found, primaries and fallbacks alike.
 *
 * Talks to: `app/keys.ts`.
 */

import { matches, parseCombo, type Combo } from '../app/keys.ts';

/** The matcher, for the probe page. */
export { matches };

/** A row of the table in PLAN 4.12. */
export interface ShortcutRow {
  /** What the shortcut does in the app. */
  readonly action: string;
  readonly primary: Combo;
  /** The fallback the plan names for when the browser keeps the primary, or null if none. */
  readonly fallback: Combo | null;
}

/** Builds a row from text. */
function row(action: string, primary: string, fallback: string | null = null): ShortcutRow {
  return {
    action,
    primary: parseCombo(primary),
    fallback: fallback === null ? null : parseCombo(fallback),
  };
}

/** Every shortcut of PLAN 4.12, one row per key combination, in the plan's order. */
export const SHORTCUTS: readonly ShortcutRow[] = [
  row('New note', 'Alt+N'),
  row('Quick switcher', 'Ctrl+O', 'Alt+O'),
  row('Close tab', 'Alt+W', 'Alt+Shift+W'),
  row('Next tab in pane', 'Alt+PageDown', 'Alt+Shift+Right'),
  row('Previous tab in pane', 'Alt+PageUp', 'Alt+Shift+Left'),
  row('Split right / close split', 'Ctrl+Shift+\\', 'Alt+\\'),
  row('Focus left pane', 'Alt+1', 'Alt+Shift+1'),
  row('Focus right pane', 'Alt+2', 'Alt+Shift+2'),
  row('Save now and sync now', 'Ctrl+S'),
  row('Live preview / source mode', 'Ctrl+E', 'Alt+Shift+E'),
  row('Find in note', 'Ctrl+F'),
  row('Replace in note', 'Ctrl+H'),
  row('Search all notes', 'Ctrl+Shift+F', 'Alt+Shift+F'),
  row('Export to PDF', 'Ctrl+P'),
  row('Calendar', 'Alt+C'),
  row('Text colour', 'Alt+T'),
  row('Settings', 'Ctrl+,', 'Alt+,'),
  row('Show or hide sidebar', 'Ctrl+\\', 'Alt+Shift+\\'),
  row('Bold', 'Ctrl+B'),
  row('Italic', 'Ctrl+I'),
  row('Link', 'Ctrl+K'),
  row('Font size up', 'Alt+='),
  row('Font size down', 'Alt+-'),
  row('Font size reset', 'Alt+0'),
  row('Undo', 'Ctrl+Z'),
  row('Redo', 'Ctrl+Y'),
  row('Redo (alternative)', 'Ctrl+Shift+Z'),
  row('Rename in tree', 'F2'),
  row('Delete in tree', 'Delete'),
];
