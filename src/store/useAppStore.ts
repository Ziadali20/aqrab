// All app state, and every change to it. Components read from here and call
// these actions; they never touch localStorage or the usage layer directly.

import { create } from 'zustand';
import { dayKey, isEditable } from '../lib/day';
import { sampleDays } from '../lib/sample';
import { browserKV, loadData, saveData, type KV } from '../lib/storage';
import { createUsage, type Usage, type UsageEvent, type UsageEventName } from '../lib/usage';
import { emptyDay, type DayKey, type Gender, type Language, type Prayer, type PrayerStatus, type SavedData } from '../types';
import { APP_VERSION } from '../version';

export type View = 'first' | 'today' | 'week' | 'month' | 'settings' | 'admin';

declare global {
  interface Window {
    AQRAB_ENDPOINT?: string;
    AQRAB_KEY?: string;
    AQRAB_SEND_IN_DEV?: boolean; // true in config.js to test sending from npm run dev
  }
}

interface AppState {
  data: SavedData;
  today: DayKey;
  view: View;
  firstStep: 1 | 2;
  weekDay: DayKey; // the day open on the Week tab
  month: { y: number; m: number }; // the month shown on the Month tab
  monthDay: DayKey | null; // the day picked in the calendar
  sheet: { day: DayKey; prayer: Prayer } | null; // the status picker
  versionTaps: number;
  showTestTools: boolean;
  sendsUsage: boolean; // an endpoint is set

  // first open (R14)
  pickFirstLanguage(lang: Language): void;
  toFirstStep(step: 1 | 2): void;
  finishFirstOpen(gender: Gender): void;

  // logging (R1 R2 R4)
  openSheet(day: DayKey, prayer: Prayer): void;
  closeSheet(): void;
  setStatus(day: DayKey, prayer: Prayer, status: PrayerStatus): void;
  toggleSunnah(day: DayKey, prayer: Prayer): void;

  // navigation
  go(view: View): void;
  pickWeekDay(day: DayKey): void;
  pickMonthDay(day: DayKey): void;
  shiftMonth(by: -1 | 1): void;
  tick(): void; // call often: moves to the new day at local midnight

  // settings (R8 R14)
  setLanguage(lang: Language): void;
  setGender(gender: Gender): void;
  tapVersion(): void;

  // usage counting (R11)
  appOpened(): void;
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

function defaultDeps(): Deps {
  const kv = browserKV();
  const w = typeof window !== 'undefined' ? window : undefined;
  const configured = typeof w?.AQRAB_ENDPOINT === 'string' ? w.AQRAB_ENDPOINT : '';
  // `npm run dev` never sends to the real table unless asked to, so local
  // testing and sample data stay out of real users' totals.
  const endpoint = import.meta.env.DEV && w?.AQRAB_SEND_IN_DEV !== true ? '' : configured;
  const usage = createUsage({
    kv,
    endpoint,
    apiKey: typeof w?.AQRAB_KEY === 'string' ? w.AQRAB_KEY : '',
    appVersion: APP_VERSION,
    fetch: (...args) => globalThis.fetch(...args),
    online: () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
    now: () => new Date(),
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
    function track(name: UsageEventName): void {
      void deps.usage.track(name, get().data);
    }

    return {
      data: initial,
      today,
      view: initial.isFirstOpen ? 'first' : 'today',
      firstStep: 1,
      weekDay: today,
      month: { y: n.getFullYear(), m: n.getMonth() },
      monthDay: null,
      sheet: null,
      versionTaps: 0,
      showTestTools: false,
      sendsUsage: deps.sendsUsage ?? false,

      pickFirstLanguage(lang) {
        set({ data: { ...get().data, language: lang } });
      },
      toFirstStep(step) {
        set({ firstStep: step });
      },
      finishFirstOpen(gender) {
        commit({ ...get().data, gender, isFirstOpen: false });
        set({ view: 'today' });
      },

      openSheet(day, prayer) {
        if (!isEditable(day, get().today)) return;
        set({ sheet: { day, prayer } });
      },
      closeSheet() {
        set({ sheet: null });
      },
      // Picking the status already set removes it. That is the undo.
      setStatus(day, prayer, status) {
        const { data, today: t } = get();
        if (!isEditable(day, t)) return;
        if (status === 'excused' && data.gender !== 'female') return; // R14: women only
        const log = data.days[day] ?? emptyDay();
        const cur = log[prayer];
        const next = { ...log, [prayer]: { ...cur, status: cur.status === status ? null : status } };
        commit({ ...data, days: { ...data.days, [day]: next } });
        set({ sheet: null });
        track('prayer_logged');
      },
      // Never touches the status (R2).
      toggleSunnah(day, prayer) {
        const { data, today: t } = get();
        if (!isEditable(day, t)) return;
        const log = data.days[day] ?? emptyDay();
        const cur = log[prayer];
        const next = { ...log, [prayer]: { ...cur, sunnah: !cur.sunnah } };
        commit({ ...data, days: { ...data.days, [day]: next } });
      },

      go(view) {
        set({ view, sheet: null });
        if (view === 'month') track('month_view_opened');
      },
      pickWeekDay(day) {
        set({ weekDay: day });
        if (day !== get().today) track('backlog_used');
      },
      pickMonthDay(day) {
        set({ monthDay: day });
      },
      // Back to earlier months, never past the current one (R15).
      shiftMonth(by) {
        const { month } = get();
        const d = new Date(month.y, month.m + by, 1);
        const now = deps.now();
        if (d.getFullYear() * 12 + d.getMonth() > now.getFullYear() * 12 + now.getMonth()) return;
        set({ month: { y: d.getFullYear(), m: d.getMonth() }, monthDay: null });
      },
      tick() {
        const k = dayKey(deps.now());
        if (k === get().today) return;
        const { weekDay, today: old, sheet } = get();
        set({
          today: k,
          weekDay: weekDay === old ? k : weekDay,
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
        commit({ ...get().data, gender });
      },
      tapVersion() {
        const taps = get().versionTaps + 1;
        set({ versionTaps: taps, showTestTools: get().showTestTools || taps >= 5 });
      },

      appOpened() {
        track('app_opened');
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
      },
      wipeLog() {
        commit({ ...get().data, days: {} });
      },
    };
  });
}

export const useAppStore = createAppStore();
