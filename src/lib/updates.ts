/**
 * Offline shell and updates (PLAN 4.16): registers the service worker that vite-plugin-pwa
 * generates, reports when a new version is waiting, and checks for one every hour.
 *
 * The app never reloads by itself. A waiting version is announced through `onNeedRefresh`; the UI
 * shows "A new version is ready" with "Reload", which runs `reloadForUpdate`: save every note,
 * tell the waiting worker to take over (its takeover reloads the page), and reload anyway if that
 * has not happened after `UPDATE_RELOAD_FALLBACK_MS`. The fallback covers a page the worker does
 * not control, such as one opened with Ctrl+F5, where a takeover is never announced (M10e gate:
 * Reload did nothing). Each step is written to the diagnostic log.
 *
 * Talks to: the service worker (through `virtual:pwa-register`, which wraps workbox-window),
 * `config.ts` for the intervals, `store/log.ts`.
 */

import { registerSW } from 'virtual:pwa-register';
import {
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_RELOAD_FALLBACK_MS,
  UPDATE_SAVE_WAIT_MS,
} from './config.ts';
import type { VaultDb } from './store/db.ts';
import { logEvent } from './store/log.ts';

/** Callbacks the UI provides to hear about the service worker. */
export interface UpdateHandlers {
  /** A new version is installed and waiting; show the reload prompt. */
  onNeedRefresh: () => void;
  /** The first install finished: the app now opens offline. */
  onOfflineReady: () => void;
  /** Registration failed: the app works, but not offline. */
  onError: (error: unknown) => void;
}

/**
 * Registers the service worker and starts the hourly update check.
 *
 * @param handlers - Callbacks for the UI.
 * @returns A function that activates the waiting version and reloads the page. Call it only after
 *   the user chose "Reload", and only after everything is saved (`App.svelte` passes the save).
 */
export function startUpdates(handlers: UpdateHandlers): () => Promise<void> {
  return registerSW({
    immediate: true,
    onNeedRefresh: handlers.onNeedRefresh,
    onOfflineReady: handlers.onOfflineReady,
    onRegisterError: handlers.onError,
    onRegisteredSW(_url, registration) {
      if (registration === undefined) return;
      // PLAN 4.16: check at start (registration itself does that) and every hour.
      setInterval(() => {
        if (!navigator.onLine) return; // Nothing to fetch; the next tick or start-up will check.
        registration.update().catch((error: unknown) => {
          // A failed check changes nothing on the device; it is retried at the next interval.
          console.warn('Tamanduá: update check failed', error);
        });
      }, UPDATE_CHECK_INTERVAL_MS);
    },
  });
}

/** What `reloadForUpdate` needs from the app. */
export interface ReloadSteps {
  /** Saves every open note; resolves when all are saved or have failed. */
  readonly save: () => Promise<void>;
  /** Tells the waiting worker to take over: the function `startUpdates` returned. */
  readonly activate: () => Promise<void>;
  /** The vault's database, for the diagnostic log; null before a vault is open. */
  readonly db: VaultDb | null;
  /** Saving took longer than `UPDATE_SAVE_WAIT_MS`: the page is left as it is. */
  readonly onSaveSlow: () => void;
  /** Reloads the page; `location.reload` outside tests. */
  readonly reload?: () => void;
}

/**
 * "Reload" on "A new version is ready" (PLAN 4.16): saves everything, lets the new version take
 * over, and reloads the page if the takeover has not done so in time.
 *
 * @param steps - The app's save, the worker's activation, the log and the slow-save notice.
 * @returns Resolves once the reload is under way, or once saving was found slow.
 */
export async function reloadForUpdate(steps: ReloadSteps): Promise<void> {
  const reload = steps.reload ?? ((): void => location.reload());
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<'slow'>((resolve) => {
    timer = setTimeout(() => resolve('slow'), UPDATE_SAVE_WAIT_MS);
  });
  const saved = await Promise.race([steps.save().then(() => 'saved' as const), slow]);
  clearTimeout(timer);
  if (saved === 'slow') {
    void logEvent(steps.db, 'warn', 'update-save-slow');
    steps.onSaveSlow();
    return;
  }
  const controlled =
    typeof navigator !== 'undefined' && navigator.serviceWorker?.controller != null;
  void logEvent(steps.db, 'info', 'update-activate', controlled ? 'controlled' : 'not controlled');
  setTimeout(() => {
    void logEvent(steps.db, 'warn', 'update-reload-fallback');
    reload();
  }, UPDATE_RELOAD_FALLBACK_MS);
  await steps.activate().catch((error: unknown) => {
    void logEvent(steps.db, 'warn', 'update-activate-failed', String(error));
  });
}
