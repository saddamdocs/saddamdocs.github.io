/**
 * "Reset app files" in Settings → About (PLAN 4.16): the way out if an update ever breaks the app.
 * Saves everything, removes the service worker and this channel's caches, and reloads the app from
 * the network. The vault in IndexedDB is not touched.
 *
 * Only caches whose names start with the channel's prefix are deleted (PLAN 5.9 rule 6); the
 * service worker registrations are those of this origin, which serves nothing but Tamanduá.
 *
 * Talks to: `navigator.serviceWorker`, the Cache Storage, `channel.ts`, `store/log.ts`.
 */

import { storageName } from '../channel.ts';
import type { VaultDb } from '../store/db.ts';
import { logEvent } from '../store/log.ts';

/**
 * Removes the app's files from this browser and reloads from the network.
 *
 * @param save - Saves every open note first.
 * @param db - For the log entry.
 * @param reload - Reloads the page; a test passes its own.
 * @returns Resolves just before the reload.
 * @throws When the browser refuses to remove a registration or a cache; nothing is reloaded then.
 */
export async function resetAppFiles(
  save: () => Promise<void>,
  db: VaultDb | null,
  reload: () => void = () => location.reload(),
): Promise<void> {
  await save();
  const registrations =
    'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistrations() : [];
  await Promise.all(registrations.map((r) => r.unregister()));
  const prefix = storageName();
  const names = (await caches.keys()).filter((name) => name.startsWith(prefix));
  await Promise.all(names.map((name) => caches.delete(name)));
  await logEvent(
    db,
    'info',
    'app-files-reset',
    `${String(registrations.length)} workers, ${String(names.length)} caches`,
  );
  reload();
}
