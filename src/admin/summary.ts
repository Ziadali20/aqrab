// The shape aqrab_admin_summary returns, and the sums worked out from it.

import { addDays, daysBetween } from '../lib/day';
import type { Prayer } from '../types';

export interface DayValue {
  date: string;
  value: number;
}

export interface DayOutcome {
  date: string;
  prayed: number;
  missed: number;
  excused: number;
  devices: number; // devices that logged anything that day
}

export interface KeyValue {
  key: string;
  value: number;
}

export interface Summary {
  days: number;
  tz: string;
  since: string;
  today: string;
  devices_all_time: number;
  devices_in_range: number;
  pings_in_range: number;
  active_per_day: DayValue[];
  new_per_day: DayValue[];
  outcomes_per_day: DayOutcome[];
  prayer_rates: { prayer: Prayer; prayed_rate: number; on_time_rate: number; devices: number }[];
  gender: KeyValue[];
  language: KeyValue[];
  versions: KeyValue[];
  events: KeyValue[];
}

// One row per device, from aqrab_admin_devices. A device is a random id.
export interface DeviceRow {
  device: string;
  first_seen: string; // ISO time
  last_seen: string;
  reports: number;
  app_version: string | null;
  language: string | null;
  gender: string | null;
  opens: number;
  prayers_logged: number;
  platform?: string | null; // from the device context, 25 Dec 2026
  browser?: string | null;
  installed?: boolean | null;
}

export interface DeviceList {
  total: number;
  devices: DeviceRow[];
}

// The shape aqrab_admin_insights returns (25 Dec 2026): how the app is used.
export interface Insights {
  days: number;
  // added later in the day (25 Dec 2026): optional, so an older database still works
  devices_seen?: number;
  returning?: number; // devices seen on 2 or more days
  avg_days_seen?: number | null;
  per_device?: { opens: number | null; logs: number | null };
  log_hours?: KeyValue[]; // key '0'..'23', the phone's own time
  funnel: { step1: number; step2: number; done: number };
  screens: KeyValue[];
  logging: {
    sheet_opened: number;
    closed_no_pick: number;
    prayer_logged: number;
    sunnah_toggled: number;
    undo_status: number;
    undo_sunnah: number;
  };
  how_late: KeyValue[];
  navigation: {
    month_opened: number;
    month_prev: number;
    month_next: number;
    month_day: number;
    strip_day: number;
    language: number;
    gender: number;
  };
  context_devices: number;
  platform: KeyValue[];
  browser: KeyValue[];
  installed: KeyValue[];
  screen: KeyValue[];
  timezone: KeyValue[];
  locale: KeyValue[];
  load_ms: { median: number | null; p90: number | null; n: number } | null;
  errors: { message: string; source: string; count: number; devices: number; last_at: string }[];
  // TESTING ONLY: from `npm run dev` with AQRAB_TEST_FULL_LOG
  test_log: {
    devices: number;
    cells: { prayer: Prayer; status: string; value: number }[];
    sunnah: KeyValue[];
    per_day?: { date: string; status: string; value: number }[];
    by_device?: { device: string; days: number; prayed: number; counted: number; sunnah: number; last_day: string }[];
  };
}

// A part of a whole, or null when the whole is 0.
export function share(part: number, whole: number): number | null {
  return whole > 0 ? Math.min(1, part / whole) : null;
}

// Every day from `since` to `today`, with 0 where nothing came in.
export function fillDays(since: string, today: string, rows: DayValue[]): DayValue[] {
  const n = daysBetween(today, since) + 1;
  if (n <= 0 || n > 400) return rows;
  const by = new Map(rows.map((r) => [r.date, r.value]));
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(since, i);
    return { date: d, value: by.get(d) ?? 0 };
  });
}

// Prayed as a share of the prayers that count: five per device per logged
// day, minus excused (CLAUDE.md, decision 3). Unlogged prayers on a logged
// day count as not prayed. Null when there is nothing to count.
export function prayedShare(rows: Pick<DayOutcome, 'prayed' | 'excused' | 'devices'>[]): number | null {
  let prayed = 0;
  let total = 0;
  for (const r of rows) {
    prayed += r.prayed;
    total += r.devices * 5 - r.excused;
  }
  return total > 0 ? Math.min(1, prayed / total) : null;
}

export function sumBy<T>(rows: T[], f: (r: T) => number): number {
  return rows.reduce((a, r) => a + f(r), 0);
}

// The last value, or 0.
export function lastValue(rows: DayValue[]): number {
  return rows.length ? rows[rows.length - 1]!.value : 0;
}

export interface Finding {
  tone: 'problem' | 'look'; // something broken, or something worth a look
  text: string;
  tab: 'prayers' | 'usage' | 'quality'; // where the details are
}

const NAME = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };

// What to look at first, worst first. Only plain facts from the numbers.
export function findings(s: Summary, ins: Insights | null): Finding[] {
  const out: Finding[] = [];
  if (ins) {
    const errors = sumBy(ins.errors, (e) => e.count);
    if (errors) out.push({ tone: 'problem', tab: 'quality', text: `The app had ${errors} ${errors === 1 ? 'error' : 'errors'}` });
    const p90 = ins.load_ms?.p90 ?? 0;
    if (p90 > 3000) out.push({ tone: 'problem', tab: 'quality', text: `The app is slow for some phones: ${(p90 / 1000).toFixed(1)} s to load` });
    const { step1, done } = ins.funnel;
    if (step1 > done) out.push({ tone: 'look', tab: 'usage', text: `${step1 - done} of ${step1} new users did not finish onboarding` });
  }
  // "Lowest" needs something to compare with.
  const low = [...s.prayer_rates].sort((x, y) => x.prayed_rate - y.prayed_rate);
  if (low.length > 1 && low[0]!.prayed_rate < low[low.length - 1]!.prayed_rate)
    out.push({ tone: 'look', tab: 'prayers', text: `${NAME[low[0]!.prayer]} is prayed least: ${low[0]!.prayed_rate}%` });
  if (ins && ins.logging.sheet_opened >= 10 && ins.logging.closed_no_pick / ins.logging.sheet_opened >= 0.15)
    out.push({
      tone: 'look', tab: 'usage',
      text: `The status list was closed without a choice ${ins.logging.closed_no_pick} of ${ins.logging.sheet_opened} times`,
    });
  return out;
}
