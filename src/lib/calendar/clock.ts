/**
 * The local clock, for the calendar (PLAN 4.8): today's date in this device's time zone, and the
 * time left until the next local midnight. The only place the calendar reads local time; the date
 * arithmetic itself is in `weeks.ts`, in UTC.
 *
 * Talks to: `weeks.ts` (types).
 */

import type { CalendarDate } from './weeks.ts';

/**
 * The local date of a moment.
 *
 * @param now - The moment; now by default.
 * @returns Its year, month (1 to 12) and day in this device's time zone.
 */
export function localDate(now: Date = new Date()): CalendarDate {
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

/**
 * How long until the next local midnight.
 *
 * @param now - The moment; now by default.
 * @returns Milliseconds, at least 1. A day with a daylight-saving change is 23 or 25 hours long,
 *   and the local-time `Date` accounts for it.
 */
export function msToMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1, next.getTime() - now.getTime());
}
