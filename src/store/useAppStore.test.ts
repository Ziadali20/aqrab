import { describe, expect, test } from 'vitest';
import { addDays } from '../lib/day';
import { memoryKV } from '../lib/memoryKV';
import { DATA_KEY } from '../lib/storage';
import { createUsage } from '../lib/usage';
import { emptyDay } from '../types';
import { createAppStore } from './useAppStore';

const TODAY = '2026-11-30';

function setup(gender: 'male' | 'female' = 'female') {
  const kv = memoryKV({
    [DATA_KEY]: JSON.stringify({ version: 1, days: {}, language: 'ar', gender, isFirstOpen: false }),
    'aqrab.testLogNotice.v1': '1', // saw the note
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

describe('R4 (changed 22 Dec 2026): any past day, never a future one', () => {
  test('old days can be logged, Sunnah too', () => {
    const { store } = setup();
    for (const n of [6, 7, 40]) {
      store.getState().setStatus(addDays(TODAY, -n), 'fajr', 'late');
      store.getState().toggleSunnah(addDays(TODAY, -n), 'fajr');
      expect(store.getState().data.days[addDays(TODAY, -n)]?.fajr).toEqual({ status: 'late', sunnah: true });
    }
  });

  test('tomorrow cannot be edited', () => {
    const { store } = setup();
    store.getState().setStatus(addDays(TODAY, 1), 'fajr', 'late');
    expect(store.getState().data.days[addDays(TODAY, 1)]).toBeUndefined();
  });

  test('the sheet opens on an old day, not on a future one', () => {
    const { store } = setup();
    store.getState().openSheet(addDays(TODAY, 1), 'fajr');
    expect(store.getState().sheet).toBeNull();
    store.getState().openSheet(addDays(TODAY, -30), 'fajr');
    expect(store.getState().sheet).toEqual({ day: addDays(TODAY, -30), prayer: 'fajr' });
  });
});

describe('a new day at local midnight', () => {
  test('tick moves today and the picked day with it', () => {
    const { store, setNow } = setup();
    setNow(new Date(2026, 11, 1, 0, 1));
    store.getState().tick();
    expect(store.getState().today).toBe('2026-12-01');
    expect(store.getState().selectedDay).toBe('2026-12-01');
  });

  test('a sheet open on an old day stays open across midnight', () => {
    const { store, setNow } = setup();
    store.getState().openSheet(addDays(TODAY, -6), 'fajr');
    setNow(new Date(2026, 11, 1, 0, 1));
    store.getState().tick();
    expect(store.getState().sheet).toEqual({ day: addDays(TODAY, -6), prayer: 'fajr' });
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

describe('Home: the day strip', () => {
  test('picking a past day counts as backlog, a future day is refused', () => {
    const { store, usage } = setup();
    store.getState().pickDay(addDays(TODAY, -1));
    expect(store.getState().selectedDay).toBe(addDays(TODAY, -1));
    expect(usage.counts().backlog_used).toBe(1);
    store.getState().pickDay(addDays(TODAY, 1));
    expect(store.getState().selectedDay).toBe(addDays(TODAY, -1));
  });
});

describe('logging is one tap', () => {
  test('picking a status closes the sheet', () => {
    const { store } = setup();
    store.getState().openSheet(TODAY, 'fajr');
    store.getState().setStatus(TODAY, 'fajr', 'masjid');
    expect(store.getState().sheet).toBeNull();
    expect(store.getState().data.days[TODAY]?.fajr.status).toBe('masjid');
  });

  test('Sunnah is its own toggle and never touches the status', () => {
    const { store } = setup();
    store.getState().toggleSunnah(TODAY, 'fajr');
    expect(store.getState().data.days[TODAY]?.fajr).toEqual({ status: null, sunnah: true });
    store.getState().setStatus(TODAY, 'fajr', 'late');
    expect(store.getState().data.days[TODAY]?.fajr).toEqual({ status: 'late', sunnah: true });
  });
});

describe('feedback after a tap: the row always, the bar with Undo only when something is lost', () => {
  test('a new prayer lights up its row and shows no bar', () => {
    const { store } = setup();
    store.getState().setStatus(TODAY, 'fajr', 'on_time');
    expect(store.getState().tap).toMatchObject({ kind: 'status', day: TODAY, prayer: 'fajr', entry: { status: 'on_time' } });
    expect(store.getState().toast).toBeNull();
    store.getState().clearTap();
    expect(store.getState().tap).toBeNull();
  });

  test('a new Sunnah lights up and shows no bar', () => {
    const { store } = setup();
    store.getState().toggleSunnah(TODAY, 'asr');
    expect(store.getState().tap).toMatchObject({ kind: 'sunnah', entry: { sunnah: true } });
    expect(store.getState().toast).toBeNull();
  });

  test('removing a Sunnah shows the bar, and Undo brings it back without touching the status', () => {
    const { store, kv, usage } = setup();
    store.getState().setStatus(TODAY, 'asr', 'late');
    store.getState().toggleSunnah(TODAY, 'asr');
    store.getState().toggleSunnah(TODAY, 'asr');
    expect(store.getState().toast).toMatchObject({ kind: 'sunnah', prayer: 'asr', entry: { sunnah: false }, prev: { sunnah: true } });
    store.getState().undo();
    expect(store.getState().toast).toBeNull();
    expect(store.getState().data.days[TODAY]?.asr).toEqual({ status: 'late', sunnah: true });
    expect(JSON.parse(kv.getItem(DATA_KEY)!).days[TODAY].asr.sunnah).toBe(true);
    expect(usage.readQueue().at(-1)).toMatchObject({ name: 'undo_used', props: { kind: 'sunnah' } });
  });

  test('tapping a removed Sunnah again puts it back and closes the bar', () => {
    const { store } = setup();
    for (let i = 0; i < 3; i++) store.getState().toggleSunnah(TODAY, 'asr');
    expect(store.getState().data.days[TODAY]?.asr.sunnah).toBe(true);
    expect(store.getState().toast).toBeNull();
  });

  test('changing a status shows the bar, and Undo puts the old one back, saved', () => {
    const { store, kv } = setup();
    store.getState().setStatus(TODAY, 'fajr', 'late');
    store.getState().setStatus(TODAY, 'fajr', 'masjid');
    expect(store.getState().toast).toMatchObject({ day: TODAY, prayer: 'fajr', entry: { status: 'masjid' }, prev: { status: 'late' } });
    store.getState().undo();
    expect(store.getState().data.days[TODAY]?.fajr.status).toBe('late');
    expect(store.getState().toast).toBeNull();
    expect(JSON.parse(kv.getItem(DATA_KEY)!).days[TODAY].fajr.status).toBe('late');
  });

  test('removing a status shows the bar, and Undo brings it back with its Sunnah', () => {
    const { store } = setup();
    store.getState().setStatus(TODAY, 'asr', 'on_time');
    store.getState().toggleSunnah(TODAY, 'asr');
    store.getState().setStatus(TODAY, 'asr', 'on_time'); // the same one again: removed
    expect(store.getState().toast).toMatchObject({ entry: { status: null }, prev: { status: 'on_time' } });
    store.getState().undo();
    expect(store.getState().data.days[TODAY]?.asr).toEqual({ status: 'on_time', sunnah: true });
  });

  test('logging another prayer leaves an open Undo alone; touching the same one ends it', () => {
    const { store } = setup();
    store.getState().setStatus(TODAY, 'fajr', 'late');
    store.getState().setStatus(TODAY, 'fajr', 'missed');
    store.getState().setStatus(TODAY, 'dhuhr', 'on_time');
    expect(store.getState().toast).toMatchObject({ prayer: 'fajr' });
    expect(store.getState().tap).toMatchObject({ prayer: 'dhuhr' });
    store.getState().toggleSunnah(TODAY, 'fajr');
    expect(store.getState().toast).toBeNull(); // Undo would have dropped this Sunnah
    store.getState().undo(); // nothing to undo
    expect(store.getState().data.days[TODAY]?.fajr).toEqual({ status: 'missed', sunnah: true });
  });

  test('each tap gets a new id, so the same row can light up again', () => {
    const { store } = setup();
    store.getState().toggleSunnah(TODAY, 'isha');
    const a = store.getState().tap!.id;
    store.getState().toggleSunnah(TODAY, 'isha');
    expect(store.getState().tap!.id).not.toBe(a);
  });

  test('Undo works on an old day too, even after midnight passes', () => {
    const { store, setNow } = setup();
    const old = addDays(TODAY, -20);
    store.getState().setStatus(old, 'dhuhr', 'late');
    store.getState().setStatus(old, 'dhuhr', 'missed');
    setNow(new Date(2026, 11, 1, 0, 1));
    store.getState().tick();
    store.getState().undo();
    expect(store.getState().data.days[old]?.dhuhr.status).toBe('late');
  });

  test('a refused tap shows nothing, and leaving the tab clears both', () => {
    const { store } = setup('male');
    store.getState().setStatus(TODAY, 'fajr', 'excused');
    expect(store.getState()).toMatchObject({ tap: null, toast: null });
    store.getState().setStatus(TODAY, 'fajr', 'jamaah');
    store.getState().setStatus(TODAY, 'fajr', 'late');
    store.getState().go('month');
    expect(store.getState()).toMatchObject({ tap: null, toast: null });
  });
});

describe('usage events for feature use (25 Dec 2026)', () => {
  const names = (u: ReturnType<typeof setup>['usage']) => u.readQueue().map((e) => [e.name, e.props ?? null]);

  test('open the list and leave it, then log, change it, then undo', () => {
    const { store, usage } = setup();
    const s = store.getState();
    s.openSheet(TODAY, 'fajr');
    s.closeSheet();
    s.openSheet(addDays(TODAY, -2), 'asr');
    s.setStatus(addDays(TODAY, -2), 'asr', 'late');
    s.toggleSunnah(TODAY, 'isha');
    s.setStatus(addDays(TODAY, -2), 'asr', 'on_time');
    store.getState().undo();
    expect(names(usage)).toEqual([
      ['sheet_opened', { days_back: 0 }],
      ['sheet_closed_no_pick', null],
      ['sheet_opened', { days_back: 2 }],
      ['prayer_logged', { days_back: 2 }],
      ['sunnah_toggled', { days_back: 0 }],
      ['prayer_logged', { days_back: 2 }],
      ['undo_used', { kind: 'status' }],
    ]);
  });

  test('screens, the strip, Month moves and settings', () => {
    const { store, usage } = setup();
    const s = store.getState();
    s.go('month');
    s.go('month'); // same screen: nothing new
    s.shiftMonth(-1);
    s.pickMonthDay(addDays(TODAY, -40));
    s.go('today');
    s.pickDay(addDays(TODAY, -1));
    s.go('settings');
    s.setGender('male');
    s.setGender('male'); // no change: nothing new
    expect(names(usage)).toEqual([
      ['month_view_opened', null],
      ['screen_viewed', { view: 'month' }],
      ['month_changed', { dir: 'prev' }],
      ['month_day_picked', { days_back: 40 }],
      ['screen_viewed', { view: 'today' }],
      ['strip_day_picked', { days_back: 1 }],
      ['backlog_used', null],
      ['screen_viewed', { view: 'settings' }],
      ['gender_changed', { gender: 'male' }],
    ]);
  });

  test('errors are counted, at most 5 per session, message capped', () => {
    const { store, usage } = setup();
    for (let i = 0; i < 8; i++) store.getState().trackError('boom '.repeat(100), 'main.js:1');
    const errs = usage.readQueue().filter((e) => e.name === 'app_error');
    expect(errs).toHaveLength(5);
    expect((errs[0]!.props!.message as string).length).toBe(200);
  });

  test('closing an already closed sheet counts nothing', () => {
    const { store, usage } = setup();
    store.getState().closeSheet();
    expect(usage.readQueue()).toEqual([]);
  });
});

describe('the prayer-log test switch (25 Dec 2026)', () => {
  test('off before onboarding is finished, on after it, and the hidden switch wins', () => {
    const kv = memoryKV({});
    const usage = createUsage({ kv, endpoint: '', apiKey: '', appVersion: 't', fetch: globalThis.fetch, online: () => true, now: () => new Date() });
    const store = createAppStore({ kv, usage, now: () => new Date() });
    expect(store.getState().testFullLog).toBe(false);
    store.getState().finishFirstOpen('male');
    expect(store.getState().testFullLog).toBe(true);
    // still on after a restart
    expect(createAppStore({ kv, usage, now: () => new Date() }).getState().testFullLog).toBe(true);
    store.getState().setTestFullLog(false);
    expect(store.getState().testFullLog).toBe(false);
    expect(kv.getItem('aqrab.testFullLog.v1')).toBe('0');
  });

  test('someone who started before the note: Welcome once, log off until Continue, prayers kept', () => {
    const days = { '2026-11-29': { ...emptyDay(), fajr: { status: 'jamaah' as const, sunnah: true } } };
    const kv = memoryKV({ [DATA_KEY]: JSON.stringify({ version: 1, days, language: 'ar', gender: 'female', isFirstOpen: false }) });
    const usage = createUsage({ kv, endpoint: '', apiKey: '', appVersion: 't', fetch: globalThis.fetch, online: () => true, now: () => new Date() });
    const open = () => createAppStore({ kv, usage, now: () => new Date() });
    // closing it without Continue: it comes back, and the log stays off
    open().getState().appOpened();
    const store = open();
    expect(store.getState().view).toBe('welcome');
    expect(store.getState().testFullLog).toBe(false);
    store.getState().acceptUpdate();
    expect(store.getState().view).toBe('today');
    expect(store.getState().testFullLog).toBe(true);
    expect(store.getState().data.days['2026-11-29']!.fajr).toEqual({ status: 'jamaah', sunnah: true });
    expect(store.getState().data.gender).toBe('female');
    expect(open().getState().view).toBe('today');
    expect(usage.readQueue().map((e) => e.name)).toEqual(['app_opened', 'update_seen', 'update_accepted', 'screen_viewed']);
  });

  test('turning it off or on is an event, sent at once', () => {
    const { store, usage } = setup();
    store.getState().setTestFullLog(false);
    store.getState().setTestFullLog(true);
    expect(usage.readQueue().map((e) => [e.name, e.props])).toEqual([
      ['test_log_switched', { on: false }],
      ['test_log_switched', { on: true }],
    ]);
  });

  test('a phone that turned it off still has it off after a restart', () => {
    const kv = memoryKV({
      [DATA_KEY]: JSON.stringify({ version: 1, days: {}, language: 'ar', gender: 'male', isFirstOpen: false }),
      'aqrab.testFullLog.v1': '0',
    });
    const usage = createUsage({ kv, endpoint: '', apiKey: '', appVersion: 't', fetch: globalThis.fetch, online: () => true, now: () => new Date() });
    expect(createAppStore({ kv, usage, now: () => new Date() }).getState().testFullLog).toBe(false);
  });
});
