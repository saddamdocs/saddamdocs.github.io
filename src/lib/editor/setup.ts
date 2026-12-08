/**
 * The CodeMirror 6 editor (PLAN 3, 4.2, 6.1): the plain Markdown text with syntax highlighting,
 * the browser's spellcheck and right-click menu, undo history, the typing behaviour of PLAN 4.2,
 * and the theme's fonts and colours through CSS variables. Each editor is in live preview or in
 * source mode (PLAN 4.2, rule 4); live preview sits in a compartment, so Ctrl+E switches it
 * without rebuilding the editor or losing its undo history. A note longer than
 * `LARGE_NOTE_CHARS` opens as plain text, without the parser (`isLargeNote`).
 *
 * Parser: `editor/language.ts` (CommonMark, GFM and Tamanduá's extensions, PLAN 6.1).
 *
 * Talks to: CodeMirror packages, `editor/language.ts`, `editor/typing.ts`, `livePreview/inline.ts`,
 * `editor/find.ts`, `editor/selection.ts` (the selection drawn over the text only).
 * The UI passes callbacks for changes, blur, position and the mode switch.
 */

import { defaultKeymap, history, historyField, historyKeymap, redo } from '@codemirror/commands';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import {
  Annotation,
  Compartment,
  EditorSelection,
  EditorState,
  Transaction,
  type Extension,
} from '@codemirror/state';
import { EditorView, drawSelection, keymap } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { codeHighlight } from './codeLanguages.ts';
import { findInNote } from './find.ts';
import { markdownReadOnly, markdownSupport } from './language.ts';
import { inlinePreview } from './livePreview/inline.ts';
import { tableEditing } from './livePreview/tableEditing.ts';
import { linkOpening } from './linkOpening.ts';
import { textSelection } from './selection.ts';
import { LARGE_NOTE_CHARS, SCROLL_RESTORE_TRIES } from '../config.ts';
import { typingBehaviour } from './typing.ts';
import type { ScrollSpot } from '../workspace/model.ts';

/** How a tab shows its note (PLAN 4.2, rule 4). */
export type EditorMode = 'preview' | 'source';

/** What the editor reports to its owner. */
export interface EditorHooks {
  /** The document changed through a user edit. */
  onEdit: () => void;
  /** The editor lost focus (PLAN 4.4: save at once). */
  onBlur: () => void;
  /** The cursor or scroll position changed, for the workspace (PLAN 4.6). */
  onPosition: (cursor: number, spot: ScrollSpot) => void;
  /** Ctrl+S: save now, and from M3a sync now (PLAN 4.4, 4.12). */
  onSaveNow: () => void;
  /** A change from another device was put into the text (word count, nothing to save). */
  onRemote?: () => void;
  /** Ctrl+E: switch this tab between live preview and source mode (PLAN 4.2, 4.12). */
  onToggleMode?: () => void;
  /**
   * Whether text is selected, each time that changes (PLAN 4.14: the text-colour button is
   * disabled with nothing selected).
   */
  onSelection?: (hasText: boolean) => void;
}

/**
 * CodeMirror's default keys, less one PLAN 4.12 gives to the app: Ctrl+Shift+\ splits the view or
 * closes the split, where CodeMirror would move to the matching bracket. A key the editor takes is
 * cancelled and never reaches the app's shortcuts (`app/shortcuts.ts`).
 */
const editorDefaultKeymap = defaultKeymap.filter((binding) => binding.key !== 'Shift-Mod-\\');

/** Holds live preview, or source mode's highlighting. One for all editors: compartments are per state. */
const previewCompartment = new Compartment();

/** The extensions of a mode: live preview, or source mode's syntax colours. */
function modeExtensions(mode: EditorMode): Extension {
  // Tables are edited where they are drawn in live preview only (M10e gate).
  return mode === 'preview'
    ? [inlinePreview(), tableEditing()]
    : syntaxHighlighting(sourceHighlight);
}

/**
 * Switches an editor between live preview and source mode. The text, the selection and the undo
 * history stay as they are (PLAN 4.2, rule 4).
 *
 * @param view - The editor.
 * @param mode - The mode to show.
 * @returns Nothing.
 */
export function setEditorMode(view: EditorView, mode: EditorMode): void {
  // A plain editor (a large note) has no compartment to switch.
  if (previewCompartment.get(view.state) === undefined) return;
  view.dispatch({ effects: previewCompartment.reconfigure(modeExtensions(mode)) });
}

/** Marks a transaction that puts another device's change into the editor (PLAN 6.2, 6.3). */
export const remoteChange = Annotation.define<boolean>();

/**
 * Puts another device's text into an editor as one minimal change (PLAN 6.3, "Applying to an open
 * note"): the common start and end are kept, so the cursor and the scroll position survive. The
 * change is marked remote and kept out of the undo history, so Ctrl+Z never undoes it.
 *
 * @param view - The editor.
 * @param text - The new text.
 * @returns Nothing.
 */
export function applyRemoteText(view: EditorView, text: string): void {
  const current = view.state.doc.toString();
  if (current === text) return;
  let start = 0;
  while (start < current.length && start < text.length && current[start] === text[start])
    start += 1;
  let endCurrent = current.length;
  let endText = text.length;
  while (endCurrent > start && endText > start && current[endCurrent - 1] === text[endText - 1]) {
    endCurrent -= 1;
    endText -= 1;
  }
  view.dispatch({
    changes: { from: start, to: endCurrent, insert: text.slice(start, endText) },
    annotations: [remoteChange.of(true), Transaction.addToHistory.of(false)],
  });
}

/** Highlighting of Markdown in source mode, in the theme's colours (PLAN 4.9). */
const sourceHighlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '700', color: 'var(--heading)' },
  { tag: tags.strong, fontWeight: '700', color: 'var(--heading)' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  // Translucent, so the selection shows through it (PLAN 4.9).
  { tag: tags.monospace, fontFamily: 'var(--font-mono)', backgroundColor: 'var(--panel-note)' },
  { tag: tags.link, textDecoration: 'underline 2px var(--accent)' },
  { tag: tags.url, color: 'var(--text-muted)' },
  {
    tag: [tags.processingInstruction, tags.meta, tags.contentSeparator],
    color: 'var(--text-muted)',
  },
  { tag: tags.quote, color: 'var(--text)' },
]);

/** Layout and colours of the editor, all from CSS variables set by `settings/apply.ts`. */
const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'var(--paper)',
    color: 'var(--text)',
    fontSize: 'var(--font-size)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-text)', lineHeight: 'var(--line-height)' },
  '.cm-content': {
    maxWidth: 'var(--text-width)',
    width: '100%',
    marginInline: 'auto',
    padding: '32px 24px 40vh',
    caretColor: 'var(--text)',
  },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--text)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
    { backgroundColor: 'var(--selection)' },
});

/**
 * Whether a note is too long for the Markdown parser to keep up with typing (PLAN 6.1, 8, 11:
 * "the large-note threshold"). Such a note opens as plain text: no live preview and no syntax
 * colours, since source mode's colours need the same parse.
 *
 * @param text - The note's text.
 * @returns True above `LARGE_NOTE_CHARS`.
 */
export function isLargeNote(text: string): boolean {
  return text.length > LARGE_NOTE_CHARS;
}

/**
 * The extensions of a note's editor.
 *
 * @param hooks - Callbacks for edits, blur, position and the mode switch.
 * @param mode - The mode to start in; `plain` for a large note, which keeps it while open.
 * @returns The extension list.
 */
export function editorExtensions(hooks: EditorHooks, mode: EditorMode | 'plain'): Extension[] {
  const markdown =
    mode === 'plain'
      ? []
      : [
          markdownSupport(),
          // Code colours (PLAN 4.9) in both modes.
          syntaxHighlighting(codeHighlight),
          previewCompartment.of(modeExtensions(mode)),
        ];
  return [
    history(),
    drawSelection(),
    // The selection covers each line's text, not the whole width (Felipe, M10b gate).
    textSelection(),
    EditorView.lineWrapping,
    EditorState.allowMultipleSelections.of(true),
    typingBehaviour(),
    editorTheme,
    markdown,
    // PLAN 4.6: Ctrl+click opens http, https and mailto links, in both modes.
    linkOpening(),
    // PLAN 4.7: Ctrl+F and Ctrl+H, in both modes and in a large note too.
    findInNote(),
    keymap.of([
      {
        key: 'Mod-s',
        preventDefault: true,
        run: () => {
          hooks.onSaveNow();
          return true;
        },
      },
      {
        key: 'Mod-e',
        preventDefault: true,
        run: () => {
          hooks.onToggleMode?.();
          return true;
        },
      },
      // PLAN 4.12: Ctrl+Y or Ctrl+Shift+Z redo. CodeMirror binds Ctrl+Shift+Z on Linux only.
      { key: 'Ctrl-Shift-z', run: redo, preventDefault: true },
      ...editorDefaultKeymap,
      ...historyKeymap,
    ]),
    // PLAN 4.2: the browser's own spellcheck; autocorrect and capitalisation would rewrite Markdown.
    EditorView.contentAttributes.of({
      spellcheck: 'true',
      autocorrect: 'off',
      autocapitalize: 'off',
    }),
    EditorView.updateListener.of((update) => {
      // A change from another device is not an edit: it is saved by the sync engine itself and
      // must not mark the note dirty (PLAN 6.2, "Edits made by the app").
      const local = update.transactions.some(
        (tr) => tr.docChanged && tr.annotation(remoteChange) !== true,
      );
      if (local) hooks.onEdit();
      else if (update.docChanged) hooks.onRemote?.();
      if (update.selectionSet || update.docChanged) {
        reportPosition(update.view, hooks);
        const had = update.startState.selection.ranges.some((r) => !r.empty);
        const has = update.state.selection.ranges.some((r) => !r.empty);
        if (had !== has) hooks.onSelection?.(has);
      }
      if (update.focusChanged && !update.view.hasFocus) hooks.onBlur();
    }),
    EditorView.domEventHandlers({
      scroll: (_event, view) => {
        reportPosition(view, hooks);
      },
    }),
  ];
}

/**
 * The extensions of a read-only view of a text, such as a snapshot in the History view.
 *
 * @returns The extension list.
 */
export function readOnlyExtensions(): Extension[] {
  return [
    EditorView.lineWrapping,
    markdownReadOnly(),
    syntaxHighlighting(sourceHighlight),
    syntaxHighlighting(codeHighlight),
    editorTheme,
    EditorView.theme({ '.cm-content': { padding: '12px' } }),
    EditorState.readOnly.of(true),
    EditorView.editable.of(false),
  ];
}

/** The key of `restoreScroll`'s measure requests. */
const RESTORE_MEASURE = {};

/** The key of `reportPosition`'s measure request: a burst of scroll events makes one report. */
const POSITION_MEASURE = {};

/**
 * Reports the cursor and the scroll spot once CodeMirror has measured the lines in view: read
 * straight from a scroll event, the height map still holds estimates for the lines that just came
 * into view, and the spot would name the wrong line (M11 gate).
 */
function reportPosition(view: EditorView, hooks: EditorHooks): void {
  view.requestMeasure({
    key: POSITION_MEASURE,
    read: (v) => scrollSpot(v),
    write: (spot, v) => hooks.onPosition(v.state.selection.main.head, spot),
  });
}

/**
 * Where an editor is scrolled to: the line at the top of the view and how far below its top the
 * view starts, read from CodeMirror's height map (no layout read beyond `scrollTop`).
 *
 * @param view - The editor.
 * @returns The spot, for `restoreScroll`.
 */
export function scrollSpot(view: EditorView): ScrollSpot {
  const scroll = view.scrollDOM.scrollTop;
  const height = scroll - view.documentPadding.top;
  if (height <= 0) return { scroll, top: -1, gap: 0 };
  const block = view.lineBlockAtHeight(height);
  return { scroll, top: block.from, gap: height - block.top };
}

/**
 * Scrolls a new editor back to a spot from `scrollSpot` (PLAN 4.6, M11 gate). The line is found
 * in this editor's own height map, whose heights are estimates until the lines are drawn; the DOM
 * uses the same estimates, so the first scroll lands near the line. Once the lines there are drawn
 * and measured, the line's position is read again and the scroll corrected, a few times at most
 * (`SCROLL_RESTORE_TRIES`). A spot without a line (an older workspace) falls back to its pixel
 * offset.
 *
 * @param view - An editor just made.
 * @param spot - Where its tab was scrolled to.
 */
export function restoreScroll(view: EditorView, spot: ScrollSpot): void {
  if (spot.top < 0 || spot.top > view.state.doc.length) {
    view.scrollDOM.scrollTop = spot.scroll;
    return;
  }
  const pos = view.state.doc.lineAt(spot.top).from;
  const settle = (tries: number): void => {
    view.requestMeasure({
      key: RESTORE_MEASURE,
      read: (v) => v.lineBlockAt(pos).top + v.documentPadding.top + spot.gap,
      write: (wanted, v) => {
        if (Math.abs(v.scrollDOM.scrollTop - wanted) < 1) return;
        v.scrollDOM.scrollTop = wanted;
        // The lines now in view are drawn and measured in the next pass: look again.
        if (tries > 1) settle(tries - 1);
      },
    });
  };
  settle(SCROLL_RESTORE_TRIES);
}

/** The fields kept with an editor's state besides its text and selection: the undo history. */
const KEPT_FIELDS = { history: historyField };

/**
 * An editor's state as JSON, with its undo history, to rebuild it later with fresh callbacks
 * (PLAN 4.2: "undo history is per tab and lasts until the tab closes"; an editor whose tab stops
 * showing is destroyed).
 *
 * @param view - The editor; a destroyed one still has its last state.
 * @returns A JSON-safe value for `createEditor`'s `kept`.
 */
export function keepEditorState(view: EditorView): unknown {
  return view.state.toJSON(KEPT_FIELDS);
}

/**
 * Creates an editor for a note.
 *
 * @param parent - The element to draw into.
 * @param text - The note's stored text; null only with `kept`, to keep the kept text as it is (its
 *   last save failed, so the kept text holds edits the stored one lacks).
 * @param cursor - Cursor offset to restore; clamped to the text.
 * @param mode - Live preview or source mode (PLAN 4.2, rule 4), or `plain` for a large note.
 * @param hooks - Callbacks.
 * @param extra - More extensions: the note's image host, its paste handler.
 * @param kept - A state from `keepEditorState` of this page: the editor starts from its text,
 *   selection and undo history, and `text` is then put in as a change outside the history
 *   (another device's edit, or a link rewritten by a move, made while the tab was not showing).
 * @returns The editor view. Call `destroy()` when the tab closes.
 */
export function createEditor(
  parent: HTMLElement,
  text: string | null,
  cursor: number,
  mode: EditorMode | 'plain',
  hooks: EditorHooks,
  extra: Extension = [],
  kept?: unknown,
): EditorView {
  const extensions = [editorExtensions(hooks, mode), extra];
  if (kept !== undefined) {
    const state = EditorState.fromJSON(kept, { extensions }, KEPT_FIELDS);
    const view = new EditorView({ parent, state });
    if (text !== null) applyRemoteText(view, text);
    return view;
  }
  const doc = text ?? '';
  const position = Math.max(0, Math.min(cursor, doc.length));
  return new EditorView({
    parent,
    state: EditorState.create({ doc, selection: EditorSelection.cursor(position), extensions }),
  });
}
