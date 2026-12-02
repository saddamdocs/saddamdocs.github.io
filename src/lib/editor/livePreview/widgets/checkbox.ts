/**
 * The checkbox of a task item, `- [ ]` or `- [x]` (PLAN 4.2). Clicking it toggles the character
 * between the brackets in the text, without moving the cursor (PLAN 4.2, "Typing behaviour"); it
 * is the one widget that handles its own clicks (PLAN 6.1, "Widgets"). Three characters of the
 * code font wide, like the `[ ]` it replaces.
 *
 * Talks to: `@codemirror/view`. Styled by `livePreview/theme.ts` (`.cm-lp-checkbox`).
 */

import { EditorView, WidgetType } from '@codemirror/view';

/**
 * Toggles the task marker that starts at `from` (`[ ]` ↔ `[x]`).
 *
 * @param view - The editor.
 * @param from - Position of the marker's `[`.
 * @returns True when the text held a task marker there and was changed.
 */
export function toggleTask(view: EditorView, from: number): boolean {
  const marker = view.state.sliceDoc(from, from + 3);
  if (!/^\[[ xX]\]$/.test(marker)) return false;
  view.dispatch({
    changes: { from: from + 1, to: from + 2, insert: marker[1] === ' ' ? 'x' : ' ' },
    userEvent: 'input.toggle',
  });
  return true;
}

/** A task checkbox, checked or not. */
export class CheckboxWidget extends WidgetType {
  /** Name used by the golden tests. */
  readonly kind = 'checkbox';

  /**
   * @param checked - Whether the task is done (`[x]` or `[X]`).
   */
  constructor(readonly checked: boolean) {
    super();
  }

  /** Same state, same DOM: no redraw on every keystroke. */
  override eq(other: WidgetType): boolean {
    return other instanceof CheckboxWidget && other.checked === this.checked;
  }

  /** A box, ticked when done; a mouse press toggles the text under it. */
  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'cm-lp-checkbox-wrap';
    const box = document.createElement('span');
    box.className = this.checked ? 'cm-lp-checkbox cm-lp-checked' : 'cm-lp-checkbox';
    box.setAttribute('role', 'checkbox');
    box.setAttribute('aria-checked', String(this.checked));
    wrap.append(box);
    wrap.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      // Keep the cursor and the focus where they are (PLAN 4.2).
      event.preventDefault();
      toggleTask(view, view.posAtDOM(wrap));
    });
    return wrap;
  }

  /** The editor ignores every event inside the box; its own handler toggles the task. */
  override ignoreEvent(): boolean {
    return true;
  }
}
