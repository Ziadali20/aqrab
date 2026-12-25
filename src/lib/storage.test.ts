import { describe, expect, test } from 'vitest';
import { emptyDay } from '../types';
import { memoryKV } from './memoryKV';
import { CORRUPT_KEY, DATA_KEY, emptyData, loadData, migrate, saveData, type KV } from './storage';

describe('loadData', () => {
  test('nothing saved: a fresh first open', () => {
    expect(loadData(memoryKV())).toEqual(emptyData());
  });

  test('no storage at all (blocked or private mode)', () => {
    expect(loadData(null)).toEqual(emptyData());
    expect(saveData(emptyData(), null)).toBe(false);
  });

  test('round trip', () => {
    const kv = memoryKV();
    const d = emptyData();
    d.language = 'en';
    d.gender = 'female';
    d.isFirstOpen = false;
    d.days['2026-11-30'] = emptyDay();
    d.days['2026-11-30'].fajr = { status: 'excused', sunnah: true };
    expect(saveData(d, kv)).toBe(true);
    expect(loadData(kv)).toEqual(d);
  });

  test('reads data saved by the single-file app', () => {
    const legacy = {
      version: 1, language: 'en', gender: 'male', isFirstOpen: false,
      days: { '2026-11-29': { fajr: { status: 'late', sunnah: false }, dhuhr: { status: 'jamaah', sunnah: true },
        asr: { status: null, sunnah: false }, maghrib: { status: 'missed', sunnah: false },
        isha: { status: 'on_time', sunnah: false } } },
    };
    const d = loadData(memoryKV({ [DATA_KEY]: JSON.stringify(legacy) }));
    expect(d.language).toBe('en');
    expect(d.days['2026-11-29']?.fajr.status).toBe('late');
    expect(d.days['2026-11-29']?.dhuhr.sunnah).toBe(true);
  });

  test('corrupt JSON: starts empty and keeps a copy of what was there', () => {
    const kv = memoryKV({ [DATA_KEY]: '{not json' });
    expect(loadData(kv)).toEqual(emptyData());
    expect(kv.getItem(CORRUPT_KEY)).toBe('{not json');
  });

  test('a storage that throws on read', () => {
    const kv: KV = {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
      removeItem() {},
    };
    expect(loadData(kv)).toEqual(emptyData());
    expect(saveData(emptyData(), kv)).toBe(false);
  });
});

describe('migrate: bad fields are cleaned one by one', () => {
  test('not an object', () => {
    expect(migrate(null)).toEqual(emptyData());
    expect(migrate([1, 2])).toEqual(emptyData());
    expect(migrate('x')).toEqual(emptyData());
  });

  test('unknown language, gender and status fall back', () => {
    const d = migrate({
      language: 'fr', gender: 'other',
      days: { '2026-11-30': { fajr: { status: 'praying', sunnah: 'yes' } } },
    });
    expect(d.language).toBe('ar');
    expect(d.gender).toBeNull();
    expect(d.days['2026-11-30']?.fajr).toEqual({ status: null, sunnah: false });
  });

  test('bad day keys are dropped, good ones kept', () => {
    const d = migrate({ days: { '2026-11-30': {}, '30/11/2026': {}, 'x': {} } });
    expect(Object.keys(d.days)).toEqual(['2026-11-30']);
    expect(d.days['2026-11-30']).toEqual(emptyDay());
  });

  test('isFirstOpen stays true unless it was explicitly false', () => {
    expect(migrate({}).isFirstOpen).toBe(true);
    expect(migrate({ isFirstOpen: false }).isFirstOpen).toBe(false);
  });

  test('data without a version is read as version 1', () => {
    expect(migrate({ language: 'en' }).version).toBe(1);
  });

  test('data from a newer version keeps what still fits', () => {
    const d = migrate({ version: 9, language: 'en', extra: 1 });
    expect(d).toMatchObject({ version: 1, language: 'en' });
    expect(d).not.toHaveProperty('extra');
  });
});

test('At Masjid, added 14 Dec 2026, survives a save and load', () => {
  const kv = memoryKV();
  const d = emptyData();
  const log = emptyDay();
  log.fajr.status = 'masjid';
  d.days['2026-12-14'] = log;
  saveData(d, kv);
  expect(loadData(kv).days['2026-12-14']?.fajr.status).toBe('masjid');
});

test('an unknown status from a newer app is dropped, not kept', () => {
  const raw = { version: 1, days: { '2026-12-14': { fajr: { status: 'hovering', sunnah: true } } } };
  const day = migrate(raw).days['2026-12-14'];
  expect(day?.fajr).toEqual({ status: null, sunnah: true });
});
