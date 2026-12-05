/**
 * The note's title above its text (PLAN-ADDENDUM-1 8.6, request C9): the note's name, drawn like a
 * level-1 heading, aligned with the text column, scrolling with the note, in live preview and in
 * source mode. It is not part of the note: not in the Markdown, the word count, the search, the
 * undo history or Ctrl+A's selection.
 *
 * Built as a block widget at the start of the document, from a state field (block widgets must
 * come from state, PLAN 6.1). Its field is a `<textarea>` that wraps like a heading; the widget
 * returns true from `ignoreEvent`, so CodeMirror leaves typing, clicks and the selection inside it
 * to the browser (6.43 ignores DOM changes inside widgets, and shows the native selection in a
 * focused one). DECISIONS "Addendum 1, M10d" says why this and not an element above the editor.
 *
 * Renaming: Enter, or leaving the field, renames through the host (the tree's rename, with the
 * name rules of PLAN 4.3). A refused name shows its reason under the title; after Enter the field
 * stays open for a correction, after leaving it the old name comes back and the host shows the
 * reason. Escape restores the old name. After Enter or Escape the cursor goes to the start of the
 * note's text. A rename from elsewhere updates the title at once, unless the field has the focus:
 * then the name typed there wins when it is committed.
 *
 * Talks to: `@codemirror/state`, `@codemirror/view`, `livePreview/theme.ts` (the h1 size),
 * `strings.ts`.
 */

import {
  EditorSelection,
  Facet,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';
import { noteTitleText } from '../strings.ts';
import { HEADING_LINE_HEIGHT, HEADING_SIZES } from './livePreview/theme.ts';

/** What the title needs from the app. */
export interface NoteTitleHost {
  /**
   * Renames the note.
   *
   * @param name - The name typed.
   * @returns Resolves to the reason when the name is refused, or null when renamed.
   */
  rename(name: string): Promise<string | null>;
  /**
   * Shows a notice: the reason a name was refused when the field was left.
   *
   * @param text - The notice.
   */
  notify(text: string): void;
}

/** The host, given once per editor. */
const titleHost = Facet.define<NoteTitleHost, NoteTitleHost | null>({
  combine: (values) => values[0] ?? null,
});

/** Shows the title with a name, or hides it (null): a rename, or the setting changed. */
export const setNoteTitle = StateEffect.define<string | null>();

/** The name shown, or null when the title is off. */
const titleName = StateField.define<string | null>({
  create: () => null,
  update(name, tr) {
    for (const effect of tr.effects) if (effect.is(setNoteTitle)) name = effect.value;
    return name;
  },
});

/** Estimated height of the title before it is drawn, in px. */
const ESTIMATED_HEIGHT_PX = 64;

/** The field of a drawn title. */
function fieldOf(dom: HTMLElement): HTMLTextAreaElement | null {
  return dom.querySelector('textarea');
}

/** Puts the cursor at the start of the note's text. */
function toText(view: EditorView): void {
  view.dispatch({ selection: EditorSelection.cursor(0), scrollIntoView: true });
  view.focus();
}

/** The title's block. */
class TitleWidget extends WidgetType {
  /** Name used by the golden tests. */
  readonly kind = 'note-title';

  /** @param name - The note's name. */
  constructor(readonly name: string) {
    super();
  }

  /** The same name draws the same. */
  override eq(other: WidgetType): boolean {
    return other instanceof TitleWidget && other.name === this.name;
  }

  /** A new name goes into the field in place, unless the user is typing in it. */
  override updateDOM(dom: HTMLElement): boolean {
    const field = fieldOf(dom);
    if (field === null) return false;
    if (dom.ownerDocument.activeElement !== field) field.value = this.name;
    return true;
  }

  /** The estimate CodeMirror uses before the title is drawn. */
  override get estimatedHeight(): number {
    return ESTIMATED_HEIGHT_PX;
  }

  /** The field and the line for a refused name's reason. */
  toDOM(view: EditorView): HTMLElement {
    const dom = document.createElement('div');
    dom.className = 'cm-note-title';
    const field = document.createElement('textarea');
    field.className = 'cm-note-title-field';
    field.rows = 1;
    field.spellcheck = false;
    field.value = this.name;
    field.setAttribute('aria-label', noteTitleText.label);
    field.dataset.testid = 'note-title';
    const error = document.createElement('div');
    error.className = 'cm-note-title-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;
    dom.append(field, error);

    /** The name now, from the state: a rename may have come in since the widget was made. */
    const current = (): string => view.state.field(titleName, false) ?? this.name;
    const showError = (text: string): void => {
      error.textContent = text;
      error.hidden = text === '';
      field.setAttribute('aria-invalid', String(text !== ''));
    };
    /** Set while Enter or Escape ends the edit, so the blur that follows does nothing more. */
    let ending = false;
    const commit = async (how: 'enter' | 'blur'): Promise<void> => {
      const host = view.state.facet(titleHost);
      const typed = field.value;
      if (host === null || typed === current()) {
        showError('');
        if (how === 'enter') toText(view);
        return;
      }
      const problem = await host.rename(typed);
      if (problem === null) {
        showError('');
        if (how === 'enter') toText(view);
        return;
      }
      if (how === 'enter') {
        // The field stays open for a correction.
        showError(problem);
        field.focus();
      } else {
        field.value = current();
        showError('');
        host.notify(problem);
      }
    };

    field.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        ending = true;
        void commit('enter').finally(() => {
          ending = false;
        });
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        field.value = current();
        showError('');
        ending = true;
        toText(view);
        ending = false;
      }
    });
    // A name is one line: a line break pasted in becomes a space.
    field.addEventListener('input', () => {
      if (field.value.includes('\n')) field.value = field.value.replace(/\r?\n/g, ' ');
      showError('');
    });
    field.addEventListener('blur', () => {
      if (!ending) void commit('blur');
    });
    return dom;
  }

  /** Typing, clicks and the selection inside the field are the browser's, not the editor's. */
  override ignoreEvent(): boolean {
    return true;
  }
}

/** The title as a block widget before the first line. */
const titleDecorations = StateField.define<DecorationSet>({
  create: (state) => decorationsFor(state.field(titleName, false) ?? null),
  update(decorations, tr) {
    const name = tr.state.field(titleName, false) ?? null;
    if (name !== (tr.startState.field(titleName, false) ?? null)) return decorationsFor(name);
    return decorations.map(tr.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** The decoration set for a name, empty when the title is off. */
function decorationsFor(name: string | null): DecorationSet {
  if (name === null) return Decoration.none;
  return Decoration.set([
    Decoration.widget({ widget: new TitleWidget(name), block: true, side: -1 }).range(0),
  ]);
}

/** How the title looks: an h1 of live preview, with the space below a heading. */
const titleTheme = EditorView.theme({
  '.cm-note-title': {
    padding: '0 6px 0.4em',
  },
  '.cm-note-title-field': {
    display: 'block',
    boxSizing: 'border-box',
    width: '100%',
    margin: '0',
    padding: '0',
    border: 'none',
    outline: 'none',
    background: 'transparent',
    resize: 'none',
    overflow: 'hidden',
    // The field grows with the name, which wraps like a heading.
    fieldSizing: 'content',
    color: 'var(--heading)',
    font: 'inherit',
    fontSize: `${String(HEADING_SIZES[0])}em`,
    fontWeight: '700',
    lineHeight: String(HEADING_LINE_HEIGHT),
    caretColor: 'var(--text)',
  },
  '.cm-note-title-field:focus-visible': {
    outline: 'none',
    boxShadow: 'none',
  },
  // CodeMirror gives a focused element in the content the system's Highlight, with !important;
  // the title's selection takes the app's colour, as everywhere else.
  '.cm-content .cm-note-title-field:focus::selection': {
    backgroundColor: 'var(--selection) !important',
  },
  '.cm-note-title-error': {
    marginTop: '2px',
    color: 'var(--danger)',
    fontFamily: 'var(--font-ui)',
    fontSize: '13px',
  },
});

/**
 * The title for a note's editor.
 *
 * @param host - Renames the note and shows notices.
 * @param name - The note's name, or null while "Show note title" is off.
 * @returns The extension.
 */
export function noteTitle(host: NoteTitleHost, name: string | null): Extension {
  return [titleHost.of(host), titleName.init(() => name), titleDecorations, titleTheme];
}

/**
 * The name the title shows.
 *
 * @param state - The editor state.
 * @returns The name, or null when the title is off or not configured.
 */
export function noteTitleName(state: EditorState): string | null {
  return state.field(titleName, false) ?? null;
}

/**
 * Puts the keyboard focus in the title's field, all of its text selected: a new note's name is
 * typed there (addendum 8.6, "New notes").
 *
 * @param view - The note's editor.
 * @returns Whether the title is shown and took the focus.
 */
export function focusNoteTitle(view: EditorView): boolean {
  const field = view.contentDOM.querySelector<HTMLTextAreaElement>('.cm-note-title-field');
  if (field === null) return false;
  field.focus();
  field.select();
  return true;
}
