/**
 * The date logic of the calendar (PLAN 4.8): ISO 8601 week numbers, the week rows of a month, and a
 * year's facts. Pure functions on year, month and day numbers, with no date library.
 *
 * The arithmetic works on day numbers counted in UTC (`Date` set through `setUTCFullYear`), never on
 * local-time `Date` objects, so neither the time zone nor daylight saving can shift a day. Months are
 * 1 to 12; weekdays are ISO: 1 is Monday and 7 is Sunday. `setUTCFullYear` is used instead of
 * `Date.UTC` because `Date.UTC` reads the years 0 to 99 as 1900 to 1999.
 *
 * Talks to: nothing.
 */

/** Milliseconds in a day: a UTC day has no daylight saving. */
const DAY_MS = 86_400_000;

/** A day of the calendar. */
export interface CalendarDate {
  readonly year: number;
  /** 1 to 12. */
  readonly month: number;
  /** 1 to 31. */
  readonly day: number;
}

/** A day's ISO week. */
export interface IsoWeek {
  /** The ISO week-numbering year, which differs from the calendar year at its edges. */
  readonly year: number;
  /** 1 to 53. */
  readonly week: number;
  /** 1 (Monday) to 7 (Sunday). */
  readonly weekday: number;
}

/** One day in a month's table. */
export interface RowDay extends CalendarDate {
  /** False for the days of the neighbouring months that fill the first and last rows. */
  readonly inMonth: boolean;
}

/** One row of a month's table: an ISO week that overlaps the month. */
export interface WeekRow {
  /** The week's ISO year, which may be the neighbouring year (January's week 53). */
  readonly year: number;
  readonly week: number;
  /** Monday to Sunday. */
  readonly days: readonly RowDay[];
}

/** What the calendar's footer says about a year. */
export interface YearFacts {
  readonly leap: boolean;
  /** 52 or 53. */
  readonly weeks: number;
  /** The weekday of 1 January, 1 (Monday) to 7 (Sunday). */
  readonly firstWeekday: number;
  /** The weekday of 31 December. */
  readonly lastWeekday: number;
}

/**
 * The day number of a date: days since 1 January 1970, in UTC. A day past the month's end rolls
 * into the next month, and day 0 is the previous month's last day.
 */
function dayNumber(year: number, month: number, day: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return Math.round(date.getTime() / DAY_MS);
}

/** The date of a day number. */
function dateOf(n: number): CalendarDate {
  const date = new Date(n * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** The ISO weekday of a day number: 1 (Monday) to 7 (Sunday). */
function weekdayOf(n: number): number {
  // Day 0, 1 January 1970, was a Thursday.
  return ((((n + 3) % 7) + 7) % 7) + 1;
}

/** The ISO week of a day number. */
function weekOf(n: number): IsoWeek {
  const weekday = weekdayOf(n);
  // A week belongs to the year of its Thursday; week 1 holds that year's first Thursday.
  const thursday = n + 4 - weekday;
  const year = dateOf(thursday).year;
  const week = Math.floor((thursday - dayNumber(year, 1, 1)) / 7) + 1;
  return { year, week, weekday };
}

/**
 * Tells whether a year is a leap year in the Gregorian calendar.
 *
 * @param year - The year.
 * @returns True when February has 29 days.
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * The ISO 8601 week of a day (PLAN 4.8).
 *
 * @param year - The calendar year.
 * @param month - 1 to 12.
 * @param day - 1 to 31.
 * @returns Its ISO year, week and weekday: 2025-12-29 is 2026-W01, a Monday.
 */
export function isoWeek(year: number, month: number, day: number): IsoWeek {
  return weekOf(dayNumber(year, month, day));
}

/**
 * How many ISO weeks a year has (PLAN 4.8).
 *
 * @param year - The ISO year.
 * @returns 53 when the year starts on a Thursday, or is a leap year that starts on a Wednesday;
 *   otherwise 52.
 */
export function weeksInIsoYear(year: number): number {
  // 28 December is always in the year's last week.
  return isoWeek(year, 12, 28).week;
}

/**
 * The rows of a month's table (PLAN 4.8): one per ISO week that overlaps the month, Monday to
 * Sunday, with the neighbouring months' days marked. Four to six rows.
 *
 * @param year - The calendar year.
 * @param month - 1 to 12.
 * @returns The rows, top to bottom.
 */
export function monthRows(year: number, month: number): WeekRow[] {
  const first = dayNumber(year, month, 1);
  const last = dayNumber(year, month + 1, 0);
  const rows: WeekRow[] = [];
  for (let monday = first - weekdayOf(first) + 1; monday <= last; monday += 7) {
    const { year: weekYear, week } = weekOf(monday);
    const days = Array.from({ length: 7 }, (_x, i): RowDay => {
      const n = monday + i;
      return { ...dateOf(n), inMonth: n >= first && n <= last };
    });
    rows.push({ year: weekYear, week, days });
  }
  return rows;
}

/**
 * The facts the calendar's footer gives about a year (PLAN 4.8).
 *
 * @param year - The calendar year.
 * @returns Whether it is a leap year, its ISO week count, and the weekdays of its first and last
 *   days.
 */
export function yearFacts(year: number): YearFacts {
  return {
    leap: isLeapYear(year),
    weeks: weeksInIsoYear(year),
    firstWeekday: weekdayOf(dayNumber(year, 1, 1)),
    lastWeekday: weekdayOf(dayNumber(year, 12, 31)),
  };
}
