/**
 * The file-opening probe of PLAN-ADDENDUM-1 5.3: what `readLaunch` makes of a launch. A file's
 * name, size and length of text; a file that cannot be opened or read carries only its error's
 * name, never the message; a folder is listed without being read.
 *
 * Talks to: `src/lib/probe/launch.ts`.
 */

import { describe, expect, it } from 'vitest';
import { launchQueueOf, readLaunch, type LaunchHandle } from '../../src/lib/probe/launch.ts';

/** A file handle over a text, as `launchQueue` would deliver it. */
function fileHandle(name: string, text: string): LaunchHandle {
  return { kind: 'file', name, getFile: () => Promise.resolve(new File([text], name)) };
}

describe('readLaunch', () => {
  it('reports each file with its size in bytes and its length in characters', async () => {
    const report = await readLaunch(
      { targetURL: 'https://next.example/?probe=files', files: [fileHandle('Ação.md', '# Olá')] },
      1234.4,
      true,
    );
    expect(report).toEqual({
      afterMs: 1234,
      openedForIt: true,
      targetURL: 'https://next.example/?probe=files',
      files: [{ kind: 'file', name: 'Ação.md', size: 6, chars: 5, error: null }],
    });
  });

  it('keeps the order of several files', async () => {
    const report = await readLaunch(
      { files: [fileHandle('b.md', 'b'), fileHandle('a.md', 'aa')] },
      0,
      false,
    );
    expect(report.files.map((f) => f.name)).toEqual(['b.md', 'a.md']);
    expect(report.targetURL).toBeNull();
  });

  it('gives only the error name when a file cannot be opened', async () => {
    const denied: LaunchHandle = {
      kind: 'file',
      name: 'secret.md',
      getFile: () =>
        Promise.reject(new DOMException('/home/x/secret.md is denied', 'NotAllowedError')),
    };
    const report = await readLaunch({ files: [denied] }, 0, false);
    expect(report.files[0]).toEqual({
      kind: 'file',
      name: 'secret.md',
      size: null,
      chars: null,
      error: 'NotAllowedError',
    });
    expect(JSON.stringify(report)).not.toContain('/home/x');
  });

  it('gives the size and the error name when the text cannot be read', async () => {
    const file = new File(['abc'], 'x.md');
    Object.defineProperty(file, 'text', {
      value: () => Promise.reject(new DOMException('gone', 'NotReadableError')),
    });
    const report = await readLaunch(
      { files: [{ kind: 'file', name: 'x.md', getFile: () => Promise.resolve(file) }] },
      0,
      false,
    );
    expect(report.files[0]).toMatchObject({ size: 3, chars: null, error: 'NotReadableError' });
  });

  it('lists a folder without reading it', async () => {
    const report = await readLaunch({ files: [{ kind: 'directory', name: 'notes' }] }, 0, false);
    expect(report.files[0]).toEqual({
      kind: 'directory',
      name: 'notes',
      size: null,
      chars: null,
      error: null,
    });
  });

  it('reports an empty launch, the app started without files', async () => {
    expect((await readLaunch({ files: [] }, 5, false)).files).toEqual([]);
  });
});

describe('launchQueueOf', () => {
  it('finds the queue, or null when the browser has none', () => {
    const queue = { setConsumer: () => undefined };
    expect(launchQueueOf({ launchQueue: queue } as unknown as Window)).toBe(queue);
    expect(launchQueueOf({} as Window)).toBeNull();
  });
});
