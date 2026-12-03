<!--
  @component
  The search across all notes, in the sidebar in place of the tree (PLAN 4.1, 4.7; Ctrl+Shift+F):
  a search field with the three options, then the results grouped by note, each line with its
  matches marked. A click on a line opens the note with that match selected; Ctrl+click opens it in
  a new tab. A group's header folds it.

  When searches run:
  - after each pause of `SEARCH_DEBOUNCE_MS` in typing, or a change of option, once the open notes'
    pending edits are saved (PLAN 4.7: "a search first saves any pending edits");
  - again `SEARCH_REFRESH_MS` after the vault changes (an edit saved, a note deleted, an import, a
    change from another device), so the results stay those of the current notes.
  A newer search replaces the one running. The results on screen stay until the new search sends
  its first ones, so they do not flicker while typing.

  Escape in the field goes back to the tree; the query stays for next time.

  Talks to: `app/session.svelte.ts`, `search/client.ts`, `search/match.ts`, `strings.ts`,
  `config.ts`, `Icon.svelte`.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import type { Session } from '../app/session.svelte.ts';
  import { SEARCH_DEBOUNCE_MS, SEARCH_REFRESH_MS } from '../config.ts';
  import { searchAllNotes, type RunningSearch, type SearchSummary } from '../search/client.ts';
  import { compileQuery, type MatchOptions } from '../search/match.ts';
  import type { LineHit, NoteHits } from '../search/scan.ts';
  import { searchView as t, find as findText } from '../strings.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** The running session. */
    session: Session;
  }
  let { session }: Props = $props();

  /** The results on screen. */
  let results: NoteHits[] = $state.raw([]);
  /** How the search shown ended; null while one runs or before the first. */
  let summary: SearchSummary | null = $state.raw(null);
  let searching = $state(false);
  let failure: string | null = $state(null);
  let collapsed = new SvelteSet<string>();
  let input: HTMLInputElement | undefined = $state();

  let running: RunningSearch | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  let compiled = $derived(compileQuery(session.searchQuery, session.searchOptions));
  let matchCount = $derived(results.reduce((sum, n) => sum + n.matches, 0));

  /** Starts a search now. */
  async function run(saveFirst: boolean): Promise<void> {
    const query = session.searchQuery;
    const options = session.searchOptions;
    running?.cancel();
    running = null;
    if (compileQuery(query, options).kind !== 'ok') {
      results = [];
      summary = null;
      searching = false;
      return;
    }
    searching = true;
    failure = null;
    if (saveFirst) await session.saves.flushAll();
    // A newer search may have started while the edits were being saved.
    if (query !== session.searchQuery || options !== session.searchOptions) return;
    performance.clearMarks(MARK_START);
    performance.mark(MARK_START);
    let first = true;
    const search = searchAllNotes(session.vault.db, query, options, (notes) => {
      results = first ? [...notes] : [...results, ...notes];
      if (first) measureWhenShown(MEASURE_FIRST, null);
      first = false;
    });
    running = search;
    try {
      const done = await search.done;
      if (done === null) return;
      if (first) results = [];
      summary = done;
      measureWhenShown(MEASURE_DONE, done);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      session.reportSearchFailure(error);
    } finally {
      if (running === search) {
        running = null;
        searching = false;
      }
    }
  }

  /**
   * User Timing entries for the search budget of PLAN 8 (`tests/perf/search.spec.ts` reads them):
   * from the start of a search, its pending edits saved, to its first results on screen and to its
   * last. Each search replaces the entries of the one before.
   */
  const MARK_START = 'tamandua-search-start';
  const MEASURE_FIRST = 'tamandua-search-first';
  const MEASURE_DONE = 'tamandua-search-done';

  /** Records a measure from the search's start once the results are painted. */
  function measureWhenShown(name: string, detail: SearchSummary | null): void {
    void tick().then(() =>
      requestAnimationFrame(() => {
        performance.clearMeasures(name);
        performance.measure(name, { start: MARK_START, detail });
      }),
    );
  }

  /** Runs a search after a delay; a later call replaces an earlier one. */
  function schedule(delay: number, saveFirst: boolean): void {
    clearTimeout(timer);
    timer = setTimeout(() => void run(saveFirst), delay);
  }

  // A new query or option: search after the typing pauses.
  $effect(() => {
    void session.searchQuery;
    void session.searchOptions;
    untrack(() => schedule(SEARCH_DEBOUNCE_MS, true));
  });

  // A change to the vault: search again once the changes settle. Skips the first run, which the
  // query's effect already covers.
  let seenIndex: unknown = null;
  $effect(() => {
    const index = session.index;
    untrack(() => {
      if (seenIndex !== null && compiled.kind === 'ok') schedule(SEARCH_REFRESH_MS, false);
      seenIndex = index;
    });
  });

  // Ctrl+Shift+F: focus the field, its text selected.
  $effect(() => {
    void session.searchFocus;
    untrack(() => {
      input?.focus();
      input?.select();
    });
  });

  $effect(() => {
    return () => {
      clearTimeout(timer);
      running?.cancel();
    };
  });

  function setOption(option: keyof MatchOptions): void {
    session.searchOptions = { ...session.searchOptions, [option]: !session.searchOptions[option] };
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      session.sidebarView = 'tree';
    } else if (event.key === 'Enter') {
      // Enter searches at once, without waiting for the pause.
      event.preventDefault();
      clearTimeout(timer);
      void run(true);
    }
  }

  function toggle(id: string): void {
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
  }

  function open(note: NoteHits, line: LineHit, event: MouseEvent): void {
    session.openAt(note.id, line.from, line.to, event.ctrlKey || event.metaKey);
  }

  /** A snippet cut into plain and marked parts. */
  function parts(line: LineHit): { text: string; marked: boolean }[] {
    const out: { text: string; marked: boolean }[] = [];
    let at = 0;
    for (const [from, to] of line.marks) {
      if (from > at) out.push({ text: line.snippet.slice(at, from), marked: false });
      out.push({ text: line.snippet.slice(from, to), marked: true });
      at = to;
    }
    if (at < line.snippet.length) out.push({ text: line.snippet.slice(at), marked: false });
    return out;
  }
</script>

<div class="search" data-testid="search-view">
  <div class="header">
    <button type="button" class="link" onclick={() => (session.sidebarView = 'tree')}>
      <Icon name="back" size={14} />
      {t.backToNotes}
    </button>
  </div>
  <div class="field">
    <input
      bind:this={input}
      bind:value={session.searchQuery}
      onkeydown={onKey}
      type="search"
      placeholder={t.placeholder}
      aria-label={t.label}
      spellcheck="false"
      autocomplete="off"
      data-testid="search-input"
    />
  </div>
  <div class="options">
    <button
      type="button"
      class="option"
      aria-pressed={session.searchOptions.caseSensitive}
      title={findText.matchCase}
      aria-label={findText.matchCase}
      onclick={() => setOption('caseSensitive')}
      data-testid="search-case"
    >
      Aa
    </button>
    <button
      type="button"
      class="option word"
      aria-pressed={session.searchOptions.wholeWord}
      title={findText.wholeWord}
      aria-label={findText.wholeWord}
      onclick={() => setOption('wholeWord')}
      data-testid="search-word"
    >
      ab
    </button>
    <button
      type="button"
      class="option"
      aria-pressed={session.searchOptions.regexp}
      title={findText.regexp}
      aria-label={findText.regexp}
      onclick={() => setOption('regexp')}
      data-testid="search-regexp"
    >
      .*
    </button>
  </div>

  <p class="status" aria-live="polite" data-testid="search-status">
    {#if compiled.kind === 'invalid'}
      <span class="bad">{t.invalid}</span>
    {:else if compiled.kind === 'empty'}
      <!-- Nothing typed: nothing to say. -->
    {:else if failure !== null}
      <span class="bad">{t.failed}{failure}</span>
    {:else if searching && results.length === 0}
      {t.searching}
    {:else if summary !== null && results.length === 0}
      {t.noResults}
    {:else if results.length > 0}
      {t.summary(matchCount, results.length)}
    {/if}
  </p>
  {#if summary?.capped === true && compiled.kind === 'ok'}
    <p class="notice" role="status" data-testid="search-capped">{t.capped(matchCount)}</p>
  {/if}

  {#if compiled.kind === 'ok'}
    <ul class="results" aria-label={t.results}>
      {#each results as note (note.id)}
        {@const folded = collapsed.has(note.id)}
        <li class="group" data-testid="search-group">
          <button
            type="button"
            class="note"
            aria-expanded={!folded}
            title={folded ? t.expand : t.collapse}
            onclick={() => toggle(note.id)}
          >
            <span class="chevron" class:open={!folded}><Icon name="chevron" size={12} /></span>
            <span class="name">{note.name}</span>
            {#if note.folder !== ''}<span class="folder">{note.folder}</span>{/if}
            <span class="count" aria-label={t.matchesInNote(note.matches)}>{note.matches}</span>
          </button>
          {#if !folded}
            <ul>
              {#each note.lines as line (line.from)}
                <li>
                  <button
                    type="button"
                    class="line"
                    onclick={(e) => open(note, line, e)}
                    data-testid="search-line"
                  >
                    {#each parts(line) as part, i (i)}{#if part.marked}<mark>
                          {part.text}
                        </mark>{:else}{part.text}{/if}{/each}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .search {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    padding: 4px 8px 0;
  }
  .header {
    padding: 4px 4px 0;
  }
  .link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 6px;
    border: none;
    background: none;
    color: var(--text);
    font-size: 13px;
  }
  .field {
    padding: 6px 4px 4px;
  }
  input {
    box-sizing: border-box;
    width: 100%;
    padding: 5px 8px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--paper);
    color: var(--text);
    font: inherit;
    font-size: 13px;
  }
  .options {
    display: flex;
    gap: 2px;
    padding: 0 4px;
  }
  .option {
    min-width: 26px;
    height: 24px;
    padding: 0 4px;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--text);
    font-family: var(--font-mono);
    font-size: 12px;
  }
  .option:hover,
  .option[aria-pressed='true'] {
    background: var(--hover);
  }
  .option[aria-pressed='true'] {
    box-shadow: inset 0 -2px 0 var(--accent);
  }
  .word {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .status {
    min-height: 1.2em;
    margin: 6px 8px 4px;
    color: var(--text-muted);
    font-size: 12px;
  }
  .bad {
    color: var(--danger);
  }
  .notice {
    margin: 0 4px 6px;
    padding: 6px 8px;
    border-radius: 4px;
    background: var(--panel);
    color: var(--text);
    font-size: 12px;
  }
  .results {
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: 0 0 24px;
    overflow: auto;
    list-style: none;
  }
  .results ul {
    margin: 0 0 6px;
    padding: 0;
    list-style: none;
  }
  .note,
  .line {
    display: flex;
    width: 100%;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }
  .note {
    align-items: center;
    gap: 4px;
    padding: 4px 4px;
    font-size: 13px;
  }
  .note:hover,
  .line:hover {
    background: var(--hover);
  }
  .chevron {
    display: inline-flex;
    color: var(--text-muted);
    transition: transform 0.1s;
  }
  .chevron.open {
    transform: rotate(90deg);
  }
  .name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .folder {
    overflow: hidden;
    color: var(--text-muted);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .count {
    margin-left: auto;
    padding: 0 6px;
    border-radius: 8px;
    background: var(--panel);
    color: var(--text-muted);
    font-size: 11px;
  }
  .line {
    display: block;
    margin-left: 20px;
    width: calc(100% - 20px);
    padding: 4px 8px;
    border-left: 2px solid var(--border);
    border-radius: 0 4px 4px 0;
    font-size: 12.5px;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  mark {
    border-radius: 2px;
    background: var(--highlight);
    color: var(--heading);
    font-weight: 600;
  }
</style>
