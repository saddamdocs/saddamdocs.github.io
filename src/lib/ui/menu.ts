/**
 * The entries of the app's menus (`ContextMenu.svelte`): the tree's, the tabs', the Trash's,
 * "All tabs", and the right-click menu in notes (PLAN-ADDENDUM-1 9.1, 9.2).
 *
 * Talks to: `icons.ts` (type only).
 */

import type { IconName } from './icons.ts';

/** One entry of a menu; `null` draws a separator. */
export type MenuEntry = {
  readonly label: string;
  /** What it does; an entry with a submenu needs none. */
  readonly run?: () => void;
  /** The entries of its submenu. */
  readonly submenu?: readonly MenuEntry[];
  /** An icon at the left. */
  readonly icon?: IconName;
  /** A round swatch of this colour at the left, in place of an icon (Format ▸ Highlight ▸). */
  readonly swatch?: string;
  /** The shortcut, shown at the right (PLAN-ADDENDUM-1 9.1). */
  readonly shortcut?: string;
  readonly danger?: boolean;
  readonly disabled?: boolean;
  /** The current choice among the entries, marked (the active tab, the line's type). */
  readonly checked?: boolean;
} | null;
