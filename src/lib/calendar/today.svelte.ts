/**
 * Today's date on this device, for the calendar's highlight and the week chip (PLAN 4.8). It moves
 * to the new day at local midnight and is read again whenever the window regains focus or becomes
 * visible, since a timer does not run while the computer sleeps.
 *
 * "Today" is the local calendar date, read from a local-time `Date`; everything computed from it
 * goes through `weeks.ts`, which works in UTC.
 *
 * Talks to: `config.ts`, `clock.ts`, `weeks.ts` (types); the window's `focus` and the document's
 * `visibilitychange` events.
 */

import { MIDNIGHT_MARGIN_MS } from '../config.ts';
import { localDate, msToMidnight } from './clock.ts';
import type { CalendarDate } from './weeks.ts';

/** Today's date, kept current while `start` runs. */
export class Today {
  /** The local date. Replaced only when the day changes. */
  current: CalendarDate = $state(localDate());

  /** Reads the date again; replaces `current` only when the day changed. */
  refresh(): void {
    const now = localDate();
    const was = this.current;
    if (now.year !== was.year || now.month !== was.month || now.day !== was.day) {
      this.current = now;
    }
  }

  /**
   * Keeps the date current: a timer at each local midnight, and a fresh read on focus and when the
   * page becomes visible.
   *
   * @param win - The window whose events to follow.
   * @returns A function that stops it.
   */
  start(win: Window): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = (): void => {
      clearTimeout(timer);
      timer = setTimeout(update, msToMidnight() + MIDNIGHT_MARGIN_MS);
    };
    const update = (): void => {
      this.refresh();
      // Rescheduled every time: a timer that waited through sleep is late or early.
      schedule();
    };
    const onVisibility = (): void => {
      if (win.document.visibilityState === 'visible') update();
    };
    win.addEventListener('focus', update);
    win.document.addEventListener('visibilitychange', onVisibility);
    update();
    return () => {
      clearTimeout(timer);
      win.removeEventListener('focus', update);
      win.document.removeEventListener('visibilitychange', onVisibility);
    };
  }
}
