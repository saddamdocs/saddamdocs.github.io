/**
 * The calendar's date logic (PLAN 4.8, `calendar/weeks.ts`): every test vector of the plan, a check
 * of every day from 1900 to 2100 against the ordinal-date formula of ISO 8601 (computed without
 * `Date`), the shape of every month's rows, and independence from the time zone.
 */

import { afterEach, describe, expect, it } from 'vitest';
import {
  isLeapYear,
  isoWeek,
  monthRows,
  weeksInIsoYear,
  yearFacts,
} from '../../src/lib/calendar/weeks.ts';

const pad = (n: number): string => String(n).padStart(2, '0');

/** "2026-W46" for an ISO week. */
function label(y: number, m: number, d: number): string {
  const w = isoWeek(y, m, d);
  return `${String(w.year)}-W${pad(w.week)}`;
}

describe('test vectors of PLAN 4.8', () => {
  it.each([
    ['2026-11-11', '2026-W46', 3],
    ['2026-11-17', '2026-W47', 2],
    ['2025-12-29', '2026-W01', 1],
    ['2026-01-01', '2026-W01', 4],
    ['2026-12-31', '2026-W53', 4],
    ['2027-01-03', '2026-W53', 7],
    ['2027-01-04', '2027-W01', 1],
    ['2024-12-30', '2025-W01', 1],
    ['2021-01-03', '2020-W53', 7],
  ])('%s is %s, weekday %i', (date, expected, weekday) => {
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    expect(label(y, m, d)).toBe(expected);
    expect(isoWeek(y, m, d).weekday).toBe(weekday);
  });

  it.each([
    [2020, 53],
    [2024, 52],
    [2025, 52],
    [2026, 53],
    [2027, 52],
    [2028, 52],
    [2032, 53],
    [2037, 53],
  ])('%i has %i ISO weeks', (year, weeks) => {
    expect(weeksInIsoYear(year)).toBe(weeks);
  });

  it('gives the 2026 rows of every month', () => {
    const expected = [
      '01-05',
      '05-09',
      '09-14',
      '14-18',
      '18-22',
      '23-27',
      '27-31',
      '31-36',
      '36-40',
      '40-44',
      '44-49',
      '49-53',
    ];
    for (let m = 1; m <= 12; m++) {
      const rows = monthRows(2026, m);
      expect(
        `${pad(rows[0]?.week ?? 0)}-${pad(rows.at(-1)?.week ?? 0)}`,
        `month ${String(m)}`,
      ).toBe(expected[m - 1]);
    }
  });

  it('gives February 2027 exactly four rows, weeks 05 to 08', () => {
    expect(monthRows(2027, 2).map((r) => r.week)).toEqual([5, 6, 7, 8]);
    expect(monthRows(2027, 2).every((r) => r.days.every((d) => d.inMonth))).toBe(true);
  });

  it('gives the 2026 facts', () => {
    expect(yearFacts(2026)).toEqual({ leap: false, weeks: 53, firstWeekday: 4, lastWeekday: 4 });
  });
});

/**
 * ISO 8601's ordinal-date method, written apart from `weeks.ts`: the week is
 * floor((ordinal - weekday + 10) / 7), with weeks 0 and 53 moved to the neighbouring year when
 * they belong there. Weekdays come from Zeller's congruence, so no `Date` is involved.
 */
function reference(y: number, m: number, d: number): { year: number; week: number; wd: number } {
  const leap = (x: number): boolean => (x % 4 === 0 && x % 100 !== 0) || x % 400 === 0;
  const before = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const ordinal = (before[m - 1] ?? 0) + d + (m > 2 && leap(y) ? 1 : 0);
  const zeller = (yy: number, mm: number, dd: number): number => {
    const mz = mm < 3 ? mm + 12 : mm;
    const yz = mm < 3 ? yy - 1 : yy;
    const k = yz % 100;
    const j = Math.floor(yz / 100);
    const h =
      (dd + Math.floor((13 * (mz + 1)) / 5) + k + Math.floor(k / 4) + Math.floor(j / 4) + 5 * j) %
      7;
    return ((h + 5) % 7) + 1; // h: 0 is Saturday; ISO: 1 is Monday
  };
  const wd = zeller(y, m, d);
  const weeksIn = (x: number): number => {
    const jan1 = zeller(x, 1, 1);
    return jan1 === 4 || (jan1 === 3 && leap(x)) ? 53 : 52;
  };
  const week = Math.floor((ordinal - wd + 10) / 7);
  if (week < 1) return { year: y - 1, week: weeksIn(y - 1), wd };
  if (week > weeksIn(y)) return { year: y + 1, week: 1, wd };
  return { year: y, week, wd };
}

describe('every day from 1900 to 2100', () => {
  it('agrees with the ordinal-date method of ISO 8601', () => {
    let days = 0;
    for (let y = 1900; y <= 2100; y++) {
      for (let m = 1; m <= 12; m++) {
        const length = [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
        for (let d = 1; d <= (length ?? 0); d++) {
          const ours = isoWeek(y, m, d);
          const theirs = reference(y, m, d);
          if (ours.year !== theirs.year || ours.week !== theirs.week || ours.weekday !== theirs.wd)
            expect(ours, `${String(y)}-${pad(m)}-${pad(d)}`).toEqual(theirs);
          days++;
        }
      }
    }
    expect(days).toBe(201 * 365 + 49); // 49 leap days: 1904 to 2096, 2000 included
  });

  it('has four to six rows per month, each Monday to Sunday, covering the month once', () => {
    for (let y = 1900; y <= 2100; y++) {
      for (let m = 1; m <= 12; m++) {
        const rows = monthRows(y, m);
        expect(rows.length).toBeGreaterThanOrEqual(4);
        expect(rows.length).toBeLessThanOrEqual(6);
        const own = rows.flatMap((r) => r.days).filter((d) => d.inMonth);
        expect(own.map((d) => d.day)).toEqual(own.map((_d, i) => i + 1));
        expect(own.every((d) => d.year === y && d.month === m)).toBe(true);
        for (const row of rows) {
          const [first] = row.days;
          if (first === undefined) throw new Error('empty row');
          expect(isoWeek(first.year, first.month, first.day)).toEqual({
            year: row.year,
            week: row.week,
            weekday: 1,
          });
          expect(row.days).toHaveLength(7);
        }
      }
    }
  });

  it('counts 52 or 53 weeks, as the year starts', () => {
    for (let y = 1900; y <= 2100; y++) {
      const facts = yearFacts(y);
      const long = facts.firstWeekday === 4 || (facts.leap && facts.firstWeekday === 3);
      expect(facts.weeks, String(y)).toBe(long ? 53 : 52);
    }
  });
});

describe('edges', () => {
  const zone = process.env.TZ;
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it('gives the same answers in any time zone', () => {
    const answers = (): unknown => [
      label(2026, 3, 29),
      label(2026, 10, 25),
      monthRows(2026, 3),
      monthRows(2026, 10),
      yearFacts(2026),
    ];
    process.env.TZ = 'UTC';
    const utc = answers();
    for (const tz of ['Europe/Lisbon', 'America/Sao_Paulo', 'Pacific/Kiritimati', 'Pacific/Niue']) {
      process.env.TZ = tz;
      expect(answers(), tz).toEqual(utc);
    }
  });

  it('reads the years 0 to 99 as themselves, not as 1900 to 1999', () => {
    // 1 January 2000 and 1 January 0 (proleptic Gregorian) were both Saturdays.
    expect(yearFacts(2000).firstWeekday).toBe(6);
    expect(yearFacts(0).firstWeekday).toBe(6);
    expect(isoWeek(50, 6, 15).year).toBe(50);
    expect(
      monthRows(99, 12)
        .flatMap((r) => r.days)
        .filter((d) => d.inMonth)[0]?.year,
    ).toBe(99);
  });

  it('knows the leap years', () => {
    expect([1900, 2000, 2024, 2026, 2100].map(isLeapYear)).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
  });
});
