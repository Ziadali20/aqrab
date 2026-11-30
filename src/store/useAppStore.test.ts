import { describe, expect, test } from 'vitest';
import { addDays } from '../lib/day';
import { memoryKV } from '../lib/memoryKV';
import { DATA_KEY } from '../lib/storage';
import { createUsage } from '../lib/usage';
import { createAppStore } from './useAppStore';

const TODAY = '2026-11-30';

function setup(gender: 'male' | 'female' = 'female') {
  const kv = memoryKV({
    [DATA_KEY]: JSON.stringify({ version: 1, days: {}, language: 'ar', gender, isFirstOpen: false }),
  });
  let now = new Date(2026, 10, 30, 21, 0);
  const usage = createUsage({
    kv, endpoint: '', apiKey: '', appVersion: 'test',
    fetch: globalThis.fetch, online: () => true, now: () => now,
  });
  const store = createAppStore({ kv, usage, now: () => now });
  return { kv, store, usage, setNow: (d: Date) => { now = d; } };
}

describe('R1: logging a status', () => {
  test('picking a status saves it', () => {
    const { kv, store } = setup();
    store.getState().setStatus(TODAY, 'fajr', 'on_time');
    expect(store.getState().data.days[TODAY]?.fajr.status).toBe('on_time');
    expect(JSON.parse(kv.getItem(DATA_KEY)!).days[TODAY].fajr.status).toBe('on_time');
  });

  test('picking a different one changes it', () => {
    const { store } = setup();
    store.getState().setStatus(TODAY, 'fajr', 'on_time');
    store.getState().setStatus(TODAY, 'fajr', 'late');
    expect(store.getState().data.days[TODAY]?.fajr.status).toBe('late');
  });

  test('picking the one already set removes it: the undo', () => {
    const { store } = setup();
    store.getState().setStatus(TODAY, 'fajr', 'jamaah');
    store.getState().setStatus(TODAY, 'fajr', 'jamaah');
    expect(store.getState().data.days[TODAY]?.fajr.status).toBeNull();
  });

  test('logging counts a prayer_logged event', () => {
    const { store, usage } = setup();
    store.getState().setStatus(TODAY, 'fajr', 'jamaah');
    expect(usage.counts().prayer_logged).toBe(1);
  });
});

describe('R14: excused is for women only', () => {
  test('a man cannot log excused', () => {
    const { store } = setup('male');
    store.getState().setStatus(TODAY, 'fajr', 'excused');
    expect(store.getState().data.days[TODAY]).toBeUndefined();
  });

  test('a woman can', () => {
    const { store } = setup('female');
    store.getState().setStatus(TODAY, 'fajr', 'excused');
    expect(store.getState().data.days[TODAY]?.fajr.status).toBe('excused');
  });
});

describe('R2: sunnah', () => {
  test('toggles without touching the status', () => {
    const { store } = setup();
    store.getState().setStatus(TODAY, 'asr', 'late');
    store.getState().toggleSunnah(TODAY, 'asr');
    expect(store.getState().data.days[TODAY]?.asr).toEqual({ status: 'late', sunnah: true });
    store.getState().toggleSunnah(TODAY, 'asr');
    expect(store.getState().data.days[TODAY]?.asr).toEqual({ status: 'late', sunnah: false });
  });
});

describe('R4: read-only days', () => {
  test('6 days ago can be edited, 7 days ago cannot', () => {
    const { store } = setup();
    store.getState().setStatus(addDays(TODAY, -6), 'fajr', 'late');
    store.getState().setStatus(addDays(TODAY, -7), 'fajr', 'late');
    store.getState().toggleSunnah(addDays(TODAY, -7), 'fajr');
    expect(store.getState().data.days[addDays(TODAY, -6)]?.fajr.status).toBe('late');
    expect(store.getState().data.days[addDays(TODAY, -7)]).toBeUndefined();
  });

  test('tomorrow cannot be edited', () => {
    const { store } = setup();
    store.getState().setStatus(addDays(TODAY, 1), 'fajr', 'late');
    expect(store.getState().data.days[addDays(TODAY, 1)]).toBeUndefined();
  });

  test('the sheet will not open on a read-only day', () => {
    const { store } = setup();
    store.getState().openSheet(addDays(TODAY, -8), 'fajr');
    expect(store.getState().sheet).toBeNull();
  });
});

describe('a new day at local midnight', () => {
  test('tick moves today and the Week tab with it', () => {
    const { store, setNow } = setup();
    setNow(new Date(2026, 11, 1, 0, 1));
    store.getState().tick();
    expect(store.getState().today).toBe('2026-12-01');
    expect(store.getState().weekDay).toBe('2026-12-01');
  });

  test('a sheet open on a day that leaves the window closes', () => {
    const { store, setNow } = setup();
    store.getState().openSheet(addDays(TODAY, -6), 'fajr');
    setNow(new Date(2026, 11, 1, 0, 1));
    store.getState().tick();
    expect(store.getState().sheet).toBeNull();
  });
});

describe('R15: month navigation', () => {
  test('never past the current month', () => {
    const { store } = setup();
    store.getState().shiftMonth(1);
    expect(store.getState().month).toEqual({ y: 2026, m: 10 });
    store.getState().shiftMonth(-1);
    expect(store.getState().month).toEqual({ y: 2026, m: 9 });
    store.getState().shiftMonth(1);
    expect(store.getState().month).toEqual({ y: 2026, m: 10 });
  });
});

describe('R8: language', () => {
  test('is saved and counted once per change', () => {
    const { kv, store, usage } = setup();
    store.getState().setLanguage('en');
    store.getState().setLanguage('en');
    expect(JSON.parse(kv.getItem(DATA_KEY)!).language).toBe('en');
    expect(usage.counts().language_changed).toBe(1);
  });
});
