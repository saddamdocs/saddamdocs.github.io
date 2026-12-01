/**
 * One run of the sync simulation (PLAN 8, "The simulation"): three devices, each with its own
 * IndexedDB (fake-indexeddb), vault and sync engine, share one `SimDatabase`. A seeded generator
 * picks each step: create, edit, rename, move, delete, restore, delete forever, go offline, come
 * back, catch up, upload one item, crash between an upload and its local commit, restart a device,
 * let the Trash time run out, or set a device clock wrong. At the end every device comes online and
 * syncs until nothing is left to do, and the invariants are checked.
 *
 * How text loss is caught (I5, I8): every edit writes lines carrying unique tokens (`t17`). A token
 * may only disappear when a device that held it removed it on purpose: an edit that replaced its
 * line, or a deletion (to the Trash or forever) of the note or a folder above it. Every other token
 * must end in a note outside the Trash on every device.
 *
 * The same seed gives the same run: ids and nonces come from a seeded generator, and every clock
 * is simulated.
 */

import { IDBFactory } from 'fake-indexeddb';
import { openVault } from '../../src/lib/store/db.ts';
import type { ItemRecord } from '../../src/lib/store/schema.ts';
import { SyncEngine, type EngineHost, type EngineTiming } from '../../src/lib/sync/engine.ts';
import { RestFailure } from '../../src/lib/sync/rest.ts';
import { Vault } from '../../src/lib/vault/operations.ts';
import { SimDatabase, SimTransport } from './simdb.ts';

const DAY = 24 * 60 * 60 * 1000;
const TIMING: EngineTiming = {
  quiet: 0,
  maxWait: 0,
  openNoteCatchUp: 0,
  otherCatchUp: 0,
  retries: [0],
  hiddenClose: 0,
  ownMemory: 60_000,
};

/** A small, fast, seeded generator (mulberry32). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One simulated device. */
interface Device {
  readonly name: string;
  vault: Vault;
  engine: SyncEngine;
  readonly transport: SimTransport;
  cursor: number;
  /** Added to the server clock to give this device's clock (a wrong clock, PLAN 8). */
  offset: number;
}

/** What a run found. */
export interface RunResult {
  readonly seed: number;
  readonly steps: readonly string[];
  readonly violations: readonly string[];
  /** Accepted database writes, items at the end, and tokens written: proof the run did work. */
  readonly stats: { readonly writes: number; readonly items: number; readonly tokens: number };
}

/** Options of a run. */
export interface RunOptions {
  /** Steps before the final settle. */
  readonly steps: number;
  /** Called after each step with its description (debugging a seed). */
  readonly onStep?: (description: string) => void;
  /** A token to follow: after each step, where each device and the database hold it. */
  readonly watch?: string;
}

const TOKEN = /t\d+/g;

/**
 * Runs one seed.
 *
 * @param seed - The seed.
 * @param key - The vault key, derived once for all runs.
 * @param options - Number of steps.
 * @returns The steps taken and every invariant broken.
 */
export async function runSeed(
  seed: number,
  key: CryptoKey,
  options: RunOptions = { steps: 40 },
): Promise<RunResult> {
  const random = prng(seed);
  const pick = <T>(list: readonly T[]): T | undefined =>
    list.length === 0 ? undefined : list[Math.floor(random() * list.length)];
  // Ids and nonces from the seeded generator, so a seed replays exactly.
  const idRandom = prng(seed ^ 0x5eed);
  const realGetRandomValues = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = <T extends ArrayBufferView | null>(array: T): T => {
    if (array instanceof Uint8Array) {
      for (let i = 0; i < array.length; i += 1) array[i] = Math.floor(idRandom() * 256);
      return array;
    }
    // Ids, salts and nonces all use bytes; anything else would make a run unrepeatable.
    throw new Error('the simulation seeds random bytes only');
  };
  globalThis.indexedDB = new IDBFactory();

  const db = new SimDatabase();
  const steps: string[] = [];
  const violations: string[] = [];
  /** Every token written, and the tokens removed on purpose by a device that held them. */
  const written = new Set<string>();
  const excused = new Set<string>();
  /** Items deleted forever by a step, for I9. */
  const deletedForever = new Set<string>();
  let timeAdvanced = false;
  let tokenCount = 0;
  let nameCount = 0;

  const host = (device: () => Device): EngineHost => ({
    isOpen: () => false,
    flushNote: () => Promise.resolve(),
    editorText: () => null,
    setEditorText: () => undefined,
    saveCursor: (cursor) => {
      device().cursor = cursor;
      return Promise.resolve();
    },
    trashDays: () => 30,
    notify: () => undefined,
  });

  const makeEngine = (d: Device): SyncEngine =>
    new SyncEngine(
      d.vault,
      d.transport,
      key,
      host(() => d),
      d.cursor,
      TIMING,
      () => db.time + d.offset,
    );

  const devices: Device[] = [];
  for (const name of ['A', 'B', 'C']) {
    const opened = await openVault(`sim-${name}`);
    if (opened.kind !== 'ok') throw new Error(opened.kind);
    const transport = new SimTransport(db);
    const partial = { name, transport, cursor: 0, offset: 0 } as Device;
    partial.vault = await Vault.load(
      opened.db,
      () => name,
      () => db.time + partial.offset,
    );
    partial.engine = makeEngine(partial);
    devices.push(partial);
  }

  /** Closes a device's page and opens it again: memory is lost, storage stays. */
  const restart = async (d: Device): Promise<void> => {
    d.engine.stop();
    d.vault = await Vault.load(
      d.vault.db,
      () => d.name,
      () => db.time + d.offset,
    );
    d.engine = makeEngine(d);
  };

  /** Tokens in a device's copy of an item and everything inside it. */
  const tokensIn = async (d: Device, id: string): Promise<string[]> => {
    const ids = [id, ...d.vault.index.descendantsDeepestFirst(id).map((i) => i.id)];
    const out: string[] = [];
    for (const i of ids) out.push(...(((await d.vault.readText(i)) ?? '').match(TOKEN) ?? []));
    return out;
  };

  const live = (d: Device, kind?: ItemRecord['kind']): ItemRecord[] =>
    [...d.vault.index.byId.values()].filter(
      (i) =>
        i.kind !== 'settings' &&
        (kind === undefined || i.kind === kind) &&
        d.vault.index.isLive(i.id),
    );

  /** Where a token is: each device's notes holding it, with their state, and the database's rev. */
  const where = async (token: string): Promise<string> => {
    if (token.startsWith('i:')) {
      // An item by the end of its id: its state on each device and in the database.
      const suffix = token.slice(2);
      const parts: string[] = [];
      for (const d of devices) {
        const item = [...d.vault.index.byId.values()].find((i) => i.id.endsWith(suffix));
        parts.push(
          `${d.name}:${
            item === undefined
              ? '-'
              : `r${String(item.rev)}${item.dirty ? '*' : ''}${item.gone ? ' gone' : item.deleted ? ' del' : ''} p=${item.parent.slice(-4)} ts=${String(item.ts)}`
          } cur=${String(d.cursor)}${d.transport.online ? '' : ' off'}`,
        );
      }
      const rec = [...db.items.entries()].find(([id]) => id.endsWith(suffix))?.[1];
      parts.push(
        `db:${rec === undefined ? '-' : `r${String(rec.rev)}${rec.deleted === true ? ' del' : ''} ts=${String(rec.ts)}`}`,
      );
      return parts.join(' | ');
    }
    const parts: string[] = [];
    for (const d of devices) {
      const found: string[] = [];
      for (const item of d.vault.index.byId.values()) {
        if (item.kind !== 'note') continue;
        const text = (await d.vault.readText(item.id)) ?? '';
        if (!(text.match(TOKEN) ?? ([] as string[])).includes(token)) continue;
        const state = item.gone ? 'gone' : d.vault.index.inTrash(item.id) ? 'trash' : 'live';
        found.push(`${item.id.slice(-4)} r${String(item.rev)}${item.dirty ? '*' : ''} ${state}`);
      }
      parts.push(`${d.name}[${found.join(', ')}]${d.transport.online ? '' : ' off'}`);
    }
    return parts.join(' ');
  };

  /** Runs an engine call; being offline and the simulated crash are expected, the rest is not. */
  const sync = async (label: string, call: () => Promise<unknown>): Promise<void> => {
    try {
      await call();
    } catch (error) {
      if (error instanceof RestFailure && (error.kind === 'offline' || error.kind === 'retry'))
        return;
      violations.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const step = async (): Promise<void> => {
    const d = pick(devices);
    if (d === undefined) return;
    const r = random();
    const folders = live(d, 'folder');
    const parent = (): string => (random() < 0.4 ? '' : (pick(folders)?.id ?? ''));
    const notes = live(d, 'note');
    if (r < 0.06 && notes.length < 10) {
      const result = await d.vault.createNote(parent(), `n${String((nameCount += 1))}`);
      if (result.ok) {
        const token = `t${String((tokenCount += 1))}`;
        written.add(token);
        await d.vault.saveText(result.value.id, `${token}`);
      }
      steps.push(`${d.name} create note`);
    } else if (r < 0.09 && folders.length < 5) {
      await d.vault.createFolder(parent(), `f${String((nameCount += 1))}`);
      steps.push(`${d.name} create folder`);
    } else if (r < 0.4) {
      const note = pick(notes);
      if (note !== undefined) {
        const lines = ((await d.vault.readText(note.id)) ?? '').split('\n');
        const token = `t${String((tokenCount += 1))}`;
        written.add(token);
        const at = Math.floor(random() * (lines.length + 1));
        if (random() < 0.3 && lines.length > 0) {
          // Replace a line: its tokens are removed on purpose by a device that held them.
          const index = Math.min(at, lines.length - 1);
          for (const t of lines[index]?.match(TOKEN) ?? []) excused.add(t);
          lines[index] = token;
        } else lines.splice(at, 0, token);
        await d.vault.saveText(note.id, lines.join('\n'));
        steps.push(`${d.name} edit ${note.name} ${note.id.slice(-4)} +${token}`);
      }
    } else if (r < 0.46) {
      const item = pick([...notes, ...folders]);
      if (item !== undefined) {
        await d.vault.rename(item.id, `n${String((nameCount += 1))}`);
        steps.push(`${d.name} rename ${item.name}`);
      }
    } else if (r < 0.52) {
      const item = pick([...notes, ...folders]);
      if (item !== undefined) {
        await d.vault.move(item.id, parent());
        steps.push(`${d.name} move ${item.name}`);
      }
    } else if (r < 0.57) {
      const item = pick([...notes, ...folders]);
      if (item !== undefined) {
        for (const t of await tokensIn(d, item.id)) excused.add(t);
        await d.vault.delete(item.id);
        steps.push(`${d.name} delete ${item.name}`);
      }
    } else if (r < 0.6) {
      const entry = pick(d.vault.index.trashEntries());
      if (entry !== undefined) {
        await d.vault.restore(entry.item.id);
        steps.push(`${d.name} restore ${entry.item.name}`);
      }
    } else if (r < 0.62) {
      const entry = pick(d.vault.index.trashEntries());
      if (entry !== undefined) {
        for (const t of await tokensIn(d, entry.item.id)) excused.add(t);
        const before = new Set(
          [...d.vault.index.byId.values()].filter((i) => i.gone).map((i) => i.id),
        );
        await d.vault.deleteForever([entry.item.id]);
        for (const i of d.vault.index.byId.values())
          if (i.gone && !before.has(i.id)) deletedForever.add(i.id);
        steps.push(`${d.name} delete forever ${entry.item.name}`);
      }
    } else if (r < 0.69) {
      d.transport.online = !d.transport.online;
      steps.push(`${d.name} ${d.transport.online ? 'online' : 'offline'}`);
    } else if (r < 0.81) {
      await sync(`${d.name} catch up`, () => d.engine.catchUpNow());
      steps.push(`${d.name} catch up`);
    } else if (r < 0.95) {
      await sync(`${d.name} upload`, () => d.engine.pushNext());
      steps.push(`${d.name} upload one`);
    } else if (r < 0.965) {
      d.transport.crashNextPut = true;
      await sync(`${d.name} upload and crash`, () => d.engine.pushNext());
      d.transport.crashNextPut = false;
      // The page closed: it reopens, and the app catches up first when it starts (PLAN 6.3).
      await restart(d);
      await sync(`${d.name} catch up after the crash`, () => d.engine.catchUpNow());
      steps.push(`${d.name} upload, crash before the local commit, reopen`);
    } else if (r < 0.975) {
      await restart(d);
      steps.push(`${d.name} restart`);
    } else if (r < 0.985) {
      db.advance(31 * DAY);
      timeAdvanced = true;
      steps.push('the Trash time runs out');
    } else {
      d.offset = pick([-365 * DAY, 365 * DAY, 0]) ?? 0;
      steps.push(`${d.name} clock ${String(d.offset / DAY)} days`);
    }
  };

  try {
    for (let i = 0; i < options.steps; i += 1) {
      await step();
      if (options.watch !== undefined) steps.push(`    ${await where(options.watch)}`);
      options.onStep?.(steps.at(-1) ?? '');
    }

    // Settle: everyone online, sync until a round changes nothing (PLAN 8: a bounded number).
    for (const d of devices) d.transport.online = true;
    let settled = false;
    for (let round = 0; round < 30 && !settled; round += 1) {
      const writesBefore = db.writes;
      for (const d of devices) {
        await sync(`${d.name} settle catch up`, () => d.engine.catchUpNow());
        if (options.watch !== undefined)
          steps.push(`${d.name} settle catch up`, `    ${await where(options.watch)}`);
        for (let n = 0; n < 500; n += 1) {
          let more = false;
          await sync(`${d.name} settle upload`, async () => {
            more = await d.engine.pushNext();
          });
          if (!more) break;
          if (options.watch !== undefined)
            steps.push(`${d.name} settle upload`, `    ${await where(options.watch)}`);
        }
      }
      settled =
        db.writes === writesBefore && devices.every((d) => d.vault.dirtyItems().length === 0);
    }
    if (!settled) violations.push('did not settle within 30 rounds');

    // I1 and I4: nothing left to upload, and identical vaults.
    const states = await Promise.all(devices.map((d) => snapshot(d.vault)));
    for (const [i, d] of devices.entries()) {
      if (d.vault.dirtyItems().length > 0) violations.push(`I1: ${d.name} still has dirty items`);
      if (i > 0 && JSON.stringify(states[i]) !== JSON.stringify(states[0]))
        violations.push(`I4: ${d.name} differs from A:\n${diff(states[0] ?? [], states[i] ?? [])}`);
    }
    // I3: catching up again changes nothing.
    for (const [i, d] of devices.entries()) {
      await sync(`${d.name} I3 catch up`, () => d.engine.catchUpNow());
      if (JSON.stringify(await snapshot(d.vault)) !== JSON.stringify(states[i]))
        violations.push(`I3: a second catch-up changed ${d.name}`);
    }
    // I5 and I8: every token not removed on purpose is in a note outside the Trash.
    const first = devices[0];
    if (first !== undefined) {
      const liveTokens = new Set<string>();
      for (const note of live(first, 'note'))
        for (const t of ((await first.vault.readText(note.id)) ?? '').match(TOKEN) ?? [])
          liveTokens.add(t);
      const lost = [...written].filter((t) => !excused.has(t) && !liveTokens.has(t));
      if (lost.length > 0)
        violations.push(`I5/I8: text lost or left in the Trash: ${lost.join(' ')}`);
      // I9: without the Trash time running out, nothing is deleted forever but by a step.
      if (!timeAdvanced) {
        const purged = [...first.vault.index.byId.values()].filter(
          (i) => i.gone && !deletedForever.has(i.id),
        );
        if (purged.length > 0)
          violations.push(
            `I9: deleted forever without a step: ${purged.map((i) => i.id).join(' ')}`,
          );
      }
    }
  } finally {
    for (const d of devices) {
      d.engine.stop();
      d.vault.db.close();
    }
    crypto.getRandomValues = realGetRandomValues;
  }
  return {
    seed,
    steps,
    violations,
    stats: { writes: db.writes, items: db.items.size, tokens: written.size },
  };
}

/** What devices must agree on (I4): items, names, parents, texts, deletion states. */
async function snapshot(vault: Vault): Promise<string[]> {
  const out: string[] = [];
  for (const item of vault.index.byId.values()) {
    if (item.kind === 'settings') continue;
    // Deleted forever: only the fact counts; a device that never had the item knows no name.
    if (item.gone) {
      out.push(`${item.id}|gone`);
      continue;
    }
    const text = item.kind === 'note' && !item.gone ? ((await vault.readText(item.id)) ?? '') : '';
    out.push(
      [item.id, item.kind, item.name, item.parent, String(item.deleted), String(item.gone), text]
        .join('|')
        .replace(/\n/g, '\\n'),
    );
  }
  return out.sort();
}

/** The lines that differ between two snapshots, for the report. */
function diff(a: readonly string[], b: readonly string[]): string {
  const onlyA = a.filter((x) => !b.includes(x)).map((x) => `  A: ${x}`);
  const onlyB = b.filter((x) => !a.includes(x)).map((x) => `  other: ${x}`);
  return [...onlyA, ...onlyB].join('\n');
}
