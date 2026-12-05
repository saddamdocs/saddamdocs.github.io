/**
 * One list of commands (PLAN-ADDENDUM-1 8.1): every user action that more than one place offers is
 * one entry here, with an id, its label from `strings.ts`, its shortcut if it has one,
 * `isEnabled(context)` and `run(context)`. The tab bar's buttons, the app-wide shortcuts and the
 * right-click menu in notes (9.1, 9.2) call these entries, never copies of their own. The menu's
 * editing commands live in `commands/editor.ts` and are merged here. This is not a command
 * palette, which stays a non-goal.
 *
 * A command reads and changes the app only through the session it is given, so the session's
 * reactive state makes the buttons follow: a label or `isEnabled` read in a component's template
 * updates when the state it reads changes.
 *
 * Talks to: `app/session.svelte.ts` (type only; the session is passed in), `commands/editor.ts`,
 * `strings.ts`.
 */

import type { Session } from '../app/session.svelte.ts';
import type { MenuTarget } from '../editor/contextMenu.ts';
import { EDITOR_COMMANDS, type EditorCommandId } from './editor.ts';
import { menuText, sidebar as sidebarText, tabs as tabText } from '../strings.ts';

/** What a command acts on. */
export interface CommandContext {
  /** The running session. */
  readonly session: Session;
  /** The pane it acts on: the tab bar's own pane, or the focused one. */
  readonly pane: number;
  /** Started from the keyboard (a shortcut, or Enter on a button). */
  readonly keyboard: boolean;
  /** Started from the right-click menu in a note: where it was opened and on what (9.1). */
  readonly menu?: MenuTarget;
}

/** One user action. */
export interface Command {
  /** Its id, as the shortcuts and the tests name it. */
  readonly id: CommandId;
  /** Its name, for buttons and menus; it may depend on the state (Split or Close the split). */
  label(context: CommandContext): string;
  /** The tooltip: the name with its shortcut, a count, or why it is disabled. */
  tooltip(context: CommandContext): string;
  /** Its shortcut as PLAN 4.12 writes it, if it has one. */
  readonly shortcut?: string;
  /** Whether it can run now. */
  isEnabled(context: CommandContext): boolean;
  /** Whether a menu ticks it: the line's type, a column's alignment. */
  isChecked?(context: CommandContext): boolean;
  /** Runs it; does nothing when it is not enabled. */
  run(context: CommandContext): void;
}

/** The ids of the commands. */
export type CommandId =
  'delete-checked' | 'text-color' | 'toggle-split' | 'toggle-sidebar' | EditorCommandId;

/** How many checked tasks the pane's note has, or 0 when it shows no note. */
function checkedCount({ session, pane }: CommandContext): number {
  return session.paneCheckedCount(pane);
}

/** The commands, written out; exported below as `COMMANDS`. */
const ALL: { readonly [id in CommandId]: Command } = {
  ...EDITOR_COMMANDS,
  'delete-checked': {
    id: 'delete-checked',
    label: () => tabText.deleteChecked,
    tooltip: (c) => {
      const n = checkedCount(c);
      return n === 0 ? tabText.deleteCheckedNone : tabText.deleteCheckedCount(n);
    },
    isEnabled: (c) => checkedCount(c) > 0,
    run: (c) => {
      if (checkedCount(c) > 0) void c.session.deleteCheckedItems(c.pane);
    },
  },
  'text-color': {
    id: 'text-color',
    shortcut: 'Alt+T',
    /** The tab bar's tooltip carries the shortcut; the menu shows it apart (9.1). */
    label: (c) => (c.menu === undefined ? tabText.textColor : menuText.textColor),
    tooltip: (c) =>
      c.session.paneHasSelection(c.pane) ? tabText.textColor : tabText.textColorNoSelection,
    isEnabled: (c) => c.session.paneHasSelection(c.pane),
    run: (c) => {
      if (c.session.colorPalette?.pane === c.pane) c.session.closeColorPalette();
      else c.session.openColorPalette(c.pane, c.keyboard);
    },
  },
  'toggle-split': {
    id: 'toggle-split',
    shortcut: 'Ctrl+Shift+\\',
    label: (c) => (c.session.workspace.panes.length > 1 ? tabText.closeSplit : tabText.splitRight),
    tooltip: (c) =>
      c.session.workspace.panes.length > 1 ? tabText.closeSplit : tabText.splitRight,
    isEnabled: () => true,
    run: (c) => {
      c.session.toggleSplit();
    },
  },
  'toggle-sidebar': {
    id: 'toggle-sidebar',
    shortcut: 'Ctrl+\\',
    /** "Collapse sidebar" while expanded, "Expand sidebar" on the bar. */
    label: (c) =>
      c.session.workspace.sidebarVisible ? sidebarText.collapseLabel : sidebarText.expandLabel,
    /** The same, with the shortcut. */
    tooltip: (c) =>
      c.session.workspace.sidebarVisible ? sidebarText.collapse : sidebarText.expand,
    /** Always: the sidebar is either expanded or a bar (PLAN-ADDENDUM-1 8.3). */
    isEnabled: () => true,
    /** Collapses or expands it. */
    run: (c) => {
      c.session.toggleSidebar();
    },
  },
};

/** Every command, by id. */
export const COMMANDS = ALL;

/**
 * Runs a command if it is enabled.
 *
 * @param id - Which command.
 * @param context - What it acts on.
 * @returns Whether it ran.
 */
export function runCommand(id: CommandId, context: CommandContext): boolean {
  const command = COMMANDS[id];
  if (!command.isEnabled(context)) return false;
  command.run(context);
  return true;
}
