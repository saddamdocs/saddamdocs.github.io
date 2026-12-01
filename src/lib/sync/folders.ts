/**
 * A folder's deletion against changes inside it (PLAN 6.3, rules F1 to F3, and F4 added at M3b), the tree repair after
 * pulling (cycles), and the upload order around deleted folders (PLAN 5.8). Deleting a folder
 * marks only the folder, so the merge table alone cannot see a change another device made inside
 * it; these rules can.
 *
 * In every rule, "an item inside" a folder is any note, file or folder below it, at any depth,
 * that is not marked deleted itself and not deleted forever.
 *
 * Owns: pure decisions over a `VaultIndex`. `sync/engine.ts` runs them after each catch-up and
 * applies the result through `vault/operations.ts`.
 *
 * Talks to: `vault/tree.ts`.
 */

import type { ItemRecord } from '../store/schema.ts';
import type { VaultIndex } from '../vault/tree.ts';

/** The items inside a folder (PLAN 6.3): below it at any depth, not marked deleted themselves. */
function inside(index: VaultIndex, folderId: string): ItemRecord[] {
  return index.descendantsDeepestFirst(folderId).filter((d) => !d.deleted && !d.gone);
}

/** Whether a folder's deletion has reached the database (it has a database time for it). */
function deletionUploaded(folder: ItemRecord): boolean {
  return folder.rev > 0 && (!folder.dirty || folder.base?.deleted === true);
}

/**
 * The deleted folders between an item and one of its ancestors, that ancestor included.
 *
 * @param index - The vault.
 * @param itemId - The changed item.
 * @param upTo - The folder to stop at.
 * @returns Ids of the folders marked deleted on that path.
 */
function deletedBetween(index: VaultIndex, itemId: string, upTo: string): string[] {
  const result: string[] = [];
  for (const ancestor of index.ancestors(itemId)) {
    if (ancestor.deleted) result.push(ancestor.id);
    if (ancestor.id === upTo) break;
  }
  return result;
}

/**
 * Rule F1: a folder's deletion arrived from the database while this device has changes inside it
 * that are not uploaded yet (an edit, a new item, an item moved in). The folder comes back, with
 * every deleted folder between it and the changed item.
 *
 * @param index - The vault after the catch-up's records were applied.
 * @param arrived - Folders whose deletion this catch-up brought.
 * @returns Folders to bring back out of the Trash.
 */
export function f1Restores(index: VaultIndex, arrived: Iterable<string>): Set<string> {
  const restore = new Set<string>();
  for (const id of arrived) {
    const folder = index.get(id);
    if (folder === undefined || folder.gone || folder.kind !== 'folder' || !folder.deleted)
      continue;
    for (const item of inside(index, id)) {
      if (item.dirty) for (const f of deletedBetween(index, item.id, id)) restore.add(f);
    }
  }
  return restore;
}

/**
 * Rule F2: this device deleted a folder, to the Trash or forever, and has not uploaded that yet,
 * and a catch-up brought a newer revision of an item inside it, or a new item inside it. The
 * deletion is cancelled on this device and never uploaded.
 *
 * @param index - The vault after the catch-up's records were applied.
 * @param arrived - Items whose records this catch-up applied.
 * @returns Each folder whose deletion is cancelled, with the item that kept it (for the snackbar).
 */
export function f2Cancels(index: VaultIndex, arrived: Iterable<string>): Map<string, string> {
  const cancel = new Map<string, string>();
  for (const id of arrived) {
    const item = index.get(id);
    if (item === undefined || item.gone || item.deleted) continue;
    // Follow the stored parents, not the tree's: a folder this device deleted forever (a local
    // tombstone not uploaded yet) is no longer in the tree, but its deletion must be cancelled too.
    let parent = item.parent;
    for (let steps = 0; parent !== '' && steps <= index.byId.size; steps += 1) {
      const folder = index.get(parent);
      if (folder === undefined || folder.kind !== 'folder') break;
      const pending =
        folder.dirty && (folder.gone || (folder.deleted && folder.base?.deleted !== true));
      if (pending && !cancel.has(folder.id)) cancel.set(folder.id, id);
      parent = folder.parent;
    }
  }
  return cancel;
}

/**
 * Rule F3: a deleted folder holds an item whose database time is later than the latest database
 * time the deleting device had seen when its deletion went up (`deletionSeen`; for an older
 * deletion, the deletion's own time). The deleting device had not seen that change, so the folder
 * comes back. Every device compares the same two database times, so they agree.
 *
 * @param index - The vault after a catch-up.
 * @returns Folders to bring back out of the Trash.
 */
export function f3Restores(index: VaultIndex): Set<string> {
  const restore = new Set<string>();
  for (const folder of index.byId.values()) {
    if (folder.kind !== 'folder' || folder.gone || !folder.deleted) continue;
    if (!deletionUploaded(folder) || folder.ts === null) continue;
    // What the deleting device had seen; for a deletion made before M3c, the deletion's own time.
    const seen = folder.deletionSeen ?? folder.ts;
    if (inside(index, folder.id).some((i) => i.ts !== null && i.ts > seen)) restore.add(folder.id);
  }
  return restore;
}

/**
 * Rule F4 (asked, 1 December 2026): this device deleted a folder, to the Trash or forever, and
 * that deletion reached the database, and a catch-up then brings a new item inside it, or a newer
 * revision of one. The
 * change was made before the deletion reached the database (F3 covers the later ones) and this
 * device had not seen it when it deleted, so the folder comes back, with every deleted folder
 * between it and the item, as in F1. Only the deleting device can know what it had seen; the
 * restore then reaches the others as an ordinary change.
 *
 * @param index - The vault after the catch-up's records were applied.
 * @param arrived - Items whose records this catch-up applied.
 * @returns Folders to bring back out of the Trash.
 */
export function f4Restores(index: VaultIndex, arrived: Iterable<string>): Set<string> {
  const restore = new Set<string>();
  for (const id of arrived) {
    const item = index.get(id);
    if (item === undefined || item.gone || item.deleted) continue;
    // Follow the stored parents: a folder this device deleted forever is no longer in the tree.
    const chain: ItemRecord[] = [];
    let parent = item.parent;
    for (let steps = 0; parent !== '' && steps <= index.byId.size; steps += 1) {
      const folder = index.get(parent);
      if (folder === undefined || folder.kind !== 'folder') break;
      if (folder.deleted || folder.gone) chain.push(folder);
      if ((folder.deleted || folder.gone) && folder.deletedHere === true)
        for (const f of chain) restore.add(f.id);
      parent = folder.parent;
    }
  }
  return restore;
}

/**
 * The tree repair for cycles (PLAN 6.3): when following parents loops, the item with the smallest
 * id in the loop moves to the root. Every device picks the same item, so they agree.
 *
 * @param index - The vault.
 * @returns Ids of items to move to the root.
 */
export function cycleBreaks(index: VaultIndex): string[] {
  const breaks = new Set<string>();
  const settled = new Set<string>();
  for (const start of index.byId.values()) {
    if (start.gone || settled.has(start.id)) continue;
    const path: string[] = [];
    const onPath = new Map<string, number>();
    let current: ItemRecord | undefined = start;
    while (current !== undefined && !current.gone && !settled.has(current.id)) {
      if (onPath.has(current.id)) {
        const loop = path.slice(onPath.get(current.id));
        breaks.add(loop.reduce((a, b) => (b < a ? b : a)));
        break;
      }
      onPath.set(current.id, path.length);
      path.push(current.id);
      current = current.parent === '' ? undefined : index.get(current.parent);
    }
    for (const id of path) settled.add(id);
  }
  return [...breaks].sort();
}

/**
 * The upload order around deleted folders (PLAN 5.8, 6.3): a folder's deletion, to the Trash or
 * forever, never uploads while this device still has changes to upload for items inside it, so
 * the contents always reach the database first (F3 relies on it, and a purge sends the contents'
 * tombstones before the folder's).
 *
 * @param index - The vault.
 * @param folder - A dirty folder.
 * @param pending - Whether a dirty item will upload (items held back, such as notes too large to
 *   sync, must not hold the folder back for ever).
 * @returns True when the folder's upload must wait.
 */
export function folderMustWait(
  index: VaultIndex,
  folder: ItemRecord,
  pending: (item: ItemRecord) => boolean,
): boolean {
  if (folder.kind !== 'folder' || !folder.deleted) return false;
  if (!folder.gone && folder.base?.deleted === true) return false;
  for (const item of index.byId.values()) {
    if (item.id === folder.id || !item.dirty || !pending(item)) continue;
    // Walk the stored parents, tombstones included: a purge makes everything inside gone.
    let parent = item.parent;
    for (let steps = 0; parent !== '' && steps <= index.byId.size; steps += 1) {
      if (parent === folder.id) return true;
      parent = index.get(parent)?.parent ?? '';
    }
  }
  return false;
}
