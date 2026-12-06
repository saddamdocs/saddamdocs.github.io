<!--
  @component
  The files outside the vault that are open in tabs (PLAN-ADDENDUM-1 10, Felipe at the M10f gate):
  under the heading "Outside the vault", drawn like the vault's "Notes", above the tree. Each row is
  one file, drawn like a note of the tree; a click shows its tab, and its right-click menu makes a
  copy in the vault or closes it. A file leaves the list when its last tab closes; with none, the
  parent shows nothing at all.

  Talks to: `app/session.svelte.ts`, `workspace/model.ts`, `ContextMenu.svelte`, `strings.ts`.
-->
<script lang="ts">
  import type { Session } from '../app/session.svelte.ts';
  import { openedFiles as t, status as statusText } from '../strings.ts';
  import { activeTab } from '../workspace/model.ts';
  import ContextMenu, { type MenuEntry } from './ContextMenu.svelte';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();

  let files = $derived(Object.entries(session.external));
  let active = $derived(activeTab(session.workspace)?.itemId ?? null);
  let menu: { x: number; y: number; entries: MenuEntry[] } | null = $state(null);

  /** Closes every tab of a file. */
  function closeFile(id: string): void {
    for (const pane of session.workspace.panes) {
      for (const tab of pane.tabs) if (tab.itemId === id) void session.closeTab(tab.id);
    }
  }
</script>

<h2 class="title">{t.sidebarTitle}</h2>
<ul class="outside" aria-label={t.sidebarTitle} data-testid="outside-files">
  {#each files as [id, file] (id)}
    <li>
      <button
        type="button"
        class="row"
        class:selected={id === active}
        aria-current={id === active ? 'page' : undefined}
        title={t.status(file.fileName)}
        data-id={id}
        onclick={() => session.open(id)}
        oncontextmenu={(e) => {
          e.preventDefault();
          menu = {
            x: e.clientX,
            y: e.clientY,
            entries: [
              { label: t.makeCopy, run: () => void session.copyExternal(id) },
              null,
              { label: statusText.closeTab, run: () => closeFile(id) },
            ],
          };
        }}
      >
        <span class="name">{file.name}</span>
      </button>
    </li>
  {/each}
</ul>

{#if menu}
  <ContextMenu entries={menu.entries} x={menu.x} y={menu.y} onClose={() => (menu = null)} />
{/if}

<style>
  /* The sidebar's heading, as over the vault's tree (Sidebar.svelte). */
  .title {
    margin: 10px 16px 2px;
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .outside {
    flex: none;
    max-height: 30%;
    overflow: auto;
    margin: 0;
    padding: 4px 8px 6px;
    list-style: none;
  }
  /* A note's row of the tree (FileTree.svelte): the name where a top-level note's name is. */
  .row {
    position: relative;
    isolation: isolate;
    display: flex;
    align-items: center;
    width: 100%;
    min-height: var(--tree-row-height);
    padding: 0 8px 0 26px;
    border: none;
    background: none;
    font-family: inherit;
    text-align: left;
    color: var(--text);
    font-size: var(--tree-font-size);
    cursor: default;
  }
  .row::after {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    border-radius: 4px;
    pointer-events: none;
  }
  .row:hover::after,
  .row.selected::after {
    background: var(--hover);
  }
  .row.selected::before {
    content: '';
    position: absolute;
    left: 0;
    top: 4px;
    bottom: 4px;
    width: 3px;
    border-radius: 2px;
    background: var(--accent);
  }
  .row:focus-visible {
    outline: none;
  }
  .row:focus-visible::after {
    outline: 2px solid var(--dark);
    box-shadow: 0 0 0 4px var(--accent);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
