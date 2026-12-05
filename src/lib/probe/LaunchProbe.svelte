<!--
  @component
  Spike of PLAN-ADDENDUM-1 5.3, on the next channel only: shows on screen what arrives when the
  user opens a `.md` file with the installed "Tamanduá (next)". It installs the consumer of
  `window.launchQueue` when it mounts (Chromium queues launches until then) and lists each launch
  in a card at the top right: when it arrived, whether this window was opened for it or was
  already open (which tells whether the manifest's `launch_handler` was honoured), and each file's
  name, size and whether its text could be read.

  In the app the card appears only when a file arrives, and closes with its button. On the probe
  page (`?probe`, where the handler's action `?probe=files` leads) it is always shown, waiting.
  Nothing is imported, and names and text are never logged (addendum 5.3).

  App.svelte loads it on the next channel only; `vite.config.ts` leaves it out of stable builds.

  Talks to: `probe/launch.ts`, `strings.ts`.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { fileProbe as t } from '../strings.ts';
  import { launchQueueOf, readLaunch, type LaunchReport } from './launch.ts';

  interface Props {
    /** True while the probe page is shown: the card then shows even before a file arrives. */
    inProbePage: boolean;
  }
  let { inProbePage }: Props = $props();

  // Read once at start: the probe page's Back button changes the address later.
  const openedForFiles = new URLSearchParams(location.search).get('probe') === 'files';
  const displayMode = window.matchMedia('(display-mode: standalone)').matches
    ? t.standalone
    : t.tab;
  let hasQueue = $state(true);
  let reports: LaunchReport[] = $state([]);
  let dismissed = $state(false);

  onMount(() => {
    const queue = launchQueueOf(window);
    hasQueue = queue !== null;
    queue?.setConsumer((params) => {
      // An ordinary start of the app also goes through the queue, with no files.
      if (params.files.length === 0) return;
      void readLaunch(params, performance.now(), openedForFiles).then((report) => {
        reports = [...reports, report];
        dismissed = false;
      });
    });
  });

  let shown = $derived(!dismissed && (inProbePage || reports.length > 0));
</script>

{#if shown}
  <section class="launch-probe" aria-label={t.title} data-testid="launch-probe">
    <header>
      <h2>{t.title}</h2>
      {#if !inProbePage}
        <button type="button" class="secondary" onclick={() => (dismissed = true)}>
          {t.close}
        </button>
      {/if}
    </header>
    <p class="meta">{displayMode}</p>
    {#if !hasQueue}
      <p data-testid="launch-no-queue">{t.noQueue}</p>
    {:else if reports.length === 0}
      <p>{t.intro}</p>
      <p class="meta">{t.waiting}</p>
    {/if}
    {#each reports as report, i (i)}
      <div class="launch" data-testid="launch-report">
        <p class="meta">
          {t.arrived((report.afterMs / 1000).toFixed(1))}
          {report.openedForIt ? t.openedForIt : t.alreadyOpen}
        </p>
        <ul>
          {#each report.files as file, j (j)}
            <li>
              <strong>{file.name}</strong>:
              {#if file.kind === 'directory'}
                {t.folder}
              {:else if file.error !== null}
                {t.notRead(file.error)}
              {:else if file.size !== null && file.chars !== null}
                {t.read(file.size, file.chars)}
              {:else}
                {t.noFile}
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  </section>
{/if}

<style>
  .launch-probe {
    position: fixed;
    top: 12px;
    right: 12px;
    z-index: 60;
    width: min(420px, calc(100vw - 24px));
    max-height: calc(100vh - 24px);
    overflow: auto;
    padding: 12px 16px;
    border: 1px solid var(--border);
    border-left: 4px solid var(--accent);
    border-radius: 6px;
    background: var(--paper);
    box-shadow: 0 6px 20px color-mix(in srgb, var(--dark) 14%, transparent);
    color: var(--text);
    font-family: var(--font-ui);
    font-size: 14px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  h2 {
    margin: 0;
    font-size: 15px;
  }
  .meta {
    color: var(--text-muted);
  }
  .launch + .launch {
    border-top: 1px solid var(--border);
  }
  ul {
    margin: 4px 0 8px;
    padding-left: 18px;
    overflow-wrap: anywhere;
  }
</style>
