/**
 * Emptying the Trash automatically (PLAN 4.3, 6.3, "Purging the Trash"): which Trash entries are
 * past the "Keep items in the Trash for" setting.
 *
 * With sync on, an item's time in the Trash runs from the database time (`ts`) of its current
 * revision, which is the upload that put it in the Trash or a later one, to the cursor, the latest
 * database time this device has seen. Both are the database's own times, so a wrong device clock
 * can neither purge early nor keep an item for ever (I9). A deletion not uploaded yet has no
 * database time and is never purged. With sync off, `deletedAt` and the device clock are used.
 *
 * Owns: the choice for a synced vault. Deleting forever, with the contents of a folder first, is
 * `Vault.deleteForever`, and the tombstones then upload as ordinary queued changes. The rule for a
 * vault without sync is `Vault.purgeExpired`.
 *
 * Talks to: `vault/tree.ts`.
 */

import type { VaultIndex } from '../vault/tree.ts';

/** Milliseconds in a day. */
export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The Trash entries past their time by the database's clock (sync on).
 *
 * @param index - The vault.
 * @param cursor - The latest database time this device has seen, in ms.
 * @param days - The "Keep items in the Trash for" setting (PLAN 4.13).
 * @returns Ids of the entries to delete forever; a folder takes its contents with it.
 */
export function expiredBySync(index: VaultIndex, cursor: number, days: number): string[] {
  const limit = days * DAY_MS;
  return index
    .trashEntries()
    .map((e) => e.item)
    .filter((item) => {
      // The deletion must have reached the database: clean, or dirty only with later changes.
      const uploaded = item.rev > 0 && (!item.dirty || item.base?.deleted === true);
      return uploaded && item.ts !== null && cursor - item.ts >= limit;
    })
    .map((item) => item.id);
}
