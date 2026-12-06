<!--
  @component
  One editor pane (PLAN 4.1, 4.6): its tab bar, the banners about its note (a failed save, a merge
  that kept both versions, a file outside the vault, PLAN-ADDENDUM-1 10), and the active tab's note, image, History view or the Calendar (PLAN
  4.8), whose code loads the first time it shows. A pointer press or
  the keyboard focus inside the pane focuses it, so the status bar and the window title follow.

  While a tab is dragged, a drop zone covers the pane's body (PLAN 4.6): with one pane, its right
  edge splits the view with the dragged tab; with two, dropping on the other pane moves the tab to
  the end of that pane's tab bar. The zone also keeps the drag away from the editor, which would
  read it as text.

  Talks to: `app/session.svelte.ts`, `TabBar.svelte`, `NoteEditor.svelte`, `ImageViewer.svelte`,
  `HistoryPanel.svelte`, `calendar/Calendar.svelte` (on demand), `Banner.svelte`, `ui/drag.ts`,
  `config.ts`, `strings.ts`.
-->
<script lang="ts">
  import type { Session } from '../app/session.svelte.ts';
  import { SPLIT_DROP_ZONE } from '../config.ts';
  import {
    calendar as calendarText,
    notices as noticeText,
    openedFiles as openedText,
    status as t,
    syncText,
    tabs as tabText,
  } from '../strings.ts';
  import { CALENDAR_ID, type Pane } from '../workspace/model.ts';
  import Banner from './Banner.svelte';
  import HistoryPanel from './HistoryPanel.svelte';
  import ImageViewer from './ImageViewer.svelte';
  import NoteEditor from './NoteEditor.svelte';
  import { TAB_DRAG_TYPE } from './drag.ts';
  import TabBar from './TabBar.svelte';

  interface Props {
    /** The running session. */
    session: Session;
    /** The pane. */
    pane: Pane;
    /** Its index: 0 for the left pane, 1 for the right one. */
    index: number;
  }
  let { session, pane, index }: Props = $props();

  let tab = $derived(pane.tabs.find((x) => x.id === pane.active) ?? null);
  let note = $derived(tab === null ? undefined : session.index.get(tab.itemId));
  let split = $derived(session.workspace.panes.length > 1);
  let focused = $derived(session.workspace.focused === index);
  /** The calendar's code, loaded the first time a Calendar tab shows (PLAN 8). */
  let calendarCode: ReturnType<typeof loadCalendar> | null = $state(null);
  $effect(() => {
    if (tab?.itemId === CALENDAR_ID && calendarCode === null) calendarCode = loadCalendar();
  });

  /** Loads the calendar's code; a failure is logged, and the tab says so. */
  function loadCalendar(): Promise<typeof import('../calendar/Calendar.svelte')> {
    const loading = import('../calendar/Calendar.svelte');
    loading.catch((error: unknown) => session.reportCalendarFailure(error));
    return loading;
  }

  /** Where a dragged tab would land: `split` (right edge), `here` (this pane), or nowhere. */
  let dropZone: 'split' | 'here' | null = $state(null);

  /** The drop a dragged tab would make at this point of the pane's body, or null. */
  function zoneAt(event: DragEvent): 'split' | 'here' | null {
    const dragged = session.draggingTab;
    if (dragged === null || event.dataTransfer?.types.includes(TAB_DRAG_TYPE) !== true) return null;
    if (split) return pane.tabs.some((x) => x.id === dragged) ? null : 'here';
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return event.clientX >= box.right - box.width * SPLIT_DROP_ZONE ? 'split' : null;
  }

  function onDragOver(event: DragEvent): void {
    // Whatever the zone, the document's guard must not see a tab drag (PLAN 5.10).
    event.preventDefault();
    event.stopPropagation();
    dropZone = zoneAt(event);
    if (event.dataTransfer !== null) event.dataTransfer.dropEffect = dropZone ? 'move' : 'none';
  }

  function onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const zone = zoneAt(event);
    const dragged = event.dataTransfer?.getData(TAB_DRAG_TYPE) ?? '';
    dropZone = null;
    session.draggingTab = null;
    if (dragged === '' || zone === null) return;
    if (zone === 'split') session.splitRight(dragged);
    else session.moveTab(dragged, index, pane.tabs.length);
  }
</script>

<!-- The pane follows the user's attention: a click or the focus inside it focuses it (PLAN 4.6). -->
<section
  class="editor-pane"
  class:focused
  class:split
  data-testid="pane"
  data-pane={index}
  aria-label={index === 0 ? tabText.leftPane : tabText.rightPane}
  onfocusin={() => session.focusPane(index)}
  onpointerdown={() => session.focusPane(index)}
>
  <TabBar {session} {pane} {index} />
  {#if tab && session.noteStatus[tab.itemId]?.save.status === 'failed' && session.external[tab.itemId] === undefined}
    {@const itemId = tab.itemId}
    <!-- PLAN 4.4: a failed save keeps the text, retries, and offers Retry and Export now. -->
    <Banner
      kind="error"
      text={noticeText.saveFailed}
      testid="save-failed"
      actions={[
        { label: noticeText.retry, run: () => session.saverOf(itemId)?.flush() },
        { label: noticeText.exportNow, run: () => session.openSettings('data') },
      ]}
    />
  {/if}
  {#if tab && session.conflicts[tab.itemId] !== undefined}
    {@const itemId = tab.itemId}
    {@const copyId = session.conflicts[itemId] ?? ''}
    {@const copy = session.index.get(copyId)}
    {#if copy !== undefined && session.index.isLive(copyId)}
      <!-- PLAN 4.5: a merge that kept both versions says so and offers the other one. -->
      <Banner
        kind="info"
        testid="conflict-banner"
        text={syncText.conflictBanner(copy.name)}
        actions={[
          { label: syncText.openOther, run: () => session.open(copyId, true) },
          { label: syncText.dismiss, run: () => session.dismissConflict(itemId) },
        ]}
      />
    {/if}
  {/if}
  {#if tab && session.external[tab.itemId] !== undefined}
    {@const itemId = tab.itemId}
    {@const file = session.external[itemId]}
    {@const copy = { label: openedText.makeCopy, run: () => void session.copyExternal(itemId) }}
    <!-- PLAN-ADDENDUM-1 10, M10f gate: the file is edited where it is; a copy is offered. -->
    {#if file?.changed === true}
      <Banner
        kind="error"
        testid="external-banner"
        text={openedText.bannerChanged}
        actions={[
          { label: openedText.overwrite, run: () => session.overwriteExternal(itemId) },
          copy,
        ]}
      />
    {:else if file?.access === 'ask'}
      <Banner
        kind="info"
        testid="external-banner"
        text={openedText.bannerAsk}
        actions={[
          { label: openedText.allowSaving, run: () => void session.allowSaving(itemId) },
          copy,
        ]}
      />
    {:else if file?.access === 'none'}
      <Banner kind="error" testid="external-banner" text={openedText.bannerNone} actions={[copy]} />
    {:else if file?.dismissed !== true}
      <Banner
        kind="info"
        testid="external-banner"
        text={openedText.banner}
        actions={[copy, { label: openedText.dismiss, run: () => session.dismissExternal(itemId) }]}
      />
    {/if}
  {/if}
  <div class="body">
    {#if tab?.itemId === CALENDAR_ID}
      {#if calendarCode !== null}
        {#await calendarCode then { default: Calendar }}
          <Calendar {session} />
        {:catch}
          <p class="empty" role="alert" data-testid="calendar-failed">{calendarText.loadFailed}</p>
        {/await}
      {/if}
    {:else if tab && note?.kind === 'file'}
      {#key tab.itemId}
        <ImageViewer {session} itemId={tab.itemId} />
      {/key}
    {:else if tab}
      <div class="note-row">
        <div class="note-editor">
          {#key `${tab.id}:${tab.itemId}:${String(session.textEpoch[tab.itemId] ?? 0)}`}
            <NoteEditor {session} {tab} pane={index} />
          {/key}
        </div>
        {#if session.historyTab === tab.id}
          {#key tab.itemId}
            <HistoryPanel {session} itemId={tab.itemId} />
          {/key}
        {/if}
      </div>
    {:else}
      <p class="empty">{t.emptyPane}</p>
    {/if}
    {#if session.draggingTab !== null}
      <div
        class="drop"
        style:--zone={SPLIT_DROP_ZONE}
        class:split-zone={dropZone === 'split'}
        class:here-zone={dropZone === 'here'}
        role="presentation"
        data-testid="pane-drop"
        ondragover={onDragOver}
        ondragleave={() => (dropZone = null)}
        ondrop={onDrop}
      ></div>
    {/if}
  </div>
</section>

<style>
  .editor-pane {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    height: 100%;
    background: var(--paper);
  }
  .body {
    position: relative;
    flex: 1;
    min-height: 0;
  }
  .note-row {
    display: flex;
    height: 100%;
  }
  .note-editor {
    flex: 1;
    min-width: 0;
  }
  .empty {
    margin: 64px auto;
    max-width: 360px;
    color: var(--text-muted);
    font-family: var(--font-ui);
    text-align: center;
    user-select: none;
  }
  .drop {
    position: absolute;
    inset: 0;
    z-index: 3;
  }
  /* The right edge where a dropped tab splits the view, and a whole pane a tab can move to. */
  .drop.split-zone {
    background: linear-gradient(
      to right,
      transparent calc(100% * (1 - var(--zone))),
      var(--selection) calc(100% * (1 - var(--zone)))
    );
    box-shadow: inset -3px 0 0 var(--accent);
  }
  .drop.here-zone {
    background: var(--selection);
    opacity: 0.6;
    box-shadow: inset 0 0 0 2px var(--accent);
  }
</style>
