/**
 * The entries of the right-click menu in notes (PLAN-ADDENDUM-1 9.1, 9.2), in the order Felipe
 * approved at the M10a gate (DECISIONS A1 items 4 and 6; `docs/reference/Right_click_menu.png`,
 * `Table_menu_1.png`, `Table_menu_2.png`):
 *
 * Format ▸, Paragraph ▸, Insert ▸ | Delete checked items | inside a table: Row ▸, Column ▸,
 * Remove header (or Use first row as header) | Sort by column (A to Z), (Z to A), Delete table.
 *
 * Every entry runs a command of the registry (8.1); an entry that does not apply is disabled, not
 * hidden. Icons are Lucide's shapes (`Icon.svelte`); the highlight colours show a swatch.
 *
 * Talks to: `commands/registry.ts`, `commands/editor.ts`, `settings/themes.ts`, `strings.ts`.
 */

import { PARAGRAPH_TYPES } from '../commands/editor.ts';
import { COMMANDS, runCommand, type CommandContext, type CommandId } from '../commands/registry.ts';
import type { LineType } from '../editor/format.ts';
import { HIGHLIGHT_COLORS } from '../settings/themes.ts';
import { menuText as t } from '../strings.ts';
import type { IconName } from './icons.ts';
import type { MenuEntry } from './menu.ts';

/** The icon of each command that the menu shows. */
const ICONS: Partial<Record<CommandId, IconName>> = {
  'format-bold': 'bold',
  'format-italic': 'italic',
  'format-strikethrough': 'strikethrough',
  'format-code': 'code-xml',
  'format-math': 'sigma',
  'text-color': 'text-color',
  'format-clear': 'eraser',
  'paragraph-bullet': 'list',
  'paragraph-numbered': 'list-ordered',
  'paragraph-task': 'square-check',
  'paragraph-heading1': 'heading-1',
  'paragraph-heading2': 'heading-2',
  'paragraph-heading3': 'heading-3',
  'paragraph-body': 'align-left',
  'paragraph-quote': 'quote',
  'insert-link': 'link',
  'insert-footnote': 'file-pen-line',
  'insert-table': 'table',
  'insert-rule': 'minus',
  'insert-code-block': 'code',
  'insert-math-block': 'square-sigma',
  'delete-checked': 'tasks-delete',
  'table-add-row-before': 'panel-top-close',
  'table-add-row-after': 'panel-bottom-close',
  'table-move-row-up': 'arrow-up',
  'table-move-row-down': 'arrow-down',
  'table-duplicate-row': 'copy',
  'table-delete-row': 'trash-2',
  'table-add-column-before': 'panel-left-close',
  'table-add-column-after': 'panel-right-close',
  'table-move-column-left': 'arrow-left',
  'table-move-column-right': 'arrow-right',
  'table-align-left': 'align-left',
  'table-align-center': 'align-center',
  'table-align-right': 'align-right',
  'table-duplicate-column': 'copy',
  'table-delete-column': 'trash-2',
  'table-sort-ascending': 'arrow-down-a-z',
  'table-sort-descending': 'arrow-up-z-a',
  'table-delete-table': 'trash-2',
  'table-remove-header': 'panel-top',
  'table-restore-header': 'panel-top',
};

/**
 * The entries of the menu.
 *
 * @param context - The pane, the session, and the menu's target.
 * @param onRun - Called after an entry's command ran (the menu is closed first by the menu).
 * @returns The entries; the table items only when the menu was opened in a table.
 */
export function editorMenuEntries(context: CommandContext, onRun?: () => void): MenuEntry[] {
  const entry = (id: CommandId, extra: Partial<NonNullable<MenuEntry>> = {}): MenuEntry => {
    const command = COMMANDS[id];
    const checked = command.isChecked?.(context);
    const icon = ICONS[id];
    return {
      label: command.label(context),
      ...(icon === undefined ? {} : { icon }),
      ...(command.shortcut === undefined ? {} : { shortcut: command.shortcut }),
      ...(checked === undefined ? {} : { checked }),
      disabled: !command.isEnabled(context),
      run: () => {
        runCommand(id, context);
        onRun?.();
      },
      ...extra,
    };
  };
  const highlight: MenuEntry[] = [
    ...HIGHLIGHT_COLORS.map((color) => entry(`highlight-${color.id}`, { swatch: color.stored })),
    null,
    entry('highlight-remove', { icon: 'eraser' }),
  ];
  const format: MenuEntry[] = [
    entry('format-bold'),
    entry('format-italic'),
    entry('format-strikethrough'),
    { label: t.highlight, icon: 'highlighter', submenu: highlight },
    null,
    entry('format-code'),
    entry('format-math'),
    entry('text-color'),
    null,
    entry('format-clear'),
  ];
  const paragraph = (type: LineType): MenuEntry => entry(`paragraph-${type}`);
  const paragraphs: MenuEntry[] = [
    ...PARAGRAPH_TYPES.slice(0, 3).map(paragraph),
    null,
    ...PARAGRAPH_TYPES.slice(3, 7).map(paragraph),
    null,
    paragraph('quote'),
  ];
  const insert: MenuEntry[] = [
    entry('insert-link'),
    entry('insert-footnote'),
    entry('insert-table'),
    {
      label: t.callout,
      icon: 'quote',
      submenu: [
        entry('insert-callout-note'),
        entry('insert-callout-warning'),
        entry('insert-callout-quote'),
      ],
    },
    entry('insert-rule'),
    null,
    entry('insert-code-block'),
    entry('insert-math-block'),
  ];
  const entries: MenuEntry[] = [
    { label: t.format, icon: 'brush', submenu: format },
    { label: t.paragraph, icon: 'pilcrow', submenu: paragraphs },
    { label: t.insert, icon: 'list-plus', submenu: insert },
    null,
    entry('delete-checked'),
  ];
  if (context.menu?.table != null) {
    entries.push(
      null,
      {
        label: t.row,
        icon: 'table',
        submenu: [
          entry('table-add-row-before'),
          entry('table-add-row-after'),
          null,
          entry('table-move-row-up'),
          entry('table-move-row-down'),
          null,
          entry('table-duplicate-row'),
          entry('table-delete-row'),
        ],
      },
      {
        label: t.column,
        icon: 'table',
        submenu: [
          entry('table-add-column-before'),
          entry('table-add-column-after'),
          null,
          entry('table-move-column-left'),
          entry('table-move-column-right'),
          null,
          entry('table-align-left'),
          entry('table-align-center'),
          entry('table-align-right'),
          null,
          entry('table-duplicate-column'),
          entry('table-delete-column'),
        ],
      },
      // One item, named by what it would do (M10e gate: a table without a header).
      COMMANDS['table-restore-header'].isEnabled(context)
        ? entry('table-restore-header')
        : entry('table-remove-header'),
      null,
      entry('table-sort-ascending'),
      entry('table-sort-descending'),
      entry('table-delete-table'),
    );
  }
  return entries;
}
