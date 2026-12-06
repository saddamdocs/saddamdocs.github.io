/**
 * "Install as an app" in Settings → About (PLAN 4.16): keeps the browser's `beforeinstallprompt`
 * event so a button can show the install prompt later, and notes when the app runs installed.
 *
 * Brave's own menu ("Install Tamanduá") always works; the button is only shown when the browser
 * fired the event, which Chromium does only while the app is installable and not installed.
 *
 * Talks to: the window's install events; read by `ui/SettingsDialog.svelte`. Started in `main.ts`,
 * before the app mounts, because the event can fire early.
 */

/** Chromium's `beforeinstallprompt` event, which the DOM types do not declare. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** What the About section shows. */
export const install = $state({
  /** The browser offered an install prompt that has not been used yet. */
  available: false,
  /** The app runs in its own window (installed), or was installed during this visit. */
  installed: false,
});

let deferred: InstallPromptEvent | null = null;

/**
 * Starts listening for the install events.
 *
 * @param win - The window; a test passes its own.
 */
export function watchInstall(win: Window = window): void {
  install.installed = win.matchMedia('(display-mode: standalone)').matches;
  win.addEventListener('beforeinstallprompt', (event) => {
    // Kept for the button; without preventDefault Chromium may show its own bar at once.
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    install.available = true;
  });
  win.addEventListener('appinstalled', () => {
    deferred = null;
    install.available = false;
    install.installed = true;
  });
}

/**
 * Shows the browser's install prompt (the button's click; Chromium requires a user gesture).
 *
 * @returns What the user chose, or `unavailable` when there is no prompt to show.
 */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferred;
  if (event === null) return 'unavailable';
  // A prompt can be shown once; the browser fires a new event if it may be offered again.
  deferred = null;
  install.available = false;
  await event.prompt();
  return (await event.userChoice).outcome;
}
