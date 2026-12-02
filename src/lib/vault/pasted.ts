/**
 * Where a pasted or dropped image goes and what it is called (PLAN 4.2 "Typing behaviour", 4.13
 * "Pasted images go to"): a file named `pasted-YYYYMMDD-HHMMSS.png` (local time, no spaces, so the
 * link is valid Markdown) in the note's folder, or in an `attachments` subfolder of it, created when
 * missing. PNG, JPEG, GIF, WebP and SVG are accepted, up to 7 MB, the sync limit.
 *
 * Two images pasted in the same second, or a name already taken, get `-2`, `-3`… before the
 * extension; never a space.
 *
 * Talks to: `vault/tree.ts`, `vault/names.ts`, `config.ts`. Pure functions.
 */

import { MAX_FILE_BYTES } from '../config.ts';
import { clashes, nameKey } from './names.ts';
import type { VaultIndex } from './tree.ts';

/** The name of the subfolder for pasted images, when the setting asks for one (PLAN 4.13). */
export const ATTACHMENTS = 'attachments';

/** Image types a note accepts, with the extension a pasted file gets. */
const EXTENSIONS: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

/** Types by file extension, for a dropped file the browser gives no type. */
const TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

/** What the planner needs to know of each file. */
export interface IncomingFile {
  /** The name the browser gives, for the type when `type` is empty and for messages. */
  readonly name: string;
  /** The MIME type, possibly empty. */
  readonly type: string;
  /** Size in bytes. */
  readonly size: number;
}

/** One image to store. */
export interface PlannedImage {
  /** Index of the file in the input. */
  readonly index: number;
  /** The new file's name. */
  readonly name: string;
  /** Its MIME type. */
  readonly mime: string;
  /** The link to insert, relative to the note's folder: `pasted-….png` or `attachments/…`. */
  readonly link: string;
}

/** The result of planning a paste. */
export type PastePlan =
  | {
      readonly ok: true;
      /** The folder the images go into, or null when `attachments` must be created. */
      readonly folder: string | null;
      /** The folder that holds `attachments` when it must be created. */
      readonly parent: string;
      readonly images: readonly PlannedImage[];
    }
  | { readonly ok: false; readonly problem: 'not-an-image' }
  | { readonly ok: false; readonly problem: 'too-large'; readonly name: string };

/**
 * The image type of a file: its MIME type, or one guessed from its extension.
 *
 * @param file - The file.
 * @returns The type, or null when it is not an accepted image.
 */
export function imageType(file: IncomingFile): string | null {
  if (file.type in EXTENSIONS) return file.type;
  if (file.type !== '') return null;
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? '';
  return TYPES[ext] ?? null;
}

/** `YYYYMMDD-HHMMSS` in local time. */
function stamp(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return (
    `${String(date.getFullYear())}${two(date.getMonth() + 1)}${two(date.getDate())}-` +
    `${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`
  );
}

/**
 * Plans storing pasted or dropped images for a note.
 *
 * @param index - The vault.
 * @param noteId - The note being edited.
 * @param setting - Where pasted images go (PLAN 4.13).
 * @param files - The files, in order.
 * @param now - The time for the names, in ms since the epoch; the names use local time.
 * @returns Where and under which names to store them, or why nothing is stored. One file that is
 *   not an image or is too large refuses the whole paste, so nothing half happens.
 */
export function planPaste(
  index: VaultIndex,
  noteId: string,
  setting: 'note-folder' | 'attachments',
  files: readonly IncomingFile[],
  now: number,
): PastePlan {
  const types: string[] = [];
  for (const file of files) {
    const type = imageType(file);
    if (type === null) return { ok: false, problem: 'not-an-image' };
    if (file.size > MAX_FILE_BYTES) return { ok: false, problem: 'too-large', name: file.name };
    types.push(type);
  }
  if (types.length === 0) return { ok: false, problem: 'not-an-image' };

  const noteFolder = index.get(noteId)?.parent ?? '';
  let folder: string | null = noteFolder;
  let prefix = '';
  if (setting === 'attachments') {
    const existing = index
      .liveChildren(noteFolder)
      .find((c) => c.kind === 'folder' && nameKey(c.name) === nameKey(ATTACHMENTS));
    folder = existing?.id ?? null;
    prefix = `${existing?.name ?? ATTACHMENTS}/`;
  }
  const siblings = folder === null ? [] : index.liveChildren(folder);
  const taken = new Set<string>();
  const base = `pasted-${stamp(new Date(now))}`;
  const images = types.map((mime, i): PlannedImage => {
    const ext = EXTENSIONS[mime] ?? 'png';
    let name = `${base}.${ext}`;
    for (let n = 2; clashes(name, 'file', siblings) || taken.has(nameKey(name)); n += 1) {
      name = `${base}-${String(n)}.${ext}`;
    }
    taken.add(nameKey(name));
    return { index: i, name, mime, link: prefix + name };
  });
  return { ok: true, folder, parent: noteFolder, images };
}
