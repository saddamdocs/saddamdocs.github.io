<!--
  @component
  The app window (PLAN 4.1): the sidebar, the editor area with one or two panes (PLAN 4.6), and
  the status bar. Also owns the window title (PLAN 5.10: "<note name> — Tamanduá"), the app-wide
  shortcuts of PLAN 4.12, and the page-level hardening of PLAN 5.10: files dropped anywhere outside
  a drop target never open in the page, and the page never navigates away.

  Talks to: `app/session.svelte.ts`, `app/shortcuts.ts`, `channel.ts`, and the child components.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { Session } from '../app/session.svelte.ts';
  import { channel } from '../channel.ts';
  import { shortcutFor } from '../app/shortcuts.ts';
  import { activeTab, CALENDAR_ID } from '../workspace/model.ts';
  import {
    calendar as calendarText,
    notices as noticeText,
    transfer as transferText,
  } from '../strings.ts';
  import Banner from './Banner.svelte';
  import ConfirmDialog from './ConfirmDialog.svelte';
  import EditorMenu from './EditorMenu.svelte';
  import ImportSummary from './ImportSummary.svelte';
  import QuickSwitcher from './QuickSwitcher.svelte';
  import SettingsDialog from './SettingsDialog.svelte';
  import Sidebar from './Sidebar.svelte';
  import SidebarBar from './SidebarBar.svelte';
  import SplitView from './SplitView.svelte';
  import StatusBar from './StatusBar.svelte';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();

  let tab = $derived(activeTab(session.workspace));
  let note = $derived(tab === null ? undefined : session.index.get(tab.itemId));

  // PLAN 5.10: the window title names the note, or the Calendar.
  $effect(() => {
    const name = tab?.itemId === CALENDAR_ID ? calendarText.tab : note?.name;
    document.title = name === undefined ? channel.appName : `${name} — ${channel.appName}`;
  });

  // PLAN 4.8: today's date moves at midnight and when the window regains focus. Started once:
  // the start reads the date, which must not make this effect depend on it.
  $effect(() => untrack(() => session.today.start(window)));

  // Saving every open note when the page is hidden or closed (PLAN 4.4), and the workspace with
  // it, so open tabs and expanded folders are restored exactly (PLAN 4.6).
  $effect(() => session.saves.watch(window));
  $effect(() => {
    const flush = (): void => void session.flushWorkspace();
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  });

  // PLAN 5.8: catch up when the page is visible again, regains focus or comes back online;
  // upload at once when it loses focus or is hidden; close the stream after 60 s hidden.
  $effect(() => {
    const engine = session.sync;
    if (engine === null) return;
    const resume = (): void => engine.resume();
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') engine.hidden();
      else engine.resume();
    };
    const onBlur = (): void => void session.saveAndSync();
    window.addEventListener('online', resume);
    window.addEventListener('offline', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });

  // PLAN 4.12: the app-wide shortcuts, after every component had its turn. A key press a component
  // used (the editor's Ctrl+B, the tree's F2, the switcher's Enter) arrives cancelled and is left
  // alone. A shortcut is always cancelled, so the browser never acts on it (Ctrl+O, Ctrl+S, Ctrl+E,
  // Ctrl+\ and Ctrl+, have browser meanings); while a dialog is open only saving runs, so nothing
  // changes behind it. Dead keys and compositions are never shortcuts (PLAN 4.2, accented input).
  function onKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing) return;
    const shortcut = shortcutFor(event);
    if (shortcut === null) return;
    event.preventDefault();
    if (!shortcut.inDialogs && document.querySelector('dialog[open]') !== null) return;
    session.runShortcut(shortcut.action);
  }

  // PLAN 5.10, "Drag and drop": a file dropped outside a drop target must not open in the page.
  // Drop targets (the tree) stop the event themselves; whatever reaches the document is refused.
  function refuseDrop(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'none';
  }
</script>

<svelte:document ondragover={refuseDrop} ondrop={refuseDrop} />
<svelte:window onkeydown={onKey} />

<div class="shell" data-testid="shell">
  <div class="main">
    {#if session.workspace.sidebarVisible}
      <Sidebar {session} />
    {:else}
      <!-- PLAN-ADDENDUM-1 8.3: collapsed, the sidebar is a bar with one button. -->
      <SidebarBar {session} />
    {/if}
    <section class="editor-area">
      {#if session.reminder}
        <!-- PLAN 4.15: the export reminder, with "Export now" and "Later" (a day). -->
        <Banner
          kind="info"
          testid="export-reminder"
          text={transferText.reminder(
            session.lastExport === null
              ? null
              : Math.floor((Date.now() - session.lastExport) / 86_400_000),
          )}
          actions={[
            { label: noticeText.exportNow, run: () => void session.exportZip() },
            { label: transferText.later, run: () => void session.snoozeReminder() },
          ]}
        />
      {/if}
      <SplitView {session} />
    </section>
  </div>
  <StatusBar {session} />
</div>

<ConfirmDialog {session} />
<EditorMenu {session} />
<SettingsDialog {session} />
<ImportSummary {session} />
<QuickSwitcher {session} />

<style>
  .shell {
    display: flex;
    flex-direction: column;
    height: 100vh;
  }
  .main {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  .editor-area {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    background: var(--paper);
  }
</style>
