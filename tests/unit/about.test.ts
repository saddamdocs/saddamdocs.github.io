/**
 * Settings → About's pure parts (PLAN 4.16, 5.9 rule 7, PLAN 9): the diagnostics text, which masks
 * anything shaped like a sync key, and the mapping from a module id to its package for the
 * third-party licences.
 */

import { sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { diagnosticsText, type DiagnosticFacts } from '../../src/lib/app/diagnostics.ts';
import { packageDirOf } from '../../scripts/licenses.ts';

const facts: DiagnosticFacts = {
  version: '1.0.0',
  commit: 'abc1234',
  buildDate: '2026-12-06T10:00:00.000Z',
  channel: 'next',
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/157',
  installed: true,
  persist: 'persistent',
  usage: 1234,
  quota: 99999,
  syncMode: 'synced',
  log: [
    {
      seq: 1,
      time: Date.UTC(2026, 11, 6, 9),
      level: 'info',
      code: 'vault-created',
      detail: 'synced',
    },
    {
      seq: 2,
      time: Date.UTC(2026, 11, 6, 9, 5),
      level: 'error',
      code: 'sync-stopped',
      detail: 'GET /tamandua/AbCdEfGhIjKlMnOpQrStUvWxYz012345/items failed',
    },
  ],
};

describe('diagnostics (PLAN 5.9 rule 7)', () => {
  it('lists the version, channel, browser, storage and the log', () => {
    const text = diagnosticsText(facts);
    expect(text).toContain('Version: 1.0.0 (next), commit abc1234');
    expect(text).toContain('Browser: Mozilla/5.0 (X11; Linux x86_64) Chrome/157');
    expect(text).toContain('Installed: yes');
    expect(text).toContain('Storage: persistent; used 1234 of 99999 bytes');
    expect(text).toContain('Sync: synced');
    expect(text).toContain('Log (2 entries):');
    expect(text).toContain('2026-12-06T09:00:00.000Z info vault-created synced');
  });

  it('masks anything shaped like a sync key', () => {
    const text = diagnosticsText(facts);
    expect(text).not.toContain('AbCdEfGhIjKlMnOpQrStUvWxYz012345');
    expect(text).toContain('GET /tamandua/<key>/items failed');
  });

  it('says unknown for sizes the browser did not give', () => {
    expect(diagnosticsText({ ...facts, usage: null, quota: null })).toContain(
      'used unknown of unknown bytes',
    );
  });
});

describe('third-party licences: module id to package (PLAN 9)', () => {
  const nm = `${sep}repo${sep}node_modules${sep}`;
  it('finds plain and scoped packages, ignoring queries and the virtual prefix', () => {
    expect(packageDirOf(`${nm}katex${sep}dist${sep}katex.mjs`)).toBe(`${nm}katex`);
    expect(packageDirOf(`\0${nm}@codemirror${sep}view${sep}dist${sep}index.js?commonjs`)).toBe(
      `${nm}@codemirror${sep}view`,
    );
    expect(packageDirOf(`${nm}@fontsource-variable${sep}inter${sep}files${sep}x.woff2?url`)).toBe(
      `${nm}@fontsource-variable${sep}inter`,
    );
  });

  it('takes the innermost node_modules of a nested dependency', () => {
    expect(
      packageDirOf(`${nm}markdown-it${sep}node_modules${sep}entities${sep}lib${sep}x.js`),
    ).toBe(`${nm}markdown-it${sep}node_modules${sep}entities`);
  });

  it('returns null for the app itself', () => {
    expect(packageDirOf(`${sep}repo${sep}src${sep}lib${sep}app${sep}boot.ts`)).toBeNull();
  });
});
