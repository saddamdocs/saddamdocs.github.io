/**
 * How live preview reaches the vault's images (PLAN 4.3 "Image links", 6.1 "Widgets"), without
 * depending on the vault: the editor's owner provides an `ImageHost` through the `imageHost`
 * facet. `blocks.ts` asks it which file a link names; the image widget asks it for the bytes and
 * to be told when bytes arrive from another device.
 *
 * Also keeps the rendered height of each image, so a widget that is not drawn yet reports a good
 * estimate and the scroll position does not jump (PLAN 6.1).
 *
 * Talks to: `@codemirror/state`. The host is implemented in `ui/NoteEditor.svelte`.
 */

import { Facet } from '@codemirror/state';
import { IMAGE_ESTIMATE_PX } from '../../config.ts';

/** What an image link points at. */
export type ImageTarget =
  /** A file of the vault, by id (its bytes may not be on this device yet). */
  | { readonly kind: 'file'; readonly id: string }
  /** A path that names nothing in the vault. */
  | { readonly kind: 'missing'; readonly path: string }
  /** A URL with a scheme; the app never loads images from the internet (PLAN 2). */
  | { readonly kind: 'external'; readonly url: string };

/** The editor's access to the vault's images. */
export interface ImageHost {
  /**
   * Looks a link path up from the note's folder (PLAN 4.3).
   *
   * @param path - The path as written, without angle brackets.
   * @returns What it points at.
   */
  resolve(path: string): ImageTarget;
  /**
   * Reads a file's bytes.
   *
   * @param id - The file.
   * @returns The Blob, or null when this device does not have it yet.
   */
  read(id: string): Promise<Blob | null>;
  /**
   * Calls `listener` with the ids of items that changed in the vault (bytes that arrived among
   * them).
   *
   * @param listener - Receives the ids.
   * @returns A function that stops the calls.
   */
  subscribe(listener: (ids: readonly string[]) => void): () => void;
}

/** The host when the owner gives none (tests, the read-only History view): no images. */
const NO_IMAGES: ImageHost = {
  resolve: (path) => ({ kind: 'missing', path }),
  read: () => Promise.resolve(null),
  subscribe: () => () => undefined,
};

/** The editor's image host. */
export const imageHost = Facet.define<ImageHost, ImageHost>({
  combine: (values) => values[0] ?? NO_IMAGES,
});

/** Rendered heights of images in px, by file id, for this session. */
const heights = new Map<string, number>();

/**
 * The height an image was last drawn at, or the default estimate.
 *
 * @param id - The file.
 * @returns Height in px.
 */
export function imageHeight(id: string): number {
  return heights.get(id) ?? IMAGE_ESTIMATE_PX;
}

/**
 * Remembers the height an image was drawn at.
 *
 * @param id - The file.
 * @param px - Its height.
 * @returns True when it differs from what was remembered.
 */
export function rememberImageHeight(id: string, px: number): boolean {
  const rounded = Math.round(px);
  if (heights.get(id) === rounded) return false;
  heights.set(id, rounded);
  return true;
}
