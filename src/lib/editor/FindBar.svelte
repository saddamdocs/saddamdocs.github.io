<!--
  @component
  The find bar of a note's editor (PLAN 4.7): the find field with the match count, the three
  options (match case, whole word, regular expression), previous and next, and, after Ctrl+H, a
  replace row with Replace and Replace all. Mounted by `editor/find.ts` inside CodeMirror's panel;
  the query lives in the editor state, so the bar only edits it and shows it.

  Keys in the bar: Enter finds the next match, Shift+Enter the previous one; Enter in the replace
  field replaces the selected match and moves on. Tab goes from the find field to the replace field,
  then to the buttons. Ctrl+F, Ctrl+H and Escape are the editor's own
  (`find.ts`), run from here through CodeMirror's "search-panel" scope.

  Talks to: `@codemirror/search`, `@codemirror/view`, `editor/find.ts` (types), `strings.ts`,
  `ui/Icon.svelte`.
-->
<script lang="ts">
  import {
    closeSearchPanel,
    findNext,
    findPrevious,
    replaceAll,
    replaceNext,
    SearchQuery,
    setSearchQuery,
  } from '@codemirror/search';
  import { runScopeHandlers, type EditorView } from '@codemirror/view';
  import { find as t } from '../strings.ts';
  import Icon from '../ui/Icon.svelte';
  import type { FindCount } from './find.ts';

  interface Props {
    /** The editor the bar searches. */
    view: EditorView;
    /** Shows or hides the replace row. */
    setReplaceShown: (shown: boolean) => void;
  }
  let { view, setReplaceShown }: Props = $props();

  let searchText = $state('');
  let replaceText = $state('');
  let caseSensitive = $state(false);
  let wholeWord = $state(false);
  let regexp = $state(false);
  let withReplace = $state(false);
  let count: FindCount = $state({ total: null, current: 0, capped: false });
  let findInput: HTMLInputElement | undefined = $state();
  let replaceInput: HTMLInputElement | undefined = $state();
  /** The query the bar last sent or showed. */
  let last: SearchQuery | null = null;

  let label = $derived.by(() => {
    if (searchText === '') return '';
    if (count.total === null) return regexp ? t.invalid : '';
    if (count.total === 0) return t.noResults;
    if (count.capped) return t.capped(count.total);
    return count.current > 0 ? t.position(count.current, count.total) : t.total(count.total);
  });

  /** Puts the bar's fields into the editor's query. */
  function commit(): void {
    const next = new SearchQuery({
      search: searchText,
      replace: replaceText,
      caseSensitive,
      wholeWord,
      regexp,
      literal: true,
    });
    if (last !== null && next.eq(last)) return;
    last = next;
    view.dispatch({ effects: setSearchQuery.of(next) });
  }

  /**
   * Shows the editor's query and its count; called by `find.ts` when either changes.
   *
   * @param query - The editor's query.
   * @param replaceShown - Whether the replace row shows.
   * @param counted - The match count.
   */
  export function show(query: SearchQuery, replaceShown: boolean, counted: FindCount): void {
    // A query from elsewhere (Ctrl+F with a selection) replaces the fields; the bar's own does not,
    // so typing is never overwritten.
    if (last === null || !query.eq(last)) {
      last = query;
      searchText = query.search;
      replaceText = query.replace;
      caseSensitive = query.caseSensitive;
      wholeWord = query.wholeWord;
      regexp = query.regexp;
    }
    withReplace = replaceShown;
    count = counted;
  }

  function onKey(event: KeyboardEvent): void {
    if (runScopeHandlers(view, event, 'search-panel')) {
      event.preventDefault();
      return;
    }
    if (event.key !== 'Enter' || event.isComposing) return;
    if (event.target === findInput) {
      event.preventDefault();
      (event.shiftKey ? findPrevious : findNext)(view);
    } else if (event.target === replaceInput) {
      event.preventDefault();
      replaceNext(view);
    }
  }

  function toggle(option: 'case' | 'word' | 'regexp'): void {
    if (option === 'case') caseSensitive = !caseSensitive;
    else if (option === 'word') wholeWord = !wholeWord;
    else regexp = !regexp;
    commit();
  }
</script>

<!-- The bar's own keys (Enter, Shift+Enter, Escape) act on the fields inside it. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="bar" role="search" aria-label={t.label} onkeydown={onKey} data-testid="find-bar">
  <!-- The fields come first in the page's order, so Tab goes from Find to Replace (Felipe at the
       M7 gate); the grid puts every part back in its place on screen. -->
  <button
    type="button"
    class="tool expand"
    class:open={withReplace}
    title={withReplace ? t.hideReplace : t.showReplace}
    aria-label={withReplace ? t.hideReplace : t.showReplace}
    aria-expanded={withReplace}
    onclick={() => setReplaceShown(!withReplace)}
    data-testid="find-toggle-replace"
  >
    <Icon name="chevron" size={14} />
  </button>
  <div class="field find">
    <input
      bind:this={findInput}
      bind:value={searchText}
      class="find-field"
      oninput={commit}
      type="text"
      placeholder={t.find}
      aria-label={t.find}
      spellcheck="false"
      autocomplete="off"
      data-testid="find-input"
    />
    <span class="count" class:bad={label === t.invalid} aria-live="polite" data-testid="find-count">
      {label}
    </span>
  </div>
  {#if withReplace}
    <div class="field replace">
      <input
        bind:this={replaceInput}
        bind:value={replaceText}
        oninput={commit}
        type="text"
        placeholder={t.replace}
        aria-label={t.replace}
        spellcheck="false"
        autocomplete="off"
        data-testid="replace-input"
      />
    </div>
  {/if}
  <div class="tools">
    <button
      type="button"
      class="tool option"
      aria-pressed={caseSensitive}
      title={t.matchCase}
      aria-label={t.matchCase}
      onclick={() => toggle('case')}
      data-testid="find-case"
    >
      Aa
    </button>
    <button
      type="button"
      class="tool option word"
      aria-pressed={wholeWord}
      title={t.wholeWord}
      aria-label={t.wholeWord}
      onclick={() => toggle('word')}
      data-testid="find-word"
    >
      ab
    </button>
    <button
      type="button"
      class="tool option"
      aria-pressed={regexp}
      title={t.regexp}
      aria-label={t.regexp}
      onclick={() => toggle('regexp')}
      data-testid="find-regexp"
    >
      .*
    </button>
    <button
      type="button"
      class="tool"
      title={t.previous}
      aria-label={t.previous}
      onclick={() => findPrevious(view)}
      data-testid="find-previous"
    >
      <Icon name="arrow-up" size={16} />
    </button>
    <button
      type="button"
      class="tool"
      title={t.next}
      aria-label={t.next}
      onclick={() => findNext(view)}
      data-testid="find-next"
    >
      <Icon name="arrow-down" size={16} />
    </button>
    <button
      type="button"
      class="tool"
      title={t.close}
      aria-label={t.close}
      onclick={() => closeSearchPanel(view)}
      data-testid="find-close"
    >
      <Icon name="close" size={16} />
    </button>
  </div>
  {#if withReplace}
    <div class="replace-buttons">
      <button
        type="button"
        class="text-button"
        onclick={() => replaceNext(view)}
        data-testid="replace-one"
      >
        {t.replaceOne}
      </button>
      <button
        type="button"
        class="text-button"
        onclick={() => replaceAll(view)}
        data-testid="replace-all"
      >
        {t.replaceAll}
      </button>
    </div>
  {/if}
</div>

<style>
  /* Two rows: the toggle, the find field and its buttons; then the replace field and its buttons
     under them. */
  .bar {
    display: grid;
    grid-template-columns: 28px minmax(0, 420px) auto 1fr;
    align-items: center;
    gap: 4px;
    padding: 6px 10px;
    font-family: var(--font-ui);
    font-size: 13px;
  }
  .expand {
    grid-area: 1 / 1;
  }
  .field {
    position: relative;
    display: flex;
    min-width: 0;
  }
  .field.find {
    grid-area: 1 / 2;
  }
  .field.replace {
    grid-area: 2 / 2;
  }
  .tools,
  .replace-buttons {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .tools {
    grid-area: 1 / 3;
  }
  .replace-buttons {
    grid-area: 2 / 3;
    gap: 4px;
  }
  input {
    box-sizing: border-box;
    width: 100%;
    padding: 4px 8px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--paper);
    color: var(--text);
    font: inherit;
  }
  .field input {
    padding-right: 96px;
  }
  .count {
    position: absolute;
    top: 50%;
    right: 8px;
    transform: translateY(-50%);
    color: var(--text-muted);
    font-size: 12px;
    pointer-events: none;
    white-space: nowrap;
  }
  .count.bad {
    color: var(--danger);
  }
  .tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 26px;
    height: 26px;
    padding: 0 4px;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--text);
    font: inherit;
  }
  .tool:hover,
  .tool[aria-pressed='true'] {
    background: var(--hover);
  }
  .option {
    font-family: var(--font-mono);
    font-size: 12px;
  }
  .option[aria-pressed='true'] {
    box-shadow: inset 0 -2px 0 var(--accent);
  }
  .word {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .expand :global(svg) {
    transition: transform 0.1s;
  }
  .expand.open :global(svg) {
    transform: rotate(90deg);
  }
  .text-button {
    height: 26px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--panel);
    color: var(--text);
    font: inherit;
  }
  .text-button:hover {
    background: var(--hover);
  }
</style>
