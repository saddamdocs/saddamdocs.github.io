/**
 * Opening `.md` files from the computer (PLAN-ADDENDUM-1 section 10, M10f): the installed app is
 * offered under "Open with" for Markdown (`file_handlers` in the manifest, `vite.config.ts`), and
 * Chromium hands each launch to `window.launchQueue`. This module reads a launch into plain files
 * and decides, for each, which note it becomes. `session.openFiles` writes and opens them.
 *
 * - A file is imported as a copy, a note in the folder "Opened files" at the vault's top, named
 *   after the file by the import rules of PLAN 4.15 (UTF-8 only, `\r\n` to `\n`, no byte-order
 *   mark, names made valid). Writing back to the file is not possible in Brave.
 * - The same file opened again, with the same text, opens its existing copy: a note in "Opened
 *   files" named as the file (or that name with ` (n)`) whose text is the same. Otherwise the new
 *   copy takes the first free name, with ` (2)`, ` (3)`…
 * - Names and text are never logged.
 *
 * `launchQueue` is not in TypeScript's DOM types, so the few shapes read are declared here, narrowly
 * enough for the unit tests to hand in plain objects.
 *
 * Talks to: `vault/names.ts`, `vault/links.ts`. Pure but for reading the files of a launch.
 */

import { findImageLinks, isVaultPath } from '../vault/links.ts';
import { exportName, fixName, nameKey, suffixedName, type Sibling } from '../vault/names.ts';

/** A file or folder handle as `launchQueue` delivers it: only what is read. */
export interface LaunchHandle {
  /** "file" or "directory". */
  readonly kind: string;
  /** The entry's name, without its folder. */
  readonly name: string;
  /** Present on file handles: the file's current bytes. */
  readonly getFile?: () => Promise<File>;
}

/** What one launch delivers (`LaunchParams` in the File Handling specification). */
export interface LaunchParamsLike {
  /** The files the user opened; empty for an ordinary start of the app. */
  readonly files: readonly LaunchHandle[];
}

/** `window.launchQueue`, as far as the app uses it. */
export interface LaunchQueueLike {
  /** Sets the function that receives every launch, those queued before it included. */
  setConsumer(consumer: (params: LaunchParamsLike) => void): void;
}

/** A file opened with the app: its name and its bytes. */
export interface OpenedFile {
  readonly name: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

/** Why an opened file did not become a note. */
export type OpenProblem = 'not-markdown' | 'not-utf8' | 'unreadable';

/** One opened file read as a note, or the reason it cannot be one. */
export type OpenedNote =
  | { readonly ok: true; readonly file: string; readonly name: string; readonly text: string }
  | { readonly ok: false; readonly file: string; readonly problem: OpenProblem };

/**
 * The `launchQueue` of a window.
 *
 * @param win - The window.
 * @returns The queue, or null when the browser has none (not Chromium, or not installed).
 */
export function launchQueueOf(win: Window): LaunchQueueLike | null {
  return (win as Window & { launchQueue?: LaunchQueueLike }).launchQueue ?? null;
}

/**
 * Reads the files of one launch. A handle that is not a file, or cannot be read, is kept with no
 * bytes, so it is reported rather than lost.
 *
 * @param params - The launch.
 * @returns The files, in the order given; `bytes` is null for one that could not be read.
 */
export async function readLaunchFiles(
  params: LaunchParamsLike,
): Promise<{ name: string; bytes: Uint8Array<ArrayBuffer> | null }[]> {
  return Promise.all(
    params.files.map(async (handle) => {
      if (handle.kind !== 'file' || handle.getFile === undefined) {
        return { name: handle.name, bytes: null };
      }
      try {
        const file = await handle.getFile();
        return { name: handle.name, bytes: new Uint8Array(await file.arrayBuffer()) };
      } catch {
        return { name: handle.name, bytes: null };
      }
    }),
  );
}

/**
 * Reads an opened file as a note, by the import rules of PLAN 4.15.
 *
 * @param name - The file's name, with its extension.
 * @param bytes - Its bytes, or null when they could not be read.
 * @returns The note's name and text, or the problem.
 */
export function noteFromFile(name: string, bytes: Uint8Array<ArrayBuffer> | null): OpenedNote {
  if (bytes === null) return { ok: false, file: name, problem: 'unreadable' };
  const ext = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
  if (ext !== 'md' && ext !== 'markdown') return { ok: false, file: name, problem: 'not-markdown' };
  let text: string;
  try {
    // A byte-order mark is dropped by the decoder (ignoreBOM is false).
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n/g, '\n');
  } catch {
    return { ok: false, file: name, problem: 'not-utf8' };
  }
  return { ok: true, file: name, name: fixName(name.slice(0, -(ext.length + 1)), 'note'), text };
}

/**
 * The notes of "Opened files" that may be an earlier copy of a file: named as it, or as it with
 * ` (n)`, ignoring case as names clash.
 *
 * @param name - The note's name, from `noteFromFile`.
 * @param siblings - The live items of "Opened files".
 * @returns Their ids, the plain name first.
 */
export function earlierCopies(name: string, siblings: readonly Sibling[]): string[] {
  const base = nameKey(exportName(name, 'note'));
  const stem = base.slice(0, -'.md'.length);
  const numbered = new RegExp(`^${escapeRegExp(stem)} \\((\\d+)\\)\\.md$`);
  return siblings
    .filter((s) => s.kind === 'note')
    .map((s) => ({ id: s.id, key: nameKey(exportName(s.name, 'note')) }))
    .filter((s) => s.key === base || numbered.test(s.key))
    .sort((a, b) => (a.key === base ? -1 : b.key === base ? 1 : a.key < b.key ? -1 : 1))
    .map((s) => s.id);
}

/**
 * The name of a new copy: the file's name if free, otherwise with ` (2)`, ` (3)`…
 *
 * @param name - The note's name, from `noteFromFile`.
 * @param siblings - The live items of "Opened files", copies made earlier in the same launch
 *   included.
 * @returns The name.
 */
export function copyName(name: string, siblings: readonly Sibling[]): string {
  return suffixedName(name, 'note', siblings);
}

/**
 * Whether a note links to images by relative paths, which an opened file cannot bring along: the
 * banner then says how to import them (addendum 10).
 *
 * @param text - The note's text.
 * @returns True when one image link points into a folder.
 */
export function linksLocalImages(text: string): boolean {
  return findImageLinks(text).some((link) => isVaultPath(link.path));
}

/** Escapes a text for use inside a regular expression. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
