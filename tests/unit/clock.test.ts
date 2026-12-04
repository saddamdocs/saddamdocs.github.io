/**
 * The calendar's local clock (PLAN 4.8, `calendar/clock.ts`): today's local date, and the time to
 * the next local midnight, also across a daylight-saving change, when the day is 23 or 25 hours.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { localDate, msToMidnight } from '../../src/lib/calendar/clock.ts';

const HOUR = 3_600_000;

describe('the local clock', () => {
  const zone = process.env.TZ;
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it('reads the date in the local time zone', () => {
    // 23:30 UTC on 31 December is already 1 January east of UTC, still 31 December in Lisbon.
    const moment = new Date(Date.UTC(2026, 11, 31, 23, 30));
    process.env.TZ = 'Europe/Lisbon';
    expect(localDate(moment)).toEqual({ year: 2026, month: 12, day: 31 });
    process.env.TZ = 'Europe/Berlin';
    expect(localDate(moment)).toEqual({ year: 2027, month: 1, day: 1 });
  });

  it('counts to the next local midnight', () => {
    process.env.TZ = 'Europe/Lisbon';
    expect(msToMidnight(new Date(2026, 11, 4, 22, 0))).toBe(2 * HOUR);
    expect(msToMidnight(new Date(2026, 11, 4, 23, 59, 59, 999))).toBe(1);
    expect(msToMidnight(new Date(2026, 11, 4, 0, 0))).toBe(24 * HOUR);
  });

  it('knows that a daylight-saving day is 23 or 25 hours long', () => {
    process.env.TZ = 'Europe/Lisbon';
    // Clocks went forward on 29 March 2026 and back on 25 October 2026.
    expect(msToMidnight(new Date(2026, 2, 29, 0, 0))).toBe(23 * HOUR);
    expect(msToMidnight(new Date(2026, 9, 25, 0, 0))).toBe(25 * HOUR);
  });
});
