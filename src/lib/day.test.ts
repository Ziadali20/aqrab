import { describe, expect, test } from 'vitest';
import {
  addDays,
  currentWeekDays,
  dayKey,
  daysBetween,
  isEditable,
  isFuture,
  keyToDate,
  lastNDays,
  stripDays,
  weekStartSat,
} from './day';

// Tests run with TZ=Africa/Cairo (UTC+2), set in vite.config.ts.

describe('dayKey: local time, never UTC', () => {
  test('tests really run in Cairo time', () => {
    expect(new Date(2026, 10, 30, 0, 30).getTimezoneOffset()).toBe(-120);
  });

  test('00:30 belongs to the new day', () => {
    const d = new Date(2026, 10, 30, 0, 30); // 30 Nov, 00:30 Cairo
    expect(dayKey(d)).toBe('2026-11-30');
    // The trap this guards against: UTC still says 29 Nov.
    expect(d.toISOString().slice(0, 10)).toBe('2026-11-29');
  });

  test('23:59 is still the same day', () => {
    expect(dayKey(new Date(2026, 10, 29, 23, 59))).toBe('2026-11-29');
  });

  test('pads month and day', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  test('keyToDate gives local midnight and round-trips', () => {
    const d = keyToDate('2026-03-09');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 9, 0]);
    expect(dayKey(d)).toBe('2026-03-09');
  });
});

describe('addDays and daysBetween', () => {
  test('month end', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  test('year end', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  test('leap year', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });

  test('across daylight saving (Cairo moves the clock in April and October)', () => {
    expect(daysBetween('2026-05-01', '2026-04-01')).toBe(30);
    expect(daysBetween('2026-11-01', '2026-10-01')).toBe(31);
    expect(lastNDays(60, '2026-05-15')).toHaveLength(60);
    expect(new Set(lastNDays(60, '2026-05-15')).size).toBe(60);
  });

  test('daysBetween sign', () => {
    expect(daysBetween('2026-11-30', '2026-11-23')).toBe(7);
    expect(daysBetween('2026-11-23', '2026-11-30')).toBe(-7);
  });

  test('lastNDays is oldest first and ends on the given day', () => {
    expect(lastNDays(3, '2026-03-01')).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
  });
});

describe('R4 (changed 22 Dec 2026): any past day can be logged', () => {
  const today = '2026-11-30';

  test('today and every day before it are editable, however old', () => {
    for (const i of [0, 1, 6, 7, 8, 40, 400]) expect(isEditable(addDays(today, -i), today)).toBe(true);
  });

  test('a future day is never editable', () => {
    expect(isEditable(addDays(today, 1), today)).toBe(false);
    expect(isFuture(addDays(today, 1), today)).toBe(true);
    expect(isFuture(today, today)).toBe(false);
  });

  test('across a month and a year end', () => {
    expect(isEditable('2026-11-24', '2026-12-01')).toBe(true);
    expect(isEditable('2027-01-01', '2026-12-31')).toBe(false);
  });
});

describe('R7: the week is Saturday to Friday', () => {
  // 28 Nov 2026 is a Saturday, 4 Dec 2026 a Friday.
  test('every day of one week maps to the same Saturday', () => {
    for (let i = 0; i < 7; i++) {
      const k = addDays('2026-11-28', i);
      expect(weekStartSat(k)).toBe('2026-11-28');
    }
  });

  test('the start is always a Saturday, for any day', () => {
    for (let i = 0; i < 21; i++) {
      const k = addDays('2026-02-20', i);
      const start = weekStartSat(k);
      expect(keyToDate(start).getDay()).toBe(6);
      expect(daysBetween(k, start)).toBeGreaterThanOrEqual(0);
      expect(daysBetween(k, start)).toBeLessThan(7);
    }
  });

  test('currentWeekDays runs Saturday to Friday', () => {
    const week = currentWeekDays('2026-11-30'); // a Monday
    expect(week).toEqual([
      '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01',
      '2026-12-02', '2026-12-03', '2026-12-04',
    ]);
    expect(keyToDate(week[0]!).getDay()).toBe(6);
    expect(keyToDate(week[6]!).getDay()).toBe(5);
  });

  test('a week across a month end', () => {
    expect(currentWeekDays('2027-01-01')[0]).toBe('2026-12-26');
  });
});

describe('the day strip on Home', () => {
  test('30 days back, today, then 2 ahead, oldest first', () => {
    const k = stripDays('2026-12-14');
    expect(k).toHaveLength(33);
    expect(k[0]).toBe('2026-11-14');
    expect(k.slice(-4)).toEqual(['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']);
  });
  test('crosses a year end', () => {
    expect(stripDays('2026-12-31').slice(-3)).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });
});
