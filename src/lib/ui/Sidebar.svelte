<!--
  @component
  The sidebar (PLAN 4.1): the buttons new note, new folder, search, calendar, table of contents,
  Trash and settings; below them the files open from outside the vault (`OutsideFiles.svelte`,
  while there are any), the vault's name and its tree, the search across all notes (PLAN 4.7), the
  table of contents of the note in front (`OutlineView.svelte`, M10f gate), or the Trash.
  The calendar button opens the Calendar tab (PLAN 4.8). Resizable from 180 to 480 px by its right
  edge. At the right end of the row of buttons, "Collapse sidebar" (PLAN-ADDENDUM-1 8.3) runs the
  registry's `toggle-sidebar` command; collapsed, the sidebar is `SidebarBar.svelte`.

  Talks to: `app/session.svelte.ts`, `commands/registry.ts`, `FileTree.svelte`,
  `OutlineView.svelte`, `OutsideFiles.svelte`, `SearchView.svelte`, `TrashView.svelte`,
  `strings.ts`, `workspace/model.ts` for the width limits.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Session } from '../app/session.svelte.ts';
  import { COMMANDS, runCommand } from '../commands/registry.ts';
  import { sidebar as t } from '../strings.ts';
  import { SIDEBAR_LIMITS } from '../workspace/model.ts';
  import FileTree from './FileTree.svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import OutlineView from './OutlineView.svelte';
  import OutsideFiles from './OutsideFiles.svelte';
  import SearchView from './SearchView.svelte';
  import TrashView from './TrashView.svelte';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();
  let context = $derived({ session, pane: session.workspace.focused, keyboard: false });

  interface Button {
    icon: IconName;
    label: string;
    run?: () => void;
    pressed?: boolean;
    testid: string;
  }

  let buttons: Button[] = $derived([
    { icon: 'note-plus', label: t.newNote, run: () => void session.newNote(), testid: 'new-note' },
    {
      icon: 'folder-plus',
      label: t.newFolder,
      run: () => void session.newFolder(),
      testid: 'new-folder',
    },
    {
      icon: 'search',
      label: t.search,
      run: () => {
        if (session.sidebarView === 'search') session.sidebarView = 'tree';
        else session.openSearch();
      },
      pressed: session.sidebarView === 'search',
      testid: 'search',
    },
    {
      icon: 'calendar',
      label: t.calendar,
      run: () => session.openCalendar(),
      testid: 'calendar',
    },
    // Felipe, M10f gate: the table of contents, left of the Trash.
    {
      icon: 'list-tree',
      label: t.outline,
      run: () => (session.sidebarView = session.sidebarView === 'outline' ? 'tree' : 'outline'),
      pressed: session.sidebarView === 'outline',
      testid: 'outline-button',
    },
    {
      icon: 'trash',
      label: t.trash,
      run: () => (session.sidebarView = session.sidebarView === 'trash' ? 'tree' : 'trash'),
      pressed: session.sidebarView === 'trash',
      testid: 'trash-button',
    },
    {
      icon: 'settings',
      label: t.settings,
      run: () => session.openSettings(),
      testid: 'settings',
    },
  ]);

  /** Drags the sidebar's right edge. */
  function startResize(event: PointerEvent): void {
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = session.workspace.sidebarWidth;
    const move = (e: PointerEvent): void => {
      const width = Math.round(
        Math.min(SIDEBAR_LIMITS[1], Math.max(SIDEBAR_LIMITS[0], startWidth + e.clientX - startX)),
      );
      session.setWorkspace({ ...session.workspace, sidebarWidth: width });
    };
    const up = (): void => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  }

  function resizeKey(event: KeyboardEvent): void {
    const step = event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0;
    if (step === 0) return;
    event.preventDefault();
    const width = Math.min(
      SIDEBAR_LIMITS[1],
      Math.max(SIDEBAR_LIMITS[0], session.workspace.sidebarWidth + step),
    );
    session.setWorkspace({ ...session.workspace, sidebarWidth: width });
  }
</script>

<aside class="sidebar" style:width="{session.workspace.sidebarWidth}px" data-testid="sidebar">
  <div class="buttons">
    {#each buttons as b (b.testid)}
      <button
        type="button"
        class="tool"
        class:pressed={b.pressed}
        title={b.label}
        aria-label={b.label}
        aria-pressed={b.pressed}
        disabled={b.run === undefined}
        onclick={b.run}
        data-testid={b.testid}
      >
        <Icon name={b.icon} />
      </button>
    {/each}
    <button
      type="button"
      class="tool collapse"
      title={COMMANDS['toggle-sidebar'].tooltip(context)}
      aria-label={COMMANDS['toggle-sidebar'].label(context)}
      aria-expanded="true"
      data-testid="sidebar-collapse"
      onclick={(e) => {
        const fromKeyboard = e.detail === 0;
        runCommand('toggle-sidebar', context);
        // A keyboard user goes on from the bar's button, which expands it again.
        if (fromKeyboard)
          void tick().then(() =>
            document.querySelector<HTMLElement>('[data-testid="sidebar-expand"]')?.focus(),
          );
      }}
    >
      <Icon name="sidebar" />
    </button>
  </div>
  {#if session.sidebarView === 'trash'}
    <h2 class="title">{t.trashTitle}</h2>
    <TrashView {session} />
  {:else if session.sidebarView === 'search'}
    <h2 class="title">{t.searchTitle}</h2>
    <SearchView {session} />
  {:else if session.sidebarView === 'outline'}
    <h2 class="title">{t.outlineTitle}</h2>
    <OutlineView {session} />
  {:else}
    <!-- PLAN-ADDENDUM-1 10, M10f gate: open files from outside the vault, only while there are. -->
    {#if Object.keys(session.external).length > 0}
      <OutsideFiles {session} />
    {/if}
    <h2 class="title">{t.vaultName}</h2>
    <FileTree {session} />
  {/if}
  <!-- A focusable separator is the ARIA "window splitter" pattern: keyboard users resize with the
       arrow keys. Svelte's a11y lint treats every separator as non-interactive. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="resize"
    role="separator"
    aria-orientation="vertical"
    aria-label={t.resize}
    aria-valuemin={SIDEBAR_LIMITS[0]}
    aria-valuemax={SIDEBAR_LIMITS[1]}
    aria-valuenow={session.workspace.sidebarWidth}
    tabindex="0"
    onpointerdown={startResize}
    onkeydown={resizeKey}
  ></div>
</aside>

<style>
  .sidebar {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: none;
    min-height: 0;
    background: var(--sidebar);
    border-right: 1px solid var(--border);
    font-family: var(--font-ui);
    user-select: none;
  }
  /* One row of buttons is exactly as tall as the tab bar (40 px and its 1 px line, TabBar.svelte),
     so the two lines under them meet (Felipe, M10a gate). A narrow sidebar wraps to more rows. */
  .buttons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    align-content: center;
    gap: 2px;
    min-height: 40px;
    padding: 0 8px;
    border-bottom: 1px solid var(--border);
  }
  /* Eight buttons of 28 px fit one row of the 260 px sidebar (the table of contents made eight,
     M10f gate). */
  .tool {
    display: inline-flex;
    padding: 5px;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--text);
  }
  .collapse {
    margin-left: auto;
  }
  .tool:hover:not(:disabled),
  .tool.pressed {
    background: var(--hover);
  }
  .tool:disabled {
    color: var(--text-muted);
    opacity: 0.45;
    cursor: default;
  }
  .title {
    margin: 10px 16px 2px;
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .resize {
    position: absolute;
    top: 0;
    right: -3px;
    width: 6px;
    height: 100%;
    cursor: col-resize;
    z-index: 2;
  }
  .resize:hover,
  .resize:focus-visible {
    background: var(--border);
  }
</style>
