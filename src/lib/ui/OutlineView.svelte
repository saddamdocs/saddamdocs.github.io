<!--
  @component
  The table of contents (Felipe, M10f gate), in the sidebar in place of the tree: the headings of
  the note in the focused pane, in order, each under the heading it belongs to, one step further
  in, with no `#` marks. A click shows that heading in the editor. It follows typing once typing
  pauses, and another note when another tab comes to the front.

  A heading's step is how many headings it sits under, so a `###` right after a `#` is one step in,
  not two, and a note that starts at `##` starts at the left edge.

  Talks to: `app/session.svelte.ts`, `editor/outline.ts` (through the session), `strings.ts`,
  `workspace/model.ts`.
-->
<script lang="ts">
  import type { Session } from '../app/session.svelte.ts';
  import type { Heading } from '../editor/outline.ts';
  import { sidebar as t } from '../strings.ts';
  import { activeTab } from '../workspace/model.ts';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();

  /** Indent per step, in px, as the tree's (FileTree.svelte). */
  const INDENT = 16;

  let itemId = $derived(activeTab(session.workspace)?.itemId ?? null);
  let headings = $derived(itemId === null ? null : session.headingsOf(itemId));
  let rows = $derived(headings === null ? [] : withSteps(headings));

  /** Each heading with its step: the number of headings above it that are of a higher level. */
  function withSteps(list: readonly Heading[]): { heading: Heading; step: number }[] {
    const open: number[] = [];
    return list.map((heading) => {
      while (open.length > 0 && (open[open.length - 1] ?? 0) >= heading.level) open.pop();
      const step = open.length;
      open.push(heading.level);
      return { heading, step };
    });
  }
</script>

<div class="outline" data-testid="outline">
  {#if headings === null}
    <p class="empty">{t.outlineNoNote}</p>
  {:else if rows.length === 0}
    <p class="empty">{t.outlineEmpty}</p>
  {:else}
    <ul aria-label={t.outline}>
      {#each rows as { heading, step } (heading.from)}
        <li>
          <button
            type="button"
            class="row"
            class:top={step === 0}
            style:padding-left="{8 + step * INDENT}px"
            data-level={heading.level}
            onclick={() => {
              if (itemId !== null) session.goToHeading(itemId, heading.from);
            }}
          >
            <span class="name">{heading.text}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .outline {
    flex: 1;
    overflow: auto;
    padding: 4px 8px 24px;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .empty {
    margin: 12px 8px;
    color: var(--text-muted);
    font-size: 13px;
  }
  .row {
    position: relative;
    isolation: isolate;
    display: flex;
    align-items: center;
    width: 100%;
    min-height: var(--tree-row-height);
    padding-right: 8px;
    border: none;
    background: none;
    color: var(--text);
    font-family: inherit;
    font-size: var(--tree-font-size);
    text-align: left;
    cursor: default;
  }
  .row.top {
    font-weight: 600;
  }
  .row::after {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    border-radius: 4px;
    pointer-events: none;
  }
  .row:hover::after {
    background: var(--hover);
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
