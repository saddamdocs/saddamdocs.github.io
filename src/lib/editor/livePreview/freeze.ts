/**
 * The drag freeze of live preview (PLAN 6.1, "Reveal logic"): while a mouse button is held in the
 * text (a click or a drag-selection), the set of revealed elements stays as it was when the button
 * went down, so text does not shift under the pointer; it follows the selection again on mouse-up.
 *
 * The frozen selection lives in the editor state, so both decoration providers (`inline.ts` and
 * `blocks.ts`) read the same one through `revealingSelection`.
 *
 * Talks to: `@codemirror/state`, `@codemirror/view`.
 */

import {
  StateEffect,
  StateField,
  type EditorSelection,
  type EditorState,
  type Extension,
} from '@codemirror/state';
import { ViewPlugin, type EditorView, type PluginValue } from '@codemirror/view';

/** Freezes the revealing selection (a selection) or releases it (null). */
export const freezeEffect = StateEffect.define<EditorSelection | null>({
  map: (value, changes) => value?.map(changes) ?? null,
});

/** The frozen selection, or null when none is frozen. */
const frozenField = StateField.define<EditorSelection | null>({
  create: () => null,
  update(value, tr) {
    let next = value === null ? null : value.map(tr.changes);
    for (const effect of tr.effects) if (effect.is(freezeEffect)) next = effect.value;
    return next;
  },
});

/**
 * The selection that decides what is revealed: the frozen one while a mouse button is held, else
 * the editor's selection.
 *
 * @param state - The editor state.
 * @returns The selection to pass to `reveal.ts`.
 */
export function revealingSelection(state: EditorState): EditorSelection {
  return state.field(frozenField, false) ?? state.selection;
}

/**
 * Whether a transaction froze or released the revealing selection.
 *
 * @param effects - The transaction's effects.
 * @returns True when the providers must rebuild.
 */
export function freezeChanged(effects: readonly StateEffect<unknown>[]): boolean {
  return effects.some((e) => e.is(freezeEffect));
}

/** Releases the freeze on mouse-up, anywhere in the window. */
class FreezeRelease implements PluginValue {
  private destroyed = false;
  private readonly onMouseUp = (): void => {
    // In a fresh task: the mouse-up's own selection update finishes first.
    setTimeout(() => {
      if (this.destroyed || this.view.state.field(frozenField, false) === null) return;
      this.view.dispatch({ effects: freezeEffect.of(null) });
    }, 0);
  };

  constructor(private readonly view: EditorView) {}

  /** Called on a primary-button mouse-down in the text. */
  hold(): void {
    window.addEventListener('mouseup', this.onMouseUp, { once: true });
  }

  destroy(): void {
    this.destroyed = true;
    window.removeEventListener('mouseup', this.onMouseUp);
  }
}

/** The plugin that freezes on mouse-down. */
const freezePlugin = ViewPlugin.fromClass(FreezeRelease, {
  eventHandlers: {
    mousedown(event, view) {
      if (event.button !== 0) return false;
      view.dispatch({ effects: freezeEffect.of(view.state.selection) });
      this.hold();
      return false;
    },
  },
});

/**
 * The drag freeze, for live preview.
 *
 * @returns The extension.
 */
export function dragFreeze(): Extension {
  return [frozenField, freezePlugin];
}
