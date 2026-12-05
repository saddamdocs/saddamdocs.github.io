/**
 * Spike of PLAN-ADDENDUM-1 5.3, on the next channel only: what reaches the app when the user opens
 * a `.md` file with the installed "Tamanduá (next)" from the system's file manager.
 *
 * The next channel's manifest declares `file_handlers` for Markdown (`vite.config.ts`). Chromium
 * then hands each launch to the page's `window.launchQueue`, as file handles. This module reads
 * one launch into a report for the screen: each file's name and size, and whether its text could
 * be read. The report is only ever shown on screen, in `LaunchProbe.svelte`. File names and text
 * are never logged (addendum 5.3).
 *
 * `launchQueue` is not in TypeScript's DOM types yet, so the shapes it needs are declared here,
 * narrowly enough that the unit tests can hand in plain objects.
 *
 * Talks to: nothing; `LaunchProbe.svelte` installs the consumer and shows the reports.
 */

/** A file or folder handle as `launchQueue` delivers it: only what the probe reads. */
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
  /** The address the launch was for: the manifest's `action`, or the start URL. */
  readonly targetURL?: string;
  /** The files the user opened; empty for an ordinary start of the app. */
  readonly files: readonly LaunchHandle[];
}

/** `window.launchQueue`, as far as the probe uses it. */
export interface LaunchQueueLike {
  /** Sets the function that receives every launch, those queued before it included. */
  setConsumer(consumer: (params: LaunchParamsLike) => void): void;
}

/** One file of a launch, as shown on screen. */
export interface LaunchedFile {
  /** The handle's kind, "file" or "directory". */
  readonly kind: string;
  /** The file's name. */
  readonly name: string;
  /** Its size in bytes, or null when the file could not be opened. */
  readonly size: number | null;
  /** The length of its text in characters, or null when it could not be read. */
  readonly chars: number | null;
  /** The name of the error that stopped the read (`NotAllowedError`, …), or null. */
  readonly error: string | null;
}

/** Everything the probe shows about one launch. */
export interface LaunchReport {
  /** Milliseconds between this page's start and the launch's arrival. */
  readonly afterMs: number;
  /** True when this window was opened by the launch (its address is the handler's action). */
  readonly openedForIt: boolean;
  /** The launch's target address, or null. */
  readonly targetURL: string | null;
  /** The files, in the order received. */
  readonly files: readonly LaunchedFile[];
}

/** The `launchQueue` of a window, or null when the browser has none. */
export function launchQueueOf(win: Window): LaunchQueueLike | null {
  return (win as Window & { launchQueue?: LaunchQueueLike }).launchQueue ?? null;
}

/** The name of an error, for the screen; never its message, which could hold a path. */
function errorName(error: unknown): string {
  return error instanceof Error || error instanceof DOMException ? error.name : 'Error';
}

/** Reads one handle: its size, then its text. */
async function readHandle(handle: LaunchHandle): Promise<LaunchedFile> {
  const base = { kind: handle.kind, name: handle.name };
  if (handle.getFile === undefined) return { ...base, size: null, chars: null, error: null };
  let file: File;
  try {
    file = await handle.getFile();
  } catch (error) {
    return { ...base, size: null, chars: null, error: errorName(error) };
  }
  try {
    const text = await file.text();
    return { ...base, size: file.size, chars: text.length, error: null };
  } catch (error) {
    return { ...base, size: file.size, chars: null, error: errorName(error) };
  }
}

/**
 * Reads one launch into a report.
 *
 * @param params - The launch, as the consumer received it.
 * @param afterMs - Milliseconds since the page started (`performance.now()`).
 * @param openedForIt - Whether this page was opened at the handler's action address.
 * @returns The report. It never rejects: a file that cannot be read carries its error's name.
 */
export async function readLaunch(
  params: LaunchParamsLike,
  afterMs: number,
  openedForIt: boolean,
): Promise<LaunchReport> {
  const files = await Promise.all(params.files.map(readHandle));
  return {
    afterMs: Math.round(afterMs),
    openedForIt,
    targetURL: params.targetURL ?? null,
    files,
  };
}
