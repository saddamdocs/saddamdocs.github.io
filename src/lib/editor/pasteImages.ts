/**
 * Pasting and dropping images into a note (PLAN 4.2, "Typing behaviour"), in both modes. The
 * owner stores the files (`Session.storePastedImages`); this module decides when a paste or a drop
 * is about images, keeps the place where the links go while the files are stored, and inserts
 * `![](pasted-YYYYMMDD-HHMMSS.png)` there as one undoable edit.
 *
 * A paste that carries text as well as an image (a cell copied from a spreadsheet) pastes the
 * text, as an editor of plain text should. A drop of any files is handled here: images are
 * stored, anything else is refused by the owner with a message.
 *
 * Talks to: `@codemirror/view`, `@codemirror/state`. The owner is `ui/NoteEditor.svelte`.
 */

import { EditorSelection, type Extension } from '@codemirror/state';
import { EditorView, ViewPlugin, type PluginValue, type ViewUpdate } from '@codemirror/view';

/** Stores files and returns the link paths to insert, or null when nothing was stored. */
export type StoreImages = (files: File[]) => Promise<string[] | null>;

/** A place waiting for links: kept in step with edits made while the files are stored. */
interface Slot {
  from: number;
  to: number;
}

/** Keeps the waiting places of one editor. */
class PendingSlots implements PluginValue {
  readonly slots = new Set<Slot>();
  destroyed = false;

  update(update: ViewUpdate): void {
    if (!update.docChanged) return;
    for (const slot of this.slots) {
      slot.from = update.changes.mapPos(slot.from, -1);
      slot.to = Math.max(slot.from, update.changes.mapPos(slot.to, -1));
    }
  }

  destroy(): void {
    this.destroyed = true;
  }
}

const pendingSlots = ViewPlugin.fromClass(PendingSlots);

/** Stores the files and inserts their links at the slot. */
function insertImages(
  view: EditorView,
  store: StoreImages,
  files: File[],
  from: number,
  to: number,
  userEvent: 'input.paste' | 'input.drop',
): void {
  const plugin = view.plugin(pendingSlots);
  if (plugin === null) return;
  const slot: Slot = { from, to };
  plugin.slots.add(slot);
  void store(files)
    .then((links) => {
      plugin.slots.delete(slot);
      if (links === null || links.length === 0 || plugin.destroyed) return;
      const insert = links.map((link) => `![](${link})`).join('\n');
      view.dispatch({
        changes: { from: slot.from, to: slot.to, insert },
        selection: EditorSelection.cursor(slot.from + insert.length),
        scrollIntoView: true,
        userEvent,
      });
    })
    .finally(() => plugin.slots.delete(slot));
}

/**
 * Pasting and dropping images.
 *
 * @param store - Stores the files; the session's `storePastedImages` for the note.
 * @returns The extension.
 */
export function imagePasting(store: StoreImages): Extension {
  return [
    pendingSlots,
    EditorView.domEventHandlers({
      paste(event, view) {
        const data = event.clipboardData;
        if (data === null || data.files.length === 0) return false;
        if (data.getData('text/plain') !== '') return false;
        event.preventDefault();
        const { from, to } = view.state.selection.main;
        insertImages(view, store, [...data.files], from, to, 'input.paste');
        return true;
      },
      drop(event, view) {
        const data = event.dataTransfer;
        if (data === null || data.files.length === 0) return false;
        event.preventDefault();
        const pos =
          view.posAtCoords({ x: event.clientX, y: event.clientY }) ??
          view.state.selection.main.head;
        insertImages(view, store, [...data.files], pos, pos, 'input.drop');
        return true;
      },
    }),
  ];
}
