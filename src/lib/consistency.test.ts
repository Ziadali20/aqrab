import { describe, expect, test } from 'vitest';
import { emptyDay, PRAYERS, type DayLog, type PrayerStatus } from '../types';
import { dayState, prayedCount, tally, weakest, type Days } from './consistency';
import { addDays, lastNDays } from './day';

const TODAY = '2026-11-30';

// A day where all five prayers have the same status.
function allDay(status: PrayerStatus | null): DayLog {
  const d = emptyDay();
  for (const p of PRAYERS) d[p].status = status;
  return d;
}

function day(statuses: Partial<Record<keyof DayLog, PrayerStatus | null>>): DayLog {
  const d = emptyDay();
  for (const [p, s] of Object.entries(statuses)) d[p as keyof DayLog].status = s ?? null;
  return d;
}

describe('the status table: one row each', () => {
  const k = [TODAY];
  const cases: [PrayerStatus | null, { total: number; prayed: number; onTime: number }][] = [
    ['jamaah', { total: 1, prayed: 1, onTime: 1 }],
    ['on_time', { total: 1, prayed: 1, onTime: 1 }],
    ['late', { total: 1, prayed: 1, onTime: 0 }],
    ['missed', { total: 1, prayed: 0, onTime: 0 }],
    [null, { total: 1, prayed: 0, onTime: 0 }],
    ['excused', { total: 0, prayed: 0, onTime: 0 }],
  ];
  for (const [status, want] of cases) {
    test(`${status ?? 'not logged'}`, () => {
      const r = tally({ [TODAY]: day({ fajr: status }) }, k, 'fajr');
      expect({ total: r.total, prayed: r.prayed, onTime: r.onTime }).toEqual(want);
    });
  }

  test('a day with no log at all counts as five not-logged prayers', () => {
    const r = tally({}, k);
    expect(r).toMatchObject({ total: 5, prayed: 0, rate: 0 });
  });
});

describe('excused leaves the total', () => {
  test('excused never lowers the rate', () => {
    const days: Days = {
      [TODAY]: day({ fajr: 'on_time', dhuhr: 'excused', asr: 'excused', maghrib: 'on_time', isha: 'on_time' }),
    };
    const r = tally(days, [TODAY]);
    expect(r.total).toBe(3);
    expect(r.rate).toBe(1);
  });

  test('a woman excused 5 days of 30 and praying every other prayer keeps 100%', () => {
    const days: Days = {};
    lastNDays(30, TODAY).forEach((k, i) => {
      days[k] = allDay(i < 5 ? 'excused' : 'on_time');
    });
    const r = tally(days, lastNDays(30, TODAY));
    expect(r.total).toBe(125);
    expect(r.rate).toBe(1);
  });

  test('everything excused: no total, so no rate', () => {
    const r = tally({ [TODAY]: allDay('excused') }, [TODAY]);
    expect(r.total).toBe(0);
    expect(r.rate).toBeNull();
    expect(r.onTimeRate).toBeNull();
  });
});

describe('R12: rate and on-time rate', () => {
  test('late counts as prayed but not on time', () => {
    const days: Days = {
      [TODAY]: day({ fajr: 'jamaah', dhuhr: 'on_time', asr: 'late', maghrib: 'missed', isha: null }),
    };
    const r = tally(days, [TODAY]);
    expect(r.rate).toBeCloseTo(3 / 5);
    expect(r.onTimeRate).toBeCloseTo(2 / 5);
  });

  test('sunnah never changes a rate (R2)', () => {
    const a = day({ fajr: 'missed' });
    const b = day({ fajr: 'missed' });
    for (const p of PRAYERS) b[p].sunnah = true;
    expect(tally({ [TODAY]: a }, [TODAY])).toEqual(tally({ [TODAY]: b }, [TODAY]));
  });
});

describe('R3: prayed today', () => {
  test('counts jamaah, on time and late only', () => {
    const days: Days = {
      [TODAY]: day({ fajr: 'jamaah', dhuhr: 'late', asr: 'missed', maghrib: 'excused', isha: 'on_time' }),
    };
    expect(prayedCount(days, TODAY)).toBe(3);
    expect(prayedCount({}, TODAY)).toBe(0);
  });
});

describe('day colour', () => {
  test('full, partial, none, neutral', () => {
    expect(dayState({ [TODAY]: allDay('late') }, TODAY)).toBe('full');
    expect(dayState({ [TODAY]: day({ fajr: 'on_time' }) }, TODAY)).toBe('partial');
    expect(dayState({ [TODAY]: allDay('missed') }, TODAY)).toBe('none');
    expect(dayState({}, TODAY)).toBe('none');
    expect(dayState({ [TODAY]: allDay('excused') }, TODAY)).toBe('neutral');
  });

  test('excused prayers do not stop a day being full', () => {
    const d = day({ fajr: 'excused', dhuhr: 'on_time', asr: 'on_time', maghrib: 'on_time', isha: 'on_time' });
    expect(dayState({ [TODAY]: d }, TODAY)).toBe('full');
  });
});

describe('R13: weakest prayer', () => {
  // n logged days ending today, asr missed every other day.
  function history(n: number): Days {
    const days: Days = {};
    for (let i = 0; i < n; i++) {
      const d = allDay('on_time');
      d.asr.status = i % 2 === 0 ? 'missed' : 'late';
      days[addDays(TODAY, -i)] = d;
    }
    return days;
  }

  test('hidden with fewer than 7 days of data', () => {
    expect(weakest(history(6), TODAY)).toBeNull();
    expect(weakest({}, TODAY)).toBeNull();
  });

  test('a day with only sunnah ticks does not count as a logged day', () => {
    const days = history(6);
    const d = emptyDay();
    d.fajr.sunnah = true;
    days[addDays(TODAY, -10)] = d;
    expect(weakest(days, TODAY)).toBeNull();
  });

  test('shown from 7 days, and names the lowest prayer', () => {
    const w = weakest(history(7), TODAY);
    expect(w?.prayer).toBe('asr');
  });

  test('days older than 30 do not count towards the 7', () => {
    const days: Days = {};
    for (let i = 30; i < 40; i++) days[addDays(TODAY, -i)] = allDay('on_time');
    expect(weakest(days, TODAY)).toBeNull();
  });

  test('target is about 20% more, capped at the total', () => {
    // 30 days: asr prayed on 15, total 30 -> target ceil(18) = 18
    const w = weakest(history(30), TODAY)!;
    expect(w).toMatchObject({ prayer: 'asr', done: 15, total: 30, target: 18 });
  });

  test('target is 1 when nothing was prayed', () => {
    const days: Days = {};
    for (let i = 0; i < 7; i++) {
      const d = allDay('on_time');
      d.fajr.status = 'missed';
      days[addDays(TODAY, -i)] = d;
    }
    expect(weakest(days, TODAY)).toMatchObject({ prayer: 'fajr', done: 0, target: 1 });
  });

  test('target never goes past the total', () => {
    const days: Days = {};
    for (let i = 0; i < 30; i++) {
      const d = allDay('on_time');
      if (i === 0) d.isha.status = 'missed';
      days[addDays(TODAY, -i)] = d;
    }
    expect(weakest(days, TODAY)).toMatchObject({ prayer: 'isha', done: 29, total: 30, target: 30 });
  });

  test('nothing to suggest when every prayer is at 100%', () => {
    const days: Days = {};
    for (let i = 0; i < 30; i++) days[addDays(TODAY, -i)] = allDay('jamaah');
    expect(weakest(days, TODAY)).toBeNull();
  });

  test('unlogged days in the window count against a prayer', () => {
    const days: Days = {};
    for (let i = 0; i < 10; i++) days[addDays(TODAY, -i)] = allDay('jamaah');
    expect(weakest(days, TODAY)).toMatchObject({ done: 10, total: 30 });
  });

  test('ties go to the earlier prayer', () => {
    const days: Days = {};
    for (let i = 0; i < 7; i++) days[addDays(TODAY, -i)] = allDay('missed');
    expect(weakest(days, TODAY)?.prayer).toBe('fajr');
  });
});
