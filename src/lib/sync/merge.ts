/**
 * The merge rules of PLAN 6.3 ("Merge rules"), as pure functions: what one item becomes when a
 * record from the database (theirs) meets changes on this device that are not uploaded yet (ours).
 * Every rule compares three versions, the base (the last revision both sides had), ours and
 * theirs; no rule compares clocks.
 *
 * Owns: the text merge (line-based diff3, with a conflict copy when lines overlap), the per-field
 * rule for name and parent, unknown metadata fields, the settings item's per-key merge, the deleted
 * mark, and what a tombstone ("deleted forever") does to a local item. Nothing here reads or
 * writes storage; `sync/engine.ts` applies the outcome through `vault/operations.ts`.
 *
 * Talks to: `node-diff3` for the line merge; `vault/names.ts` for the conflict copy's name.
 */

import { diff3Merge } from 'node-diff3';
import type { ItemKind, ItemMeta } from '../store/schema.ts';
import { MAX_NAME_LENGTH, fixName } from '../vault/names.ts';

/** One side of a merge: an item's metadata and, for notes and settings, its text. */
export interface MergeSide {
  readonly meta: ItemMeta;
  /** The text of a note or of the settings item; null for folders and files. */
  readonly text: string | null;
}

/** What a merge needs to know about one item. */
export interface MergeInput {
  readonly kind: ItemKind;
  /** The metadata as of the local `rev`; null when unknown (then theirs wins every clash). */
  readonly baseMeta: ItemMeta | null;
  /** The text as of the local `rev`; null when the text has not changed here since then. */
  readonly baseText: string | null;
  /** This device's version. */
  readonly ours: MergeSide;
  /**
   * True when this device deleted the item forever and has not uploaded that yet (a local
   * tombstone). Its text is gone, so `ours.text` is ignored.
   */
  readonly oursGone: boolean;
  /** The record from the database. */
  readonly theirs: MergeSide;
}

/** The result of a merge. */
export interface MergeOutcome {
  /**
   * `keep`: the item lives on with `meta` and `text`. `gone`: it stays deleted forever (both
   * sides deleted it, or this device deleted it forever and the other side changed nothing).
   */
  readonly result: 'keep' | 'gone';
  readonly meta: ItemMeta;
  readonly text: string | null;
  /**
   * Set when the two texts changed the same lines (PLAN 6.3, "Text"): the note keeps ours and a
   * conflict copy beside it holds theirs.
   */
  readonly conflictText: string | null;
}

/**
 * Merges two edits of one text against their common ancestor (PLAN 6.3, "Text"): if one side did
 * not change it, the other side wins; otherwise a line-based diff3 runs, and overlapping changes
 * are a conflict, in which case ours is kept and the caller makes a copy of theirs.
 *
 * @param base - The text both sides started from.
 * @param ours - This device's text.
 * @param theirs - The database's text.
 * @returns The merged text, and whether the changes overlapped.
 */
export function mergeText(
  base: string,
  ours: string,
  theirs: string,
): { readonly text: string; readonly conflict: boolean } {
  if (ours === base || ours === theirs) return { text: theirs, conflict: false };
  if (theirs === base) return { text: ours, conflict: false };
  // Lines, not words: node-diff3 splits a string on white space by default, so pass arrays.
  const regions = diff3Merge(ours.split('\n'), base.split('\n'), theirs.split('\n'));
  const lines: string[] = [];
  for (const region of regions) {
    if (region.conflict !== undefined) return { text: ours, conflict: true };
    lines.push(...region.ok);
  }
  return { text: lines.join('\n'), conflict: false };
}

/**
 * The per-field rule for name and parent (PLAN 6.3): if only one side changed the field, that
 * side wins; if both changed it differently, theirs wins, because the database's version is the
 * same on every device.
 *
 * @param base - The field as of the base, or undefined when the base is unknown.
 * @param ours - This device's value.
 * @param theirs - The database's value.
 * @returns The merged value.
 */
export function mergeField<T>(base: T | undefined, ours: T, theirs: T): T {
  if (base !== undefined && theirs === base) return ours;
  return theirs;
}

/**
 * The settings item's text (PLAN 6.3, "Settings"): the JSON is merged per key with the rule of
 * `mergeField`, comparing values as JSON. A text that does not parse counts as an empty object.
 *
 * @param base - The JSON both sides started from.
 * @param ours - This device's JSON.
 * @param theirs - The database's JSON.
 * @returns The merged JSON.
 */
export function mergeSettings(base: string, ours: string, theirs: string): string {
  if (ours === base || ours === theirs) return theirs;
  if (theirs === base) return ours;
  const b = parseObject(base);
  const o = parseObject(ours);
  const t = parseObject(theirs);
  const merged: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(o), ...Object.keys(t)])) {
    // A key missing from the base is a known value here ("not set"), unlike an unknown base.
    const [bv, ov, tv] = [json(b[key]), json(o[key]), json(t[key])];
    const value = tv === bv ? ov : tv;
    if (value !== undefined) merged[key] = JSON.parse(value) as unknown;
  }
  return JSON.stringify(merged);
}

/** Parses a JSON object, or gives an empty object. */
function parseObject(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    // A damaged settings text merges as empty: the other side's keys win (PLAN 6.3).
    return {};
  }
}

/** A value as JSON, so that equal objects compare equal; undefined stays undefined. */
function json(value: unknown): string | undefined {
  return value === undefined ? undefined : JSON.stringify(value);
}

/**
 * Whether a side changed the item's text, name or parent since the base (PLAN 6.3).
 *
 * @param base - The base metadata; null when unknown, which counts as changed.
 * @param baseText - The base text, or null for items without text.
 * @param side - The side to test.
 */
function changedContent(base: ItemMeta | null, baseText: string | null, side: MergeSide): boolean {
  if (base === null) return true;
  if (side.meta.name !== base.name || side.meta.parent !== base.parent) return true;
  return side.text !== null && baseText !== null && side.text !== baseText;
}

/**
 * Merges one item (PLAN 6.3, the whole merge table except tombstones, which `tombstoneAction`
 * decides): text, name and parent, unknown metadata fields, the settings item, and the deleted
 * mark, including a local "deleted forever" not uploaded yet.
 *
 * @param input - Base, ours and theirs.
 * @returns What the item becomes.
 */
export function mergeItem(input: MergeInput): MergeOutcome {
  const { kind, baseMeta, ours, theirs } = input;

  if (input.oursGone) {
    // This device deleted the item forever and has not uploaded it; its text is gone with it, so
    // only the metadata can tell what the other side did. A newer live revision (a restore or a
    // change this device had not seen, I8) or a rename or move wins and the item comes back as the
    // database has it. Only when the other side also has it in the Trash, unmoved, does it stay gone.
    const keep =
      baseMeta === null ||
      !theirs.meta.deleted ||
      theirs.meta.name !== baseMeta.name ||
      theirs.meta.parent !== baseMeta.parent;
    return keep
      ? { result: 'keep', meta: theirs.meta, text: theirs.text, conflictText: null }
      : { result: 'gone', meta: theirs.meta, text: null, conflictText: null };
  }

  // PLAN 5.3: `baseText` is kept only once the text changed here; null means ours is the base.
  const baseText = ours.text === null ? null : (input.baseText ?? ours.text);
  const oursChanged = changedContent(baseMeta, baseText, ours);
  const theirsChanged = changedContent(baseMeta, baseText, theirs);

  // Text.
  let text: string | null;
  let conflictText: string | null = null;
  if (ours.text !== null && theirs.text !== null && baseText !== null) {
    if (kind === 'settings') text = mergeSettings(baseText, ours.text, theirs.text);
    else {
      const merged = mergeText(baseText, ours.text, theirs.text);
      text = merged.text;
      if (merged.conflict) conflictText = theirs.text;
    }
  } else text = theirs.text ?? ours.text;

  // The deleted mark: X is the side that has it set, Y the side that does not. A deletion made by X
  // stands unless Y changed the text, name or parent (the change wins, I8); a restore made by Y
  // always stands. Equal marks need no rule.
  let deleted: boolean;
  if (ours.meta.deleted === theirs.meta.deleted) deleted = ours.meta.deleted;
  else {
    const xIsOurs = ours.meta.deleted;
    const xDeletedIt = baseMeta === null || !baseMeta.deleted;
    const yChangedContent = xIsOurs ? theirsChanged : oursChanged;
    deleted = xDeletedIt && !yChangedContent;
  }
  const deletedFrom = deleted ? (ours.meta.deleted ? ours.meta : theirs.meta) : null;

  // Display fields follow the side changed last by its own device's clock; they decide nothing.
  const newer = ours.meta.updated > theirs.meta.updated ? ours.meta : theirs.meta;
  const meta: ItemMeta = {
    name: mergeField(baseMeta?.name, ours.meta.name, theirs.meta.name),
    parent: mergeField(baseMeta?.parent, ours.meta.parent, theirs.meta.parent),
    created: theirs.meta.created,
    updated: newer.updated,
    device: newer.device,
    deleted,
    deletedAt: deletedFrom?.deletedAt ?? null,
    deletionSeen: deletedFrom?.deletionSeen ?? null,
    mime: theirs.meta.mime ?? ours.meta.mime,
    sha256: theirs.meta.sha256 ?? ours.meta.sha256,
    // Unknown fields: the union, theirs winning a clash (PLAN 6.3).
    extra: { ...ours.meta.extra, ...theirs.meta.extra },
  };
  return { result: 'keep', meta, text, conflictText };
}

/** What a tombstone that opens does to the local item (PLAN 6.3, "Deleted forever"). */
export type TombstoneAction =
  /** The local edit wins: the item uploads again as a live item, with its blob if a file. */
  | 'revive'
  /** The item was outside the Trash here and unchanged: it only moves to the Trash, uploaded. */
  | 'trash'
  /** In the Trash here, absent, or a file without bytes: deleted forever here too. */
  | 'delete';

/** What `tombstoneAction` needs to know about the local item. */
export interface TombstoneLocal {
  readonly kind: ItemKind;
  /** The local item is already a tombstone. */
  readonly gone: boolean;
  /** Text, name or parent changed here and not uploaded yet. */
  readonly edited: boolean;
  /** Marked deleted itself or inside a deleted folder (PLAN 4.3). */
  readonly inTrash: boolean;
  /** For files: this device has the bytes. */
  readonly hasBytes: boolean;
}

/**
 * Decides what a tombstone from the database does here (PLAN 6.3, "Deleted forever"; I2: nothing
 * the database says ever deletes a note that is outside the Trash on this device).
 *
 * @param local - The local item, or undefined when this device does not have it.
 * @returns The action.
 */
export function tombstoneAction(local: TombstoneLocal | undefined): TombstoneAction {
  if (local === undefined || local.gone) return 'delete';
  // A file whose bytes never arrived cannot be uploaded again or restored: it is simply removed.
  if (local.kind === 'file' && !local.hasBytes) return 'delete';
  if (local.edited) return 'revive';
  if (!local.inTrash) return 'trash';
  return 'delete';
}

/**
 * The name of a conflict copy (PLAN 4.5, 6.3): `<name> (conflict YYYY-MM-DD HHmm, <device>)`, with
 * `<name>` shortened so the whole stays within the 200-character limit, and the device name made
 * valid as part of a file name.
 *
 * @param name - The note's name.
 * @param when - The local time of the merge.
 * @param device - The name of the device whose version the copy holds.
 * @returns The copy's name, before the ` (2)` rule for clashes.
 */
export function conflictName(name: string, when: Date, device: string): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const stamp = `${String(when.getFullYear())}-${pad(when.getMonth() + 1)}-${pad(when.getDate())} ${pad(when.getHours())}${pad(when.getMinutes())}`;
  const who = fixName(device.trim() === '' ? 'other device' : device, 'note').slice(0, 60);
  const suffix = ` (conflict ${stamp}, ${who})`;
  // Leave room for a later " (2)" from the clash rule.
  const room = Math.max(1, MAX_NAME_LENGTH - suffix.length - 4);
  return fixName(`${[...name].slice(0, room).join('').trimEnd()}${suffix}`, 'note');
}
