/**
 * Find and replace in the note (PLAN 4.7, 4.12): Ctrl+F opens a find bar at the top of the editor,
 * Ctrl+H the same bar with its replace row. Options: match case, whole word, regular expression.
 * The bar shows the match count ("3 of 12"); Enter and Shift+Enter step through the matches,
 * Escape closes the bar and puts the focus back in the text.
 *
 * Built on `@codemirror/search`, which keeps the query in the editor state, marks every match in
 * view and provides the commands; this module gives it Tamanduá's bar (`FindBar.svelte`) and keys.
 * Queries are literal (`\n` is a backslash and an `n`), as in the all-notes search
 * (`search/match.ts`), so a query finds the same matches in both. Only the keys of PLAN 4.12 are
 * bound: CodeMirror's own search keys (Ctrl+G, F3, Ctrl+D, Ctrl+Shift+L and Ctrl+Alt+G, an AltGr
 * combination) are not.
 *
 * Talks to: `@codemirror/search`, `@codemirror/view`, `@codemirror/state`, `svelte` (to mount the
 * bar), `editor/FindBar.svelte`, `config.ts`.
 */

import {
  closeSearchPanel,
  getSearchQuery,
  openSearchPanel,
  search,
  type SearchQuery,
} from '@codemirror/search';
import {
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Text,
} from '@codemirror/state';
import { EditorView, keymap, type Command, type Panel, type ViewUpdate } from '@codemirror/view';
import { mount, unmount } from 'svelte';
import { FIND_COUNT_DELAY_MS, FIND_COUNT_LIMIT } from '../config.ts';
import FindBar from './FindBar.svelte';

/** What the find bar shows about the current query. */
export interface FindCount {
  /** Matches found, up to the limit; null when there is no query to run (empty or invalid). */
  readonly total: number | null;
  /** The position of the selected match, 1-based; 0 when the selection is not on a match. */
  readonly current: number;
  /** More matches exist than were counted. */
  readonly capped: boolean;
}

/**
 * Counts the matches of a query in a text, and finds which one the selection is on.
 *
 * @param state - The editor state: its text and its main selection.
 * @param query - The query; CodeMirror's `SearchQuery`.
 * @param limit - The most matches to count.
 * @returns The count.
 */
export function countMatches(state: EditorState, query: SearchQuery, limit: number): FindCount {
  if (!query.valid) return { total: null, current: 0, capped: false };
  const { from, to } = state.selection.main;
  const cursor = query.getCursor(state);
  let total = 0;
  let current = 0;
  for (let next = cursor.next(); next.done !== true; next = cursor.next()) {
    // Empty matches (a regular expression such as `x*`) show nothing; they are not counted.
    if (next.value.to === next.value.from) continue;
    if (total === limit) return { total, current, capped: true };
    total += 1;
    if (next.value.from === from && next.value.to === to) current = total;
  }
  return { total, current, capped: false };
}

/** Shows or hides the bar's replace row. */
const setReplaceShown = StateEffect.define<boolean>();

/** Whether the bar shows its replace row: after Ctrl+H, not after Ctrl+F. */
const replaceShown = StateField.define<boolean>({
  create: () => false,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setReplaceShown)) return effect.value;
    return value;
  },
});

/**
 * Whether the find bar of an editor shows its replace row.
 *
 * @param state - The editor state.
 * @returns True after Ctrl+H.
 */
export function isReplaceShown(state: EditorState): boolean {
  return state.field(replaceShown, false) ?? false;
}

/**
 * Shows or hides the replace row of an open find bar.
 *
 * @param view - The editor.
 * @param shown - Whether to show it.
 */
export function showReplace(view: EditorView, shown: boolean): void {
  view.dispatch({ effects: setReplaceShown.of(shown) });
}

/** Opens the bar with or without its replace row, and puts the focus in its find field. */
function opener(withReplace: boolean): Command {
  return (view) => {
    view.dispatch({ effects: setReplaceShown.of(withReplace) });
    // Opens the bar, or focuses its field; a selection on one line becomes the query.
    openSearchPanel(view);
    return true;
  };
}

/** Ctrl+F: find in the note (PLAN 4.12). */
export const openFind: Command = opener(false);

/** Ctrl+H: find and replace in the note (PLAN 4.12). */
export const openReplace: Command = opener(true);

/** What `FindBar.svelte` exports. Written out because the TypeScript checkers see `.svelte` files as untyped. */
interface FindBarApi {
  show: (query: SearchQuery, replaceShown: boolean, counted: FindCount) => void;
}

/** The bar inside CodeMirror's panel. */
function createPanel(view: EditorView): Panel {
  const dom = document.createElement('div');
  dom.className = 'cm-find';
  const bar = mount(FindBar, {
    target: dom,
    props: { view, setReplaceShown: (shown: boolean) => showReplace(view, shown) },
  }) as FindBarApi;
  // The bar's DOM exists as soon as `mount` returns; its `bind:this` references only after its
  // effects run, so the field is looked up here. CodeMirror's `openSearchPanel` focuses the field
  // marked `main-field` when the bar is already open (Ctrl+F again from the text); Svelte's types
  // do not know that attribute.
  const findField = dom.querySelector<HTMLInputElement>('input.find-field');
  findField?.setAttribute('main-field', 'true');

  // The matches of the last count, so moving the selection only finds its place among them.
  let counted: { doc: Text; query: SearchQuery } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = (): void => {
    clearTimeout(timer);
    timer = undefined;
    const { state } = view;
    const query = getSearchQuery(state);
    counted = { doc: state.doc, query };
    bar.show(query, isReplaceShown(state), countMatches(state, query, FIND_COUNT_LIMIT));
  };

  return {
    dom,
    top: true,
    mount() {
      refresh();
      findField?.focus();
      findField?.select();
    },
    update(update: ViewUpdate) {
      const { state } = update;
      const query = getSearchQuery(state);
      if (counted !== null && counted.query !== query) {
        refresh();
      } else if (update.docChanged) {
        // Typing with the bar open: count once the typing pauses, not on every key press.
        clearTimeout(timer);
        timer = setTimeout(refresh, FIND_COUNT_DELAY_MS);
      } else if (
        update.selectionSet ||
        isReplaceShown(state) !== isReplaceShown(update.startState)
      ) {
        if (timer === undefined) refresh();
      }
    },
    destroy() {
      clearTimeout(timer);
      void unmount(bar);
    },
  };
}

/** The bar's look, from the theme's variables (PLAN 4.9). */
const findTheme = EditorView.theme({
  '.cm-panels.cm-panels-top': {
    backgroundColor: 'var(--paper)',
    color: 'var(--text)',
    borderBottom: '1px solid var(--border)',
  },
  // Other matches: the highlight tint, framed in gold so they differ from `==highlighted==` text.
  // Translucent, as every background inside a note (PLAN-ADDENDUM-1 6.1).
  '.cm-searchMatch': {
    backgroundColor: 'var(--highlight-note)',
    outline: '1px solid var(--accent)',
  },
  // The selected match: dark green on gold, 5.6:1 (PLAN 4.9).
  '.cm-searchMatch.cm-searchMatch-selected, .cm-searchMatch-selected .cm-searchMatch': {
    backgroundColor: 'var(--accent)',
    color: 'var(--dark)',
  },
});

/**
 * Find and replace for a note's editor: the search state, the bar, its look and its keys.
 *
 * @returns The extension.
 */
export function findInNote(): Extension {
  return [
    search({ top: true, literal: true, createPanel }),
    replaceShown,
    findTheme,
    keymap.of([
      { key: 'Mod-f', run: openFind, scope: 'editor search-panel', preventDefault: true },
      { key: 'Mod-h', run: openReplace, scope: 'editor search-panel', preventDefault: true },
      { key: 'Escape', run: closeSearchPanel, scope: 'editor search-panel' },
    ]),
  ];
}
