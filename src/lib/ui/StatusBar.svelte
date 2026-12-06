<!--
  @component
  The status bar (PLAN 4.1, 4.9) on `--panel` in muted text: the focused pane's note (PLAN 4.6):
  its path (a file outside the vault: its name, PLAN-ADDENDUM-1 10), its save state on this device ("Saving", "Saved"), and its word count; then the sync
  chip, and the week chip ("WN 47", PLAN 4.8), which opens the calendar and can be turned off in
  Settings. With the Calendar focused, only the chips show.

  Talks to: `app/session.svelte.ts`, `calendar/weeks.ts`, `workspace/model.ts`, `strings.ts`.
-->
<script lang="ts">
  import type { Session } from '../app/session.svelte.ts';
  import { isoWeek } from '../calendar/weeks.ts';
  import { calendar as calendarText, openedFiles as openedText, status as t } from '../strings.ts';
  import { activeTab, CALENDAR_ID } from '../workspace/model.ts';
  import SyncChip from './SyncChip.svelte';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();

  let tab = $derived(activeTab(session.workspace));
  let showsNote = $derived(tab !== null && tab.itemId !== CALENDAR_ID);
  let week = $derived.by(() => {
    const { year, month, day } = session.today.current;
    return isoWeek(year, month, day);
  });
  let saveText = $derived(
    session.saveState.status === 'clean'
      ? t.saved
      : session.saveState.status === 'failed'
        ? t.notSaved
        : t.saving,
  );
</script>

<footer class="status" data-testid="statusbar">
  {#if tab && showsNote}
    <span class="path" data-testid="status-path">
      {session.external[tab.itemId] !== undefined
        ? openedText.status(session.external[tab.itemId]?.fileName ?? '')
        : session.index.path(tab.itemId)}
    </span>
    <span class="spacer"></span>
    <span class:failed={session.saveState.status === 'failed'} data-testid="save-state">
      {saveText}
    </span>
    {#if session.chip.kind !== 'off'}
      <!-- The chip draws nothing while sync is off, and its separator goes with it. -->
      <span class="dot">·</span>
      <SyncChip {session} />
    {/if}
    {#if session.isText(tab.itemId)}
      <span class="dot">·</span>
      <span data-testid="word-count">{t.words(session.wordCount)}</span>
    {/if}
  {:else}
    <span class="spacer"></span>
    <SyncChip {session} />
  {/if}
  {#if session.settings.weekChip}
    {#if showsNote || session.chip.kind !== 'off'}
      <span class="dot">·</span>
    {/if}
    <button
      type="button"
      class="week"
      title={calendarText.chipTitle(week.week, week.year)}
      onclick={() => session.openCalendar()}
      data-testid="week-chip"
    >
      {calendarText.chip(week.week)}
    </button>
  {/if}
</footer>

<style>
  .status {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 26px;
    padding: 0 12px;
    background: var(--panel);
    border-top: 1px solid var(--border);
    color: var(--text-muted);
    font-family: var(--font-ui);
    font-size: 12px;
    user-select: none;
  }
  .path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .spacer {
    flex: 1;
  }
  .week {
    padding: 1px 6px;
    border: none;
    border-radius: 4px;
    background: none;
    color: inherit;
    font: inherit;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  .week:hover {
    background: var(--hover);
    color: var(--text);
  }
  .failed {
    color: var(--danger);
    font-weight: 600;
  }
</style>
