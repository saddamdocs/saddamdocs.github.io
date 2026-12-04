<!--
  @component
  The quick switcher (PLAN 4.6, Ctrl+O): a modal box near the top of the window with a search field
  and the notes that match it, fuzzily, by name and path (`workspace/fuzzy.ts`). The arrow keys
  move through the list; Enter opens the note in the focused pane, Ctrl+Enter in a new tab, and a
  click or a middle-click does the same. When nothing matches, Enter creates a note with the typed
  name at the top of the vault; a name the rules refuse shows the reason. Escape closes it.

  It is a `<dialog>` opened with `showModal`, so the browser keeps the focus inside it, and the app's
  shortcuts stand aside while it is open.

  Talks to: `app/session.svelte.ts`, `workspace/fuzzy.ts`, `config.ts`, `strings.ts`.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Session } from '../app/session.svelte.ts';
  import { SWITCHER_MAX_RESULTS } from '../config.ts';
  import { switcher as t } from '../strings.ts';
  import { searchNotes } from '../workspace/fuzzy.ts';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();
  let dialog: HTMLDialogElement | undefined = $state();
  let query = $state('');
  let chosen = $state(0);
  /** Why the typed name could not become a note, or ''. */
  let refusal = $state('');

  let results = $derived(
    session.switcherOpen ? searchNotes(session.index, query, SWITCHER_MAX_RESULTS) : [],
  );
  let canCreate = $derived(results.length === 0 && query.trim() !== '');

  $effect(() => {
    if (dialog === undefined) return;
    if (session.switcherOpen && !dialog.open) {
      query = '';
      refusal = '';
      chosen = 0;
      dialog.showModal();
    }
    if (!session.switcherOpen && dialog.open) dialog.close();
  });

  /** Splits a name into runs of matched and unmatched characters, for highlighting. */
  function segments(name: string, positions: readonly number[]): { text: string; hit: boolean }[] {
    const hits = new Set(positions);
    const out: { text: string; hit: boolean }[] = [];
    for (let i = 0; i < name.length; i += 1) {
      const hit = hits.has(i);
      const last = out.at(-1);
      if (last?.hit === hit) out[out.length - 1] = { text: last.text + (name[i] ?? ''), hit };
      else out.push({ text: name[i] ?? '', hit });
    }
    return out;
  }

  /**
   * Closes the switcher before anything opens: closing hands the focus back to where it was, and
   * that focus must not land after the note's pane has taken the focus.
   */
  function close(): void {
    dialog?.close();
    session.switcherOpen = false;
  }

  /** Opens a result, then puts the focus in its editor. */
  function openResult(id: string, newTab: boolean): void {
    close();
    session.open(id, newTab);
    void tick().then(() => session.focusEditor());
  }

  async function create(newTab: boolean): Promise<void> {
    const reason = await session.createNamedNote(query, newTab);
    if (reason !== null) {
      refusal = reason;
      return;
    }
    close();
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      // Closed here, at once: the dialog's own `close` event comes a task later.
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const n = results.length;
      if (n > 0) chosen = (chosen + (event.key === 'ArrowDown' ? 1 : n - 1)) % n;
      document.getElementById(`switcher-${String(chosen)}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      const newTab = event.ctrlKey;
      const result = results[chosen];
      if (result !== undefined) openResult(result.id, newTab);
      else if (canCreate) void create(newTab);
    }
  }
</script>

<dialog
  bind:this={dialog}
  class="switcher"
  aria-label={t.label}
  data-testid="quick-switcher"
  oncancel={() => (session.switcherOpen = false)}
  onclose={() => {
    // The event comes a task after the close: when Ctrl+O reopened the switcher in between, this
    // event is stale and the switcher stays open.
    if (dialog?.open !== true) session.switcherOpen = false;
  }}
>
  {#if session.switcherOpen}
    <input
      class="query"
      type="text"
      placeholder={t.placeholder}
      aria-label={t.placeholder}
      aria-controls="switcher-list"
      aria-activedescendant={results.length > 0 ? `switcher-${String(chosen)}` : undefined}
      autocomplete="off"
      spellcheck="false"
      bind:value={query}
      oninput={() => {
        chosen = 0;
        refusal = '';
      }}
      onkeydown={onKey}
      data-testid="switcher-input"
    />
    <ul id="switcher-list" class="results" role="listbox" aria-label={t.label}>
      {#each results as result, i (result.id)}
        <!-- The options never take the focus: the field keeps it and points at the chosen one
             (aria-activedescendant), so the keyboard is handled on the field. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li
          id="switcher-{i}"
          class="result"
          class:chosen={i === chosen}
          role="option"
          aria-selected={i === chosen}
          data-testid="switcher-result"
          onpointermove={() => (chosen = i)}
          onclick={(e) => openResult(result.id, e.ctrlKey)}
          onauxclick={(e) => {
            if (e.button === 1) openResult(result.id, true);
          }}
        >
          <span class="name">
            {#each segments(result.name, result.namePositions) as part, k (k)}{#if part.hit}<mark>
                  {part.text}
                </mark>{:else}{part.text}{/if}{/each}
          </span>
          {#if result.folder !== ''}<span class="folder">{result.folder}</span>{/if}
        </li>
      {/each}
      {#if canCreate}
        <li class="result chosen create" role="option" aria-selected="true">
          <span class="name">{t.create(query.trim())}</span>
        </li>
      {:else if results.length === 0}
        <li class="empty">{t.noMatch}</li>
      {/if}
    </ul>
    {#if refusal !== ''}<p class="refusal" role="alert">{refusal}</p>{/if}
    <footer class="hints">
      <span>{t.hintNavigate}</span>
      <span>{canCreate ? t.hintCreate : t.hintOpen}</span>
      <span>{t.hintNewTab}</span>
      <span>{t.hintClose}</span>
    </footer>
  {/if}
</dialog>

<style>
  .switcher {
    width: min(560px, 90vw);
    margin-top: 12vh;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--paper);
    color: var(--text);
    font-family: var(--font-ui);
    box-shadow: 0 12px 32px color-mix(in srgb, var(--dark) 18%, transparent);
  }
  .switcher::backdrop {
    background: color-mix(in srgb, var(--dark) 15%, transparent);
  }
  .query {
    box-sizing: border-box;
    width: 100%;
    padding: 12px 16px;
    border: none;
    border-bottom: 1px solid var(--border);
    background: var(--paper);
    color: var(--text);
    font: inherit;
    font-size: 15px;
  }
  .query:focus-visible {
    outline: none;
    box-shadow: none;
  }
  .results {
    max-height: 50vh;
    margin: 0;
    padding: 6px;
    overflow-y: auto;
    list-style: none;
  }
  .result {
    display: flex;
    align-items: baseline;
    gap: 10px;
    padding: 6px 10px;
    border-radius: 4px;
    cursor: default;
    user-select: none;
  }
  .result.chosen {
    background: var(--hover);
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name mark {
    background: none;
    color: var(--heading);
    font-weight: 700;
  }
  .folder {
    overflow: hidden;
    color: var(--text-muted);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .create .name {
    color: var(--text);
  }
  .empty {
    padding: 6px 10px;
    color: var(--text-muted);
  }
  .refusal {
    margin: 0 16px 8px;
    color: var(--danger);
    font-size: 13px;
  }
  .hints {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    padding: 8px 16px;
    border-top: 1px solid var(--border);
    background: var(--panel);
    color: var(--text-muted);
    font-size: 12px;
    user-select: none;
  }
</style>
