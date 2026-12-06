<!--
  @component
  A pane's tab bar (PLAN 4.6, 4.9) on `--panel`: the active tab takes `--paper` with a 3 px gold
  line on top; other tabs show muted text. Click activates, middle-click and the close button
  close. Tabs drag to reorder, to the other pane's tab bar, or onto a pane's body (see
  `EditorPane.svelte`); a gold bar shows where a dragged tab would land. The app's right-click menu
  offers History, "Download as .md", "Export to PDF", "Split right" or "Move to the other pane", and Close; the
  Calendar tab (PLAN 4.8) has a calendar icon, and its menu only moves and closes it.

  Tabs shrink down to `--tab-min-width`; below that the row of tabs scrolls sideways, the mouse
  wheel scrolls it too, and the active tab is always scrolled fully into view: after it is
  activated, opened, closed, moved or renamed, and when the row changes size (PLAN-ADDENDUM-1 8.5).
  When not all tabs fit, an "All tabs" button lists them, the active one marked.

  After the row of tabs, outside it so it never covers a tab, a button makes a new note in a new
  tab. At the right end sit three commands of the registry (`commands/registry.ts`, addendum 8.1):
  "Delete checked items" (addendum 8.2), Text colour, which opens the palette
  (`ColorPalette.svelte`) for the pane's selected text (PLAN 4.14), and Split (PLAN 4.1, 4.6).

  Talks to: `app/session.svelte.ts`, `commands/registry.ts`, `ColorPalette.svelte`,
  `ContextMenu.svelte`, `Icon.svelte`, `ui/drag.ts`, `strings.ts`.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Session } from '../app/session.svelte.ts';
  import {
    COMMANDS,
    runCommand,
    type CommandContext,
    type CommandId,
  } from '../commands/registry.ts';
  import {
    calendar as calendarText,
    history as historyText,
    openedFiles as openedText,
    status as t,
    tabs as tabText,
    transfer as transferText,
  } from '../strings.ts';
  import { CALENDAR_ID, type Pane } from '../workspace/model.ts';
  import ColorPalette from './ColorPalette.svelte';
  import ContextMenu, { type MenuEntry } from './ContextMenu.svelte';
  import { TAB_DRAG_TYPE } from './drag.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** The running session. */
    session: Session;
    /** The pane whose tabs this bar shows. */
    pane: Pane;
    /** The pane's index in the workspace. */
    index: number;
  }
  let { session, pane, index }: Props = $props();
  let menu: { x: number; y: number; entries: MenuEntry[] } | null = $state(null);
  /** Where a dragged tab would land, as a position among this pane's tabs, or null. */
  let dropIndex: number | null = $state(null);
  let tabList: HTMLDivElement | undefined = $state();

  let split = $derived(session.workspace.panes.length > 1);
  let paletteOpen = $derived(session.colorPalette?.pane === index);
  let colorButton: HTMLButtonElement | undefined = $state();
  /** Whether not all tabs fit in the row (addendum 8.5). */
  let overflowing = $state(false);
  let allTabsButton: HTMLButtonElement | undefined = $state();

  /** The context of the bar's commands: this pane. */
  function context(keyboard = false): CommandContext {
    return { session, pane: index, keyboard };
  }

  /** The buttons at the right end, in order (addendum 8.2). */
  const ACTIONS: readonly { id: CommandId; icon: 'tasks-delete' | 'text-color' | 'split' }[] = [
    { id: 'delete-checked', icon: 'tasks-delete' },
    { id: 'text-color', icon: 'text-color' },
    { id: 'toggle-split', icon: 'split' },
  ];

  /** The name a tab shows. */
  function tabName(itemId: string): string {
    return itemId === CALENDAR_ID ? calendarText.tab : session.itemName(itemId);
  }

  /** Scrolls the row just enough to show the active tab whole, and notes whether all tabs fit. */
  function showActive(): void {
    const list = tabList;
    if (list === undefined) return;
    overflowing = list.scrollWidth > list.clientWidth + 1;
    const el = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (el === null) return;
    const box = list.getBoundingClientRect();
    const tab = el.getBoundingClientRect();
    if (tab.left < box.left) list.scrollLeft -= box.left - tab.left;
    else if (tab.right > box.right) list.scrollLeft += tab.right - box.right;
  }

  // After a tab is activated, opened, closed, moved or renamed.
  $effect(() => {
    void pane.active;
    for (const tab of pane.tabs) void tabName(tab.itemId);
    void tick().then(showActive);
  });

  // When the row changes size: the pane, the split, the sidebar or the window.
  $effect(() => {
    const list = tabList;
    if (list === undefined) return undefined;
    const observer = new ResizeObserver(() => showActive());
    observer.observe(list);
    // The wheel scrolls the row sideways; a passive listener could not keep the page still.
    const onWheel = (event: WheelEvent): void => {
      if (event.deltaX !== 0 || list.scrollWidth <= list.clientWidth) return;
      event.preventDefault();
      list.scrollLeft += event.deltaY;
    };
    list.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      observer.disconnect();
      list.removeEventListener('wheel', onWheel);
    };
  });

  /** Opens the "All tabs" list under its button. */
  function openAllTabs(): void {
    const box = allTabsButton?.getBoundingClientRect();
    menu = {
      x: box?.left ?? 0,
      y: box?.bottom ?? 0,
      entries: pane.tabs.map((tab) => ({
        label: tabName(tab.itemId),
        checked: tab.id === pane.active,
        run: () => session.activateTab(tab.id),
      })),
    };
  }

  /** The position among the tabs for a drop at this pointer position: before the first tab whose
   * middle is to its right. */
  function positionAt(clientX: number): number {
    const tabs = tabList?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [];
    for (const [i, el] of [...tabs].entries()) {
      const box = el.getBoundingClientRect();
      if (clientX < box.left + box.width / 2) return i;
    }
    return pane.tabs.length;
  }

  function isTabDrag(event: DragEvent): boolean {
    return event.dataTransfer?.types.includes(TAB_DRAG_TYPE) === true;
  }

  function onDragOver(event: DragEvent): void {
    if (!isTabDrag(event)) return;
    // Accept the drag here, and keep it from the document's guard (PLAN 5.10).
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'move';
    dropIndex = positionAt(event.clientX);
  }

  function onDrop(event: DragEvent): void {
    if (!isTabDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const tabId = event.dataTransfer?.getData(TAB_DRAG_TYPE) ?? '';
    const at = positionAt(event.clientX);
    dropIndex = null;
    session.draggingTab = null;
    if (tabId !== '') session.moveTab(tabId, index, at);
  }

  function openMenu(event: MouseEvent, tabId: string, itemId: string): void {
    event.preventDefault();
    const move: MenuEntry = split
      ? {
          label: index === 0 ? tabText.moveToRight : tabText.moveToLeft,
          run: () => {
            const other = session.workspace.panes[1 - index];
            session.moveTab(tabId, 1 - index, other?.tabs.length ?? 0);
          },
        }
      : { label: tabText.splitRight, run: () => session.splitRight(tabId) };
    menu = {
      x: event.clientX,
      y: event.clientY,
      entries: [
        // A file outside the vault (PLAN-ADDENDUM-1 10): its copy in the vault.
        ...(session.external[itemId] !== undefined
          ? [{ label: openedText.makeCopy, run: () => void session.copyExternal(itemId) }, null]
          : []),
        ...(session.index.get(itemId)?.kind === 'note'
          ? [
              { label: historyText.menu, run: () => session.openHistory(tabId) },
              { label: transferText.downloadMd, run: () => void session.downloadNote(itemId) },
              { label: tabText.exportPdf, run: () => void session.printNote(itemId) },
              null,
            ]
          : []),
        move,
        null,
        { label: t.closeTab, run: () => void session.closeTab(tabId) },
      ],
    };
  }
</script>

<div class="tabbar" data-testid="tabbar">
  <div
    class="tabs"
    role="tablist"
    tabindex="-1"
    bind:this={tabList}
    ondragover={onDragOver}
    ondragleave={(e) => {
      if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null))
        dropIndex = null;
    }}
    ondrop={onDrop}
  >
    {#each pane.tabs as tab, i (tab.id)}
      {@const active = tab.id === pane.active}
      {@const name = tabName(tab.itemId)}
      <div
        class="tab"
        class:active
        class:drop-before={dropIndex === i}
        role="tab"
        tabindex={active ? 0 : -1}
        aria-selected={active}
        title={tab.itemId === CALENDAR_ID
          ? calendarText.tab
          : session.external[tab.itemId] !== undefined
            ? openedText.status(session.external[tab.itemId]?.fileName ?? '')
            : session.index.path(tab.itemId)}
        draggable="true"
        data-item={tab.itemId}
        onclick={() => session.activateTab(tab.id)}
        onkeydown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') session.activateTab(tab.id);
        }}
        onauxclick={(e) => {
          if (e.button === 1) void session.closeTab(tab.id);
        }}
        ondragstart={(e) => {
          e.dataTransfer?.setData(TAB_DRAG_TYPE, tab.id);
          if (e.dataTransfer !== null) e.dataTransfer.effectAllowed = 'move';
          session.draggingTab = tab.id;
        }}
        ondragend={() => {
          dropIndex = null;
          session.draggingTab = null;
        }}
        oncontextmenu={(e) => openMenu(e, tab.id, tab.itemId)}
      >
        {#if tab.itemId === CALENDAR_ID}
          <span class="icon"><Icon name="calendar" size={14} /></span>
        {/if}
        <span class="label">{name}</span>
        <button
          type="button"
          class="close"
          aria-label="{t.closeTab} {name}"
          title={t.closeTab}
          draggable="false"
          onclick={(e) => {
            e.stopPropagation();
            void session.closeTab(tab.id);
          }}
        >
          <Icon name="close" size={14} />
        </button>
      </div>
    {/each}
  </div>
  <button
    type="button"
    class="tool new-tab"
    class:drop-before={dropIndex === pane.tabs.length && pane.tabs.length > 0}
    title={tabText.newTab}
    aria-label={tabText.newTab}
    data-testid="new-tab"
    onclick={() => void session.newNote(undefined, true)}
  >
    <Icon name="plus" size={16} />
  </button>
  {#if overflowing}
    <button
      type="button"
      class="tool"
      title={tabText.allTabs}
      aria-label={tabText.allTabs}
      aria-haspopup="menu"
      data-testid="all-tabs"
      bind:this={allTabsButton}
      onclick={openAllTabs}
    >
      <Icon name="chevron-down" size={16} />
    </button>
  {/if}
  <div class="actions">
    {#each ACTIONS as action (action.id)}
      {@const command = COMMANDS[action.id]}
      {@const enabled = command.isEnabled(context())}
      {#if action.id === 'text-color'}
        <button
          type="button"
          class="tool"
          title={command.tooltip(context())}
          aria-label={command.label(context())}
          aria-haspopup="dialog"
          aria-expanded={paletteOpen}
          disabled={!enabled}
          bind:this={colorButton}
          data-testid="text-color"
          onclick={(e) => runCommand(action.id, context(e.detail === 0))}
        >
          <Icon name={action.icon} size={16} />
        </button>
      {:else}
        <button
          type="button"
          class="tool"
          title={command.tooltip(context())}
          aria-label={command.label(context())}
          aria-pressed={action.id === 'toggle-split' ? split : undefined}
          disabled={!enabled}
          data-testid={action.id === 'toggle-split' ? 'split-button' : action.id}
          onclick={(e) => runCommand(action.id, context(e.detail === 0))}
        >
          <Icon name={action.icon} size={16} />
        </button>
      {/if}
    {/each}
  </div>
</div>

{#if paletteOpen}
  <ColorPalette
    anchor={colorButton}
    keyboard={session.colorPalette?.keyboard === true}
    onApply={(color: string | null) => session.applyTextColor(color)}
    onClose={(refocus: boolean) => session.closeColorPalette(refocus)}
  />
{/if}

{#if menu}
  <ContextMenu entries={menu.entries} x={menu.x} y={menu.y} onClose={() => (menu = null)} />
{/if}

<style>
  .tabbar {
    display: flex;
    align-items: flex-end;
    height: 40px;
    /* The sidebar's colour, not PLAN 4.9's --panel: Felipe, M10a gate (DECISIONS A1 item 8). */
    background: var(--sidebar);
    border-bottom: 1px solid var(--border);
    font-family: var(--font-ui);
    font-size: 13px;
    user-select: none;
    /* PLAN-ADDENDUM-1 8.5: how narrow a tab gets before the row scrolls. */
    --tab-min-width: 96px;
  }
  .tabs {
    display: flex;
    align-items: flex-end;
    flex: 0 1 auto;
    gap: 2px;
    min-width: 0;
    height: 100%;
    padding: 0 0 0 8px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tab {
    position: relative;
    display: flex;
    flex: 0 1 200px;
    box-sizing: border-box;
    align-items: center;
    gap: 6px;
    min-width: var(--tab-min-width);
    max-width: 200px;
    height: 32px;
    padding: 0 6px 0 12px;
    border-radius: 6px 6px 0 0;
    color: var(--text-muted);
    cursor: default;
  }
  .tab:hover:not(.active) {
    background: var(--hover);
  }
  .tab.active {
    background: var(--paper);
    color: var(--text);
    box-shadow: inset 0 3px 0 var(--accent);
  }
  /* Where a dragged tab would land: a gold bar at the left edge of the tab after it. */
  .drop-before::before {
    content: '';
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: -2px;
    width: 2px;
    background: var(--accent);
  }
  .icon {
    display: inline-flex;
    margin-right: 6px;
  }
  .label {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .close {
    display: inline-flex;
    padding: 2px;
    border: none;
    border-radius: 3px;
    background: none;
    color: var(--text-muted);
  }
  .close:hover {
    background: var(--hover);
    color: var(--text);
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 2px;
    height: 100%;
    margin-left: auto;
    padding: 0 8px;
  }
  .tool {
    position: relative;
    display: inline-flex;
    flex: none;
    padding: 5px;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--text-muted);
  }
  .tabbar > .tool {
    align-self: center;
    margin-left: 4px;
  }
  .tool:hover:not(:disabled) {
    background: var(--hover);
    color: var(--text);
  }
  .tool[aria-pressed='true'] {
    color: var(--text);
  }
  .tool:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
