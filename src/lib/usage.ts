// Usage counting. R11
//
// What leaves the device: a random device id, app version, language, gender,
// the event list (with small details such as which screen), daily counts, the
// rate per prayer, and the device context (phone type, browser, installed or
// not, screen size, time zone, load time). Extended on 25 Dec 2026 for Ali,
// who wants as much as possible to learn how to improve the app.
// Which prayer had which status on which day (the `log` field) is sent in
// this TEST VERSION only (25 Dec 2026, Ziad's call): on by default once
// onboarding is finished, where a note says that continuing means yes. Off
// for people who started before the note, until they tap Continue on the
// Welcome screen, which shows it once. The dev-only test tools change it
// (TEST_LOG_KEY). It is religious practice, sensitive data under Egypt's Law
// 151/2020: before real users this must become an explicit yes the user gives (a consent screen).
//
// With no endpoint set, nothing is sent and no device id is created. Events
// are still counted on the device, so the Admin screen can show them.

import { PRAYERS, STATUSES, type DayKey, type Prayer, type PrayerStatus, type SavedData } from '../types';
import { isPrayed, tally, WINDOW, type Days } from './consistency';
import type { UsageContext } from './context';
import { dayKey, lastNDays } from './day';
import type { KV } from './storage';

export const EVENTS = [
  'app_opened',
  'prayer_logged',
  'language_changed',
  'backlog_used',
  'month_view_opened',
  // 25 Dec 2026: how the app is used. Details go in `props`, never a status.
  'screen_viewed', // props.view: today | month | settings
  'first_open_step', // props.step: 1 | 2 (where new users stop)
  'first_open_done',
  'update_seen', // Welcome shown to someone who started before the note
  'update_accepted', // they tapped Continue
  'sheet_opened', // props.days_back: 0 = today
  'sheet_closed_no_pick', // opened the list, then left without choosing
  'sunnah_toggled',
  'undo_used', // props.kind: status | sunnah
  'strip_day_picked', // props.days_back
  'month_changed', // props.dir: prev | next
  'month_day_picked', // props.days_back
  'gender_changed',
  'app_error', // props.message, props.source: crash details, no user data
  'test_log_switched', // props.on: the hidden test switch; sends the log at once
] as const;
export type UsageEventName = (typeof EVENTS)[number];

export type EventProps = Record<string, string | number | boolean>;

export interface UsageEvent {
  name: UsageEventName;
  at: string; // ISO time. Fine here: it is when, not which day's log.
  language: string;
  props?: EventProps;
}

// Keeps details small, so one bad value cannot bloat a row.
export function cleanProps(p: EventProps | undefined): EventProps | undefined {
  if (!p) return undefined;
  const out: EventProps = {};
  for (const [k, v] of Object.entries(p).slice(0, 6)) {
    out[k.slice(0, 32)] = typeof v === 'string' ? v.slice(0, 200) : v;
  }
  return Object.keys(out).length ? out : undefined;
}

export const DEVICE_KEY = 'aqrab.device.v1';
export const QUEUE_KEY = 'aqrab.queue.v1';
export const QUEUE_MAX = 500;
export const TEST_LOG_KEY = 'aqrab.testFullLog.v1'; // the switch in the dev-only test tools: '1' on, '0' off, none = see the next key
export const TEST_LOG_NOTICE_KEY = 'aqrab.testLogNotice.v1'; // '1' = finished onboarding with the note, so the log is on

// ---------- what gets sent ----------

export interface DailyRow {
  date: DayKey;
  installs: number;
  active_devices: number;
  prayers_logged: number;
  prayed: number;
  missed: number;
  excused: number;
}

// One row per day: counts only, no prayer names.
export function dailyRows(days: Days, n: number, today: DayKey = dayKey()): DailyRow[] {
  return lastNDays(n, today).map((k) => {
    const log = days[k];
    let prayed = 0;
    let missed = 0;
    let excused = 0;
    if (log) {
      for (const p of PRAYERS) {
        const st = log[p].status;
        if (st === 'excused') excused++;
        else if (isPrayed(st)) prayed++;
        else if (st === 'missed') missed++;
      }
    }
    return {
      date: k,
      installs: 0,
      active_devices: log ? 1 : 0,
      prayers_logged: prayed + missed,
      prayed,
      missed,
      excused,
    };
  });
}

export interface PrayerRateRow {
  prayer: Prayer; // a fixed id, never the translated name
  prayed_rate: number; // 0-100
  on_time_rate: number;
}

// Rate per prayer over the last 30 days, worked out on the device.
export function prayerRateRows(days: Days, today: DayKey = dayKey()): PrayerRateRow[] {
  const keys = lastNDays(WINDOW, today);
  return PRAYERS.map((p) => {
    const r = tally(days, keys, p, today);
    return {
      prayer: p,
      prayed_rate: r.rate === null ? 0 : Math.round(r.rate * 100),
      on_time_rate: r.onTimeRate === null ? 0 : Math.round(r.onTimeRate * 100),
    };
  });
}

// How many times each status was chosen, all time. For Admin only; not sent.
export function statusMix(days: Days): { status: PrayerStatus; count: number }[] {
  const c = new Map<PrayerStatus, number>();
  for (const log of Object.values(days)) {
    for (const p of PRAYERS) {
      const st = log[p].status;
      if (st) c.set(st, (c.get(st) ?? 0) + 1);
    }
  }
  return STATUSES.filter((s) => c.has(s)).map((s) => ({ status: s, count: c.get(s)! }));
}

export interface Payload {
  device: string;
  app_version: string;
  language: string;
  gender: string | null;
  events: UsageEvent[];
  daily: DailyRow[];
  weekly: PrayerRateRow[];
  context?: UsageContext; // needs the `context` column: supabase/2026-12-25-usage-context.sql
  log?: FullLog; // TESTING ONLY, see the top of this file. Needs the `log` column.
}

// The full log for testing: each day's five prayers, last FULL_LOG_DAYS days.
export const FULL_LOG_DAYS = 30;
export type FullLog = Record<DayKey, Record<Prayer, { status: PrayerStatus | null; sunnah: boolean }>>;

export function fullLog(days: Days, today: DayKey = dayKey()): FullLog {
  const out: FullLog = {};
  for (const k of lastNDays(FULL_LOG_DAYS, today)) {
    const log = days[k];
    if (!log) continue;
    out[k] = Object.fromEntries(PRAYERS.map((p) => [p, { status: log[p].status, sunnah: log[p].sunnah }])) as FullLog[DayKey];
  }
  return out;
}

// ---------- the counter ----------

export interface UsageEnv {
  kv: KV | null;
  endpoint: string; // '' = never send
  apiKey: string; // Supabase anon key, optional
  appVersion: string;
  fetch: typeof fetch;
  online: () => boolean;
  now: () => Date;
  context?: () => UsageContext | null; // the device context, read when sending
  sendFullLog?: () => boolean; // TESTING ONLY: true only in `npm run dev` with the test switch
}

export function createUsage(env: UsageEnv) {
  let sending = false;
  // Until the `context` / `log` columns are added in Supabase, the server
  // refuses rows that carry them. Then we send without them, so counting
  // keeps working.
  let contextRefused = false;
  let logRefused = false;

  function readQueue(): UsageEvent[] {
    try {
      const q: unknown = JSON.parse(env.kv?.getItem(QUEUE_KEY) ?? '[]');
      return Array.isArray(q) ? (q as UsageEvent[]) : [];
    } catch {
      return [];
    }
  }

  function writeQueue(q: UsageEvent[]): void {
    try {
      env.kv?.setItem(QUEUE_KEY, JSON.stringify(q.slice(-QUEUE_MAX)));
    } catch {
      /* storage full: drop silently, counting must never break the app */
    }
  }

  // Only ever called when there is an endpoint.
  function deviceId(): string {
    try {
      let v = env.kv?.getItem(DEVICE_KEY);
      if (!v) {
        v = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(16) + Math.random().toString(16).slice(2);
        env.kv?.setItem(DEVICE_KEY, v);
      }
      return v;
    } catch {
      return 'unknown';
    }
  }

  function payload(data: SavedData, events: UsageEvent[], withContext: boolean, withLog: boolean): Payload {
    const today = dayKey(env.now());
    const p: Payload = {
      device: deviceId(),
      app_version: env.appVersion,
      language: data.language,
      gender: data.gender,
      events,
      daily: dailyRows(data.days, 7, today),
      weekly: prayerRateRows(data.days, today),
    };
    if (withContext) {
      let c: UsageContext | null = null;
      try {
        c = env.context?.() ?? null;
      } catch {
        c = null;
      }
      if (c) p.context = c;
    }
    if (withLog) p.log = fullLog(data.days, today);
    return p;
  }

  // Sends the queue. Removes only what was sent, so events added while the
  // request was out are not lost: they go right after it, with the newest data,
  // so a fast last tap does not wait for the next time the app is opened.
  let latest: SavedData | null = null;
  async function flush(data: SavedData): Promise<void> {
    latest = data;
    if (!env.endpoint || sending || !env.online()) return;
    const sent = readQueue();
    if (!sent.length) return;
    sending = true;
    let more = false;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (env.apiKey) {
        headers.apikey = env.apiKey;
        // Old anon keys are JWTs and also go in Authorization. New publishable
        // keys (sb_publishable_...) are not JWTs and must not.
        if (env.apiKey.startsWith('eyJ')) headers.Authorization = `Bearer ${env.apiKey}`;
        headers.Prefer = 'return=minimal';
      }
      const wantLog = () => !logRefused && env.sendFullLog?.() === true;
      const post = () =>
        env.fetch(env.endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload(data, sent, !contextRefused && !!env.context, wantLog())),
        });
      let res = await post();
      // A missing column: drop that field and try again (at most twice).
      for (let i = 0; i < 2 && !res.ok && res.status === 400; i++) {
        const text = await res.text().catch(() => '');
        const ctx = /'context'|"context"|\bcontext\b column/i.test(text) && !contextRefused && !!env.context;
        const log = /'log'|"log"|\blog\b column/i.test(text) && wantLog();
        if (!ctx && !log) break;
        if (ctx) contextRefused = true;
        if (log) logRefused = true;
        res = await post();
      }
      if (res.ok) {
        const rest = readQueue().slice(sent.length);
        writeQueue(rest);
        // If the phone could not save the shorter queue, stop: going on would
        // send the same events again and again.
        more = rest.length > 0 && readQueue().length === rest.length;
      }
    } catch {
      /* offline or server down: keep the queue for next time */
    } finally {
      sending = false;
    }
    if (more) return flush(latest);
  }

  function track(name: UsageEventName, data: SavedData, props?: EventProps): Promise<void> {
    const q = readQueue();
    const e: UsageEvent = { name, at: env.now().toISOString(), language: data.language };
    const clean = cleanProps(props);
    if (clean) e.props = clean;
    q.push(e);
    writeQueue(q);
    return flush(data);
  }

  // Event totals, for the Admin screen.
  function counts(): Partial<Record<UsageEventName, number>> {
    const out: Partial<Record<UsageEventName, number>> = {};
    for (const e of readQueue()) out[e.name] = (out[e.name] ?? 0) + 1;
    return out;
  }

  return { track, flush, counts, readQueue, sending: () => sending };
}

export type Usage = ReturnType<typeof createUsage>;
