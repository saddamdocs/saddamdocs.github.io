/**
 * Files outside the vault (PLAN-ADDENDUM-1 section 10, changed at the M10f gate): the installed app
 * is offered under "Open with" for Markdown (`file_handlers` in the manifest, `vite.config.ts`),
 * and Chromium hands each launch to `window.launchQueue` as file handles. Felipe: a clicked file
 * opens as itself, outside the vault, and changes are saved to it, unless he makes a copy in the
 * vault. This module holds the pure parts: reading a file's text and its format, writing the text
 * back in that format, telling whether a handle can be written, and naming a copy.
 *
 * - The text is read as UTF-8; the editor works with `\n`. A file that had `\r\n` line endings or a
 *   byte-order mark gets them back when it is written.
 * - A copy goes to the folder "Opened files" at the vault's top. A copy with the same name (or that
 *   name with ` (n)`) and the same text is opened instead of made again; otherwise the new copy
 *   takes the first free name, with ` (2)`, ` (3)`…
 * - Names and text are never logged.
 *
 * `launchQueue` and the File System Access methods are not all in TypeScript's DOM types, so the
 * shapes used are declared here, narrowly enough for tests to hand in plain objects.
 *
 * Talks to: `vault/names.ts`. Pure but for the handles' own methods.
 */

import { exportName, fixName, nameKey, suffixedName, type Sibling } from '../vault/names.ts';

/** A file or folder handle as `launchQueue` delivers it: what the app uses of it. */
export interface LaunchHandle {
  /** "file" or "directory". */
  readonly kind: string;
  /** The entry's name, without its folder. */
  readonly name: string;
  /** Present on file handles: the file's current bytes. */
  readonly getFile?: () => Promise<File>;
  /** Present where the browser can write files (Chromium, Brave). */
  readonly createWritable?: () => Promise<{
    write(data: string | Uint8Array<ArrayBuffer>): Promise<void>;
    close(): Promise<void>;
  }>;
  /** The permission to read or to write, without asking. */
  readonly queryPermission?: (options: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  /** Asks the user for the permission; needs a click or a key press. */
  readonly requestPermission?: (options: {
    mode: 'read' | 'readwrite';
  }) => Promise<PermissionState>;
  /** Whether two handles are the same file. */
  readonly isSameEntry?: (other: LaunchHandle) => Promise<boolean>;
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

/** How a file's text was stored, so that it is written back the same way. */
export interface TextFormat {
  /** The file used `\r\n` line endings. */
  readonly crlf: boolean;
  /** The file started with a byte-order mark. */
  readonly bom: boolean;
}

/** Why an opened file cannot be shown. */
export type OpenProblem = 'not-markdown' | 'not-utf8' | 'unreadable';

/** The prefix of the ids of files outside the vault, in tabs and in the session. */
export const EXTERNAL_PREFIX = 'ext:';

/**
 * Whether an id names a file outside the vault.
 *
 * @param id - A tab's item id.
 * @returns True for a file outside the vault.
 */
export function isExternal(id: string): boolean {
  return id.startsWith(EXTERNAL_PREFIX);
}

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
 * Whether a file's name is a Markdown file's.
 *
 * @param name - The file's name, with its extension.
 * @returns True for `.md` and `.markdown`, in any case.
 */
export function isMarkdownName(name: string): boolean {
  return /\.(?:md|markdown)$/i.test(name);
}

/**
 * The name a file shows: without its extension, made valid as a note's name would be.
 *
 * @param fileName - The file's name.
 * @returns The name.
 */
export function shownName(fileName: string): string {
  return fixName(fileName.replace(/\.(?:md|markdown)$/i, ''), 'note');
}

/**
 * Reads a file's bytes as the editor's text.
 *
 * @param bytes - The file's bytes.
 * @returns The text with `\n` line endings and its format, or null when it is not UTF-8.
 */
export function decodeText(
  bytes: Uint8Array<ArrayBuffer>,
): { text: string; format: TextFormat } | null {
  let raw: string;
  try {
    raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
  const bom = raw.startsWith('\uFEFF');
  const body = bom ? raw.slice(1) : raw;
  return { text: body.replace(/\r\n/g, '\n'), format: { crlf: body.includes('\r\n'), bom } };
}

/**
 * The text to write to a file: the editor's, in the file's format.
 *
 * @param text - The editor's text.
 * @param format - How the file stored it.
 * @returns The file's new content.
 */
export function encodeText(text: string, format: TextFormat): string {
  const body = format.crlf ? text.replace(/\r?\n/g, '\r\n') : text;
  return format.bom ? `\uFEFF${body}` : body;
}

/**
 * Whether the app may write to a file: yes, after asking, or never (a browser without the write
 * methods).
 *
 * @param handle - The file.
 * @returns The answer.
 */
export async function writeAccess(handle: LaunchHandle): Promise<'granted' | 'ask' | 'none'> {
  if (handle.createWritable === undefined) return 'none';
  if (handle.queryPermission === undefined) return 'granted';
  try {
    const state = await handle.queryPermission({ mode: 'readwrite' });
    return state === 'granted' ? 'granted' : 'ask';
  } catch {
    return 'ask';
  }
}

/**
 * The notes of "Opened files" that may be an earlier copy of a file: named as it, or as it with
 * ` (n)`, ignoring case as names clash.
 *
 * @param name - The note's name, from `shownName`.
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
 * @param name - The note's name, from `shownName`.
 * @param siblings - The live items of "Opened files".
 * @returns The name.
 */
export function copyName(name: string, siblings: readonly Sibling[]): string {
  return suffixedName(name, 'note', siblings);
}

/** Escapes a text for use inside a regular expression. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
