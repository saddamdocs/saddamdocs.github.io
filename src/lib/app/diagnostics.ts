/**
 * "Copy diagnostics" in Settings → About (PLAN 5.9 rule 7): the version, channel, browser, storage
 * state and the log, as plain text for a bug report.
 *
 * The log holds ids, counts, codes and error names only (`store/log.ts`); as a second guard, any
 * run of 32 or more letters and digits, the shape of a sync key, is masked here. Note text, names,
 * keys and passphrases are never read.
 *
 * Talks to: `build.ts`, `channel.ts`, the `log` store, `navigator.storage`.
 */

import { build } from '../build.ts';
import { channel } from '../channel.ts';
import type { VaultDb } from '../store/db.ts';
import type { PersistState } from '../store/persist.ts';
import type { LogRecord } from '../store/schema.ts';

/** Everything the diagnostics text is made of. */
export interface DiagnosticFacts {
  readonly version: string;
  readonly commit: string;
  readonly buildDate: string;
  readonly channel: string;
  readonly userAgent: string;
  readonly installed: boolean;
  readonly persist: PersistState;
  /** Bytes used by this site, as the browser estimates; null when unknown. */
  readonly usage: number | null;
  /** Bytes the browser allows this site; null when unknown. */
  readonly quota: number | null;
  readonly syncMode: string;
  readonly log: readonly LogRecord[];
}

/** Masks anything shaped like a sync key: 32 or more letters and digits in a row. */
function mask(text: string): string {
  return text.replace(/[A-Za-z0-9]{32,}/g, '<key>');
}

/**
 * Builds the text that "Copy diagnostics" copies.
 *
 * @param facts - The facts gathered by `collectDiagnostics`.
 * @returns Plain text, one fact per line, then the log, oldest entry first.
 */
export function diagnosticsText(facts: DiagnosticFacts): string {
  const lines = [
    'Tamanduá diagnostics',
    `Version: ${facts.version} (${facts.channel}), commit ${facts.commit}, built ${facts.buildDate}`,
    `Browser: ${facts.userAgent}`,
    `Installed: ${facts.installed ? 'yes' : 'no'}`,
    `Storage: ${facts.persist}; used ${facts.usage === null ? 'unknown' : String(facts.usage)} of ${facts.quota === null ? 'unknown' : String(facts.quota)} bytes`,
    `Sync: ${facts.syncMode}`,
    `Log (${String(facts.log.length)} entries):`,
    ...facts.log.map(
      (e) =>
        `${new Date(e.time).toISOString()} ${e.level} ${e.code}${e.detail === '' ? '' : ` ${e.detail}`}`,
    ),
  ];
  return mask(lines.join('\n')) + '\n';
}

/**
 * Gathers the facts of this device for the diagnostics.
 *
 * @param db - The open database, for the log and the sync mode.
 * @param persist - Whether storage is persistent, as start-up found.
 * @param installed - Whether the app runs installed.
 * @returns The facts.
 */
export async function collectDiagnostics(
  db: VaultDb,
  persist: PersistState,
  installed: boolean,
): Promise<DiagnosticFacts> {
  let usage: number | null = null;
  let quota: number | null = null;
  try {
    const estimate = await navigator.storage.estimate();
    usage = estimate.usage ?? null;
    quota = estimate.quota ?? null;
  } catch {
    // Unknown sizes are reported as unknown; the rest of the diagnostics still helps.
  }
  const mode = (await db.get('state', 'vaultMode'))?.value;
  const paused = mode === 'synced' && (await db.count('keys')) === 0;
  return {
    version: build.version,
    commit: build.commit,
    buildDate: build.date,
    channel: channel.name,
    userAgent: navigator.userAgent,
    installed,
    persist,
    usage,
    quota,
    syncMode: typeof mode === 'string' ? (paused ? `${mode}, paused` : mode) : 'none',
    log: await db.getAll('log'),
  };
}
