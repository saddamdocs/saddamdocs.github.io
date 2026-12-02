/**
 * Live preview's access to the vault's images for one note (PLAN 4.3 "Image links", 6.1
 * "Widgets"): looks link paths up from the note's current folder, reads file bytes, and asks the
 * editor to redraw its images when the vault's files change.
 *
 * Talks to: `vault/operations.ts` (`Vault`), `vault/links.ts`, `livePreview/images.ts`,
 * `livePreview/blocks.ts`.
 */

import type { EditorView } from '@codemirror/view';
import { isVaultPath, resolveImage } from '../vault/links.ts';
import type { Vault } from '../vault/operations.ts';
import { refreshBlocks } from './livePreview/blocks.ts';
import type { ImageHost } from './livePreview/images.ts';

/**
 * The image host of a note's editor.
 *
 * @param vault - The vault.
 * @param noteId - The note the editor shows; its folder is read at each lookup, so a moved note
 *   finds its images from its new folder.
 * @returns The host.
 */
export function vaultImageHost(vault: Vault, noteId: string): ImageHost {
  return {
    resolve(path) {
      if (!isVaultPath(path)) return { kind: 'external', url: path };
      const index = vault.index;
      const folder = index.get(noteId)?.parent ?? '';
      const file = resolveImage(index, folder, path);
      return file === null ? { kind: 'missing', path } : { kind: 'file', id: file.id };
    },
    read: (id) => vault.readFile(id),
    subscribe: (listener) => vault.subscribe((change) => listener(change.ids)),
  };
}

/**
 * Redraws an editor's images when a change in the vault can alter what a link names or shows: a
 * file or folder added, renamed, moved, deleted or given its bytes; the note itself moved; an
 * item removed for good. Changes to other notes' text do nothing.
 *
 * @param view - The note's editor.
 * @param vault - The vault.
 * @param noteId - The note.
 * @returns A function that stops listening.
 */
export function redrawImagesOnChange(view: EditorView, vault: Vault, noteId: string): () => void {
  let folder = vault.index.get(noteId)?.parent;
  return vault.subscribe((change) => {
    const index = vault.index;
    const relevant = change.ids.some((id) => {
      if (id === noteId) {
        // Saves of the note's text come through here too; only a move matters.
        const now = index.get(noteId)?.parent;
        const moved = now !== folder;
        folder = now;
        return moved;
      }
      const item = index.get(id);
      return item === undefined || item.kind !== 'note';
    });
    if (relevant) view.dispatch({ effects: refreshBlocks.of(null) });
  });
}
