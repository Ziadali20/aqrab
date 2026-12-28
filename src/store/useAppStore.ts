// All app state, and every change to it. Components read from here and call
// these actions; they never touch localStorage or the usage layer directly.

import { create } from 'zustand';
import { browserContext } from '../lib/context';
import { dayKey, daysBetween, isEditable, isFuture } from '../lib/day';
import { sampleDays } from '../lib/sample';
import { browserKV, loadData, saveData, type KV } from '../lib/storage';
import { createUsage, TEST_LOG_KEY, TEST_LOG_NOTICE_KEY, type EventProps, type Usage, type UsageEvent, type UsageEventName } from '../lib/usage';
import { emptyDay, type DayKey, type Gender, type Language, type Prayer, type PrayerEntry, type PrayerStatus, type SavedData } from '../types';
import { APP_VERSION } from '../version';

// No Week tab since 14 Dec 2026: the day strip on Home does its job.
export type View = 'first' | 'welcome' | 'today' | 'month' | 'settings' | 'admin';

// What the last tap saved, shown for a few seconds with Undo (21 Dec 2026).
export interface Toast {
  id: number; // new for every tap, so the same row can flash again
  kind: 'status' | 'sunnah';
  day: DayKey;
  prayer: Prayer;
  entry: PrayerEntry; // after the tap
  prev: PrayerEntry; // before it: Undo puts this back
}

declare global {
  interface Window {
    AQRAB_ENDPOINT?: string;
    AQRAB_TEST_FULL_LOG?: boolean; // testing only: send the full day-by-day log from `npm run dev`
    AQRAB_KEY?: string;
    AQRAB_SEND_IN_DEV?: boolean; // true in config.js to test sending from npm run dev
  }
}

interface AppState {
  data: SavedData;
  today: DayKey;
  view: View;
  firstStep: 1 | 2;
  selectedDay: DayKey; // the day picked on Home's day strip
  month: { y: number; m: number }; // the month shown on the Month tab
  monthDay: DayKey | null; // the day picked in the calendar
  sheet: { day: DayKey; prayer: Prayer } | null; // the status picker
  tap: Toast | null; // the last thing saved: its row lights up for a moment
  toast: Toast | null; // the same, only when something logged was changed or removed: the bar with Undo
  showTestTools: boolean; // `npm run dev` only
  testFullLog: boolean; // this phone sends its full prayer log (test version: on once onboarding, with its note, is finished)
  sendsUsage: boolean; // an endpoint is set

  // first open (R14)
  pickFirstLanguage(lang: Language): void;
  toFirstStep(step: 1 | 2): void;
  finishFirstOpen(gender: Gender): void;
  acceptUpdate(): void; // Continue on Welcome, for people who started before the note

  // logging (R1 R2 R4)
  openSheet(day: DayKey, prayer: Prayer): void;
  closeSheet(): void;
  setStatus(day: DayKey, prayer: Prayer, status: PrayerStatus): void;
  toggleSunnah(day: DayKey, prayer: Prayer): void;
  undo(): void; // puts back what the toast's tap changed
  dismissToast(): void;
  clearTap(): void; // the row has finished lighting up

  // navigation
  go(view: View): void;
  pickDay(day: DayKey): void;
  pickMonthDay(day: DayKey): void;
  shiftMonth(by: -1 | 1): void;
  tick(): void; // call often: moves to the new day at local midnight

  // settings (R8 R14)
  setLanguage(lang: Language): void;
  setGender(gender: Gender): void;
  setTestFullLog(on: boolean): void;

  // usage counting (R11)
  appOpened(): void;
  trackError(message: string, source: string): void; // from window error handlers
  flushUsage(): void;
  eventCounts(): Partial<Record<UsageEventName, number>>;
  eventQueue(): UsageEvent[];

  // hidden test tools
  loadSample(): void;
  wipeLog(): void;
}

interface Deps {
  kv: KV | null;
  usage: Usage;
  now: () => Date;
  sendsUsage?: boolean;
}

// Test version: on for everyone who finished onboarding, where the note says so.
// People who started before the note see it once on Welcome; theirs is off until
// they tap Continue. The switch in the dev-only test tools always wins.
function readTestLog(kv: KV | null): boolean {
  try {
    const choice = kv?.getItem(TEST_LOG_KEY);
    if (choice === '1' || choice === '0') return choice === '1';
    return kv?.getItem(TEST_LOG_NOTICE_KEY) === '1';
  } catch {
    return false;
  }
}

// True for a phone that finished onboarding before the note existed.
function needsWelcome(kv: KV | null): boolean {
  try {
    return kv !== null && kv.getItem(TEST_LOG_NOTICE_KEY) !== '1';
  } catch {
    return false;
  }
}

function writeNotice(kv: KV | null): void {
  try {
    kv?.setItem(TEST_LOG_NOTICE_KEY, '1');
  } catch {
    /* storage blocked: the log stays off */
  }
}

function defaultDeps(): Deps {
  const kv = browserKV();
  const w = typeof window !== 'undefined' ? window : undefined;
  const configured = typeof w?.AQRAB_ENDPOINT === 'string' ? w.AQRAB_ENDPOINT : '';
  // `npm run dev` never sends to the real table unless asked to, so local
  // testing and sample data stay out of real users' totals.
  // (VITE_SEND_IN_DEV=1 in .env.local, which git ignores).
  const asked = w?.AQRAB_SEND_IN_DEV === true || import.meta.env.VITE_SEND_IN_DEV === '1';
  const endpoint = import.meta.env.DEV && !asked ? '' : configured;
  const usage = createUsage({
    kv,
    endpoint,
    apiKey: typeof w?.AQRAB_KEY === 'string' ? w.AQRAB_KEY : '',
    appVersion: APP_VERSION,
    fetch: (...args) => globalThis.fetch(...args),
    online: () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
    now: () => new Date(),
    context: browserContext,
    // TESTING ONLY: on in `npm run dev` with the config.js switch, or on a
    // phone where the hidden test tools switch was turned on by hand.
    sendFullLog: () => (import.meta.env.DEV && w?.AQRAB_TEST_FULL_LOG === true) || readTestLog(kv),
  });
  return { kv, usage, now: () => new Date(), sendsUsage: endpoint !== '' };
}

// A factory, so tests can build a store with fake storage and a fake clock.
export function createAppStore(deps: Deps = defaultDeps()) {
  const initial = loadData(deps.kv);
  const today = dayKey(deps.now());
  const n = deps.now();

  return create<AppState>()((set, get) => {
    // Saves the log and returns the new state.
    function commit(data: SavedData): void {
      saveData(data, deps.kv);
      set({ data });
    }
    let toastSeq = 0;
    // Saves one prayer's new entry. The row always answers the tap. The bar with
    // Undo shows only when a logged status was changed or removed, or a Sunnah
    // was removed, because only then is something lost (28 Dec 2026).
    function saveEntry(kind: Toast['kind'], day: DayKey, prayer: Prayer, entry: PrayerEntry): void {
      const { data } = get();
      const log = data.days[day] ?? emptyDay();
      const prev = log[prayer];
      commit({ ...data, days: { ...data.days, [day]: { ...log, [prayer]: entry } } });
      const tap: Toast = { id: ++toastSeq, kind, day, prayer, entry, prev };
      const old = get().toast;
      const same = old?.day === day && old.prayer === prayer;
      // Logging another prayer leaves an open Undo alone; touching the same one ends it.
      const lost = kind === 'status' ? prev.status !== null : prev.sunnah;
      set({ tap, toast: lost ? tap : same ? null : old });
    }
    function track(name: UsageEventName, props?: EventProps): void {
      void deps.usage.track(name, get().data, props);
    }
    // How far back a day is: 0 = today. Tells us how late people log.
    const back = (day: DayKey) => Math.max(0, daysBetween(get().today, day));
    let errorsSent = 0; // at most 5 per session, so a broken loop cannot flood

    return {
      data: initial,
      today,
      view: initial.isFirstOpen ? 'first' : needsWelcome(deps.kv) ? 'welcome' : 'today',
      firstStep: 1,
      selectedDay: today,
      month: { y: n.getFullYear(), m: n.getMonth() },
      monthDay: null,
      sheet: null,
      tap: null,
      toast: null,
      showTestTools: import.meta.env.DEV,
      testFullLog: readTestLog(deps.kv),
      sendsUsage: deps.sendsUsage ?? false,

      pickFirstLanguage(lang) {
        set({ data: { ...get().data, language: lang } });
      },
      toFirstStep(step) {
        set({ firstStep: step });
        track('first_open_step', { step });
      },
      finishFirstOpen(gender) {
        commit({ ...get().data, gender, isFirstOpen: false });
        // Onboarding showed the note: going on means yes, so the log is on from here.
        writeNotice(deps.kv);
        set({ view: 'today', testFullLog: readTestLog(deps.kv) });
        track('first_open_done', { gender });
        track('screen_viewed', { view: 'today' });
      },
      acceptUpdate() {
        writeNotice(deps.kv);
        set({ view: 'today', testFullLog: readTestLog(deps.kv) });
        track('update_accepted');
        track('screen_viewed', { view: 'today' });
      },

      openSheet(day, prayer) {
        if (!isEditable(day, get().today)) return;
        set({ sheet: { day, prayer } });
        track('sheet_opened', { days_back: back(day) });
      },
      // Only a dismissal comes here; picking a status closes the sheet itself.
      closeSheet() {
        if (!get().sheet) return;
        set({ sheet: null });
        track('sheet_closed_no_pick');
      },
      // Picking the status already set removes it. That is the undo.
      setStatus(day, prayer, status) {
        const { data, today: t } = get();
        if (!isEditable(day, t)) return;
        if (status === 'excused' && data.gender !== 'female') return; // R14: women only
        const cur = (data.days[day] ?? emptyDay())[prayer];
        saveEntry('status', day, prayer, { ...cur, status: cur.status === status ? null : status });
        // One tap and done: the sheet closes; the row shows what was saved.
        set({ sheet: null });
        track('prayer_logged', { days_back: back(day) });
      },
      // Never touches the status (R2).
      toggleSunnah(day, prayer) {
        const { data, today: t } = get();
        if (!isEditable(day, t)) return;
        const cur = (data.days[day] ?? emptyDay())[prayer];
        saveEntry('sunnah', day, prayer, { ...cur, sunnah: !cur.sunnah });
        track('sunnah_toggled', { days_back: back(day) });
      },
      undo() {
        const { toast, data } = get();
        if (!toast) return;
        set({ toast: null });
        const log = data.days[toast.day] ?? emptyDay();
        commit({ ...data, days: { ...data.days, [toast.day]: { ...log, [toast.prayer]: toast.prev } } });
        track('undo_used', { kind: toast.kind });
      },
      dismissToast() {
        set({ toast: null });
      },
      clearTap() {
        set({ tap: null });
      },

      go(view) {
        if (view === get().view) return;
        set({ view, sheet: null, tap: null, toast: null });
        if (view === 'month') track('month_view_opened');
        if (view !== 'first') track('screen_viewed', { view });
      },
      pickDay(day) {
        if (isFuture(day, get().today)) return;
        set({ selectedDay: day, tap: null });
        track('strip_day_picked', { days_back: back(day) });
        if (day !== get().today) track('backlog_used');
      },
      pickMonthDay(day) {
        set({ monthDay: day, tap: null });
        track('month_day_picked', { days_back: back(day) });
      },
      // Back to earlier months, never past the current one (R15).
      shiftMonth(by) {
        const { month } = get();
        const d = new Date(month.y, month.m + by, 1);
        const now = deps.now();
        if (d.getFullYear() * 12 + d.getMonth() > now.getFullYear() * 12 + now.getMonth()) return;
        set({ month: { y: d.getFullYear(), m: d.getMonth() }, monthDay: null });
        track('month_changed', { dir: by < 0 ? 'prev' : 'next' });
      },
      tick() {
        const k = dayKey(deps.now());
        if (k === get().today) return;
        const { selectedDay, today: old, sheet } = get();
        set({
          today: k,
          selectedDay: selectedDay === old ? k : selectedDay,
          // a sheet open on a day that just left the window must close
          sheet: sheet && isEditable(sheet.day, k) ? sheet : null,
        });
      },

      setLanguage(lang) {
        if (get().data.language === lang) return;
        commit({ ...get().data, language: lang });
        track('language_changed');
      },
      setGender(gender) {
        if (get().data.gender === gender) return;
        commit({ ...get().data, gender });
        track('gender_changed', { gender });
      },
      setTestFullLog(on) {
        try {
          deps.kv?.setItem(TEST_LOG_KEY, on ? '1' : '0');
        } catch {
          /* storage blocked: the switch just stays as it was */
        }
        set({ testFullLog: readTestLog(deps.kv) });
        // An event of its own, so the log goes now even when nothing else is waiting.
        track('test_log_switched', { on: get().testFullLog });
      },

      appOpened() {
        track('app_opened');
        const { view } = get();
        if (view === 'first') track('first_open_step', { step: 1 });
        else if (view === 'welcome') track('update_seen');
        else track('screen_viewed', { view });
      },
      trackError(message, source) {
        if (errorsSent >= 5) return;
        errorsSent++;
        track('app_error', { message: message.slice(0, 200), source: source.slice(0, 120) });
      },
      flushUsage() {
        void deps.usage.flush(get().data);
      },
      eventCounts() {
        return deps.usage.counts();
      },
      eventQueue() {
        return deps.usage.readQueue();
      },

      loadSample() {
        const { data, today: t } = get();
        commit({ ...data, days: { ...data.days, ...sampleDays(t, data.gender) } });
        set({ tap: null, toast: null });
      },
      wipeLog() {
        commit({ ...get().data, days: {} });
        set({ tap: null, toast: null });
      },
    };
  });
}

export const useAppStore = createAppStore();
