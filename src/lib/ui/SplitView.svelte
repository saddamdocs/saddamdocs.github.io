<!--
  @component
  The editor area's panes side by side (PLAN 4.6): one pane, or two with a divider between them.
  The divider drags to resize, keeping each pane at least `MIN_PANE_WIDTH_PX` wide; a double-click
  sets it back to half; the arrow keys move it when it has the focus (the ARIA window splitter).
  The share is kept in this device's workspace, so it is restored on launch.

  Talks to: `app/session.svelte.ts`, `EditorPane.svelte`, `workspace/model.ts` (`clampDivider`),
  `config.ts`, `strings.ts`.
-->
<script lang="ts">
  import type { Session } from '../app/session.svelte.ts';
  import { DIVIDER_KEY_STEP, MIN_PANE_WIDTH_PX } from '../config.ts';
  import { tabs as t } from '../strings.ts';
  import { clampDivider } from '../workspace/model.ts';
  import EditorPane from './EditorPane.svelte';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();

  /** The editor area's width in px, measured by the browser. */
  let width = $state(0);
  let share = $derived(clampDivider(session.workspace.divider, width, MIN_PANE_WIDTH_PX));
  let split = $derived(session.workspace.panes.length > 1);

  /** Drags the divider; the pointer is captured so a fast drag over an editor keeps working. */
  function startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    const handle = event.currentTarget as HTMLElement;
    const area = handle.parentElement;
    if (area === null) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const box = area.getBoundingClientRect();
    const move = (e: PointerEvent): void => {
      session.setDivider(
        clampDivider((e.clientX - box.left) / box.width, box.width, MIN_PANE_WIDTH_PX),
      );
    };
    const up = (): void => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  }

  function onKey(event: KeyboardEvent): void {
    const step =
      event.key === 'ArrowLeft'
        ? -DIVIDER_KEY_STEP
        : event.key === 'ArrowRight'
          ? DIVIDER_KEY_STEP
          : 0;
    if (step === 0) return;
    event.preventDefault();
    session.setDivider(clampDivider(share + step, width, MIN_PANE_WIDTH_PX));
  }
</script>

<div class="split-view" class:split bind:clientWidth={width} data-testid="split-view">
  {#each session.workspace.panes as pane, index (pane.id)}
    {#if index === 1}
      <!-- A focusable separator is the ARIA "window splitter" pattern: keyboard users resize with
           the arrow keys. Svelte's a11y lint treats every separator as non-interactive. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div
        class="divider"
        role="separator"
        aria-orientation="vertical"
        aria-label={t.divider}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        tabindex="0"
        data-testid="pane-divider"
        onpointerdown={startDrag}
        ondblclick={() => session.setDivider(0.5)}
        onkeydown={onKey}
      ></div>
    {/if}
    <div
      class="slot"
      style:flex-basis={split ? `${String((index === 0 ? share : 1 - share) * 100)}%` : '100%'}
    >
      <EditorPane {session} {pane} {index} />
    </div>
  {/each}
</div>

<style>
  .split-view {
    display: flex;
    flex: 1;
    min-height: 0;
    min-width: 0;
  }
  .slot {
    flex-grow: 0;
    flex-shrink: 1;
    min-width: 0;
    min-height: 0;
  }
  .divider {
    position: relative;
    flex: none;
    width: 1px;
    background: var(--border);
    cursor: col-resize;
  }
  /* A wider invisible grip than the 1 px line, so the divider is easy to catch. */
  .divider::before {
    content: '';
    position: absolute;
    inset: 0 -3px;
    z-index: 4;
  }
  .divider:hover,
  .divider:focus-visible {
    background: var(--accent);
  }
</style>
