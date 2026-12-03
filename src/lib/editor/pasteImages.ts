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
 * Dropping needs the drag accepted first: the shell refuses every `dragover` that reaches the
 * document (PLAN 5.10, "Drag and drop"), so the editor accepts a drag that carries files over any
 * part of it and keeps that event from the document. A drop below the last line goes at the
 * nearest position. Other drags (text) are left to CodeMirror and the shell, as before.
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

/**
 * Keeps the waiting places of one editor, and takes drags and drops of files over any part of it.
 * The listeners are on the editor's outer element in the capture phase, so they see a drop before
 * CodeMirror's own handler on the text, which would read the files as text.
 */
class ImageSlots implements PluginValue {
  readonly slots = new Set<Slot>();
  destroyed = false;

  constructor(
    readonly view: EditorView,
    readonly store: StoreImages,
  ) {
    view.dom.addEventListener('dragover', this.onDragOver, true);
    view.dom.addEventListener('drop', this.onDrop, true);
  }

  /** Accepts a drag that carries files, so the document's guard does not refuse it. */
  private readonly onDragOver = (event: DragEvent): void => {
    if (event.dataTransfer?.types.includes('Files') !== true) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
  };

  /** Stores dropped files and links them at the drop point, or the nearest position to it. */
  private readonly onDrop = (event: DragEvent): void => {
    const data = event.dataTransfer;
    if (data === null || data.files.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    const pos = this.view.posAtCoords({ x: event.clientX, y: event.clientY }, false);
    this.insert([...data.files], pos, pos, 'input.drop');
  };

  /** Stores the files and inserts their links at the slot, kept in step with edits meanwhile. */
  insert(files: File[], from: number, to: number, userEvent: 'input.paste' | 'input.drop'): void {
    const slot: Slot = { from, to };
    this.slots.add(slot);
    void this.store(files)
      .then((links) => {
        this.slots.delete(slot);
        if (links === null || links.length === 0 || this.destroyed) return;
        const insert = links.map((link) => `![](${link})`).join('\n');
        this.view.dispatch({
          changes: { from: slot.from, to: slot.to, insert },
          selection: EditorSelection.cursor(slot.from + insert.length),
          scrollIntoView: true,
          userEvent,
        });
      })
      .finally(() => this.slots.delete(slot));
  }

  update(update: ViewUpdate): void {
    if (!update.docChanged) return;
    for (const slot of this.slots) {
      slot.from = update.changes.mapPos(slot.from, -1);
      slot.to = Math.max(slot.from, update.changes.mapPos(slot.to, -1));
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.view.dom.removeEventListener('dragover', this.onDragOver, true);
    this.view.dom.removeEventListener('drop', this.onDrop, true);
  }
}

/**
 * Pasting and dropping images.
 *
 * @param store - Stores the files; the session's `storePastedImages` for the note.
 * @returns The extension.
 */
export function imagePasting(store: StoreImages): Extension {
  const slots = ViewPlugin.define((view) => new ImageSlots(view, store));
  return [
    slots,
    EditorView.domEventHandlers({
      paste(event, view) {
        const data = event.clipboardData;
        if (data === null || data.files.length === 0) return false;
        if (data.getData('text/plain') !== '') return false;
        const plugin = view.plugin(slots);
        if (plugin === null) return false;
        event.preventDefault();
        const { from, to } = view.state.selection.main;
        plugin.insert([...data.files], from, to, 'input.paste');
        return true;
      },
    }),
  ];
}
