// Usage counting. R11
//
// Sends behaviour, never content. What leaves the device: a device id, app
// version, language, gender, the event list, daily counts and the rate per
// prayer. Which prayer had which status on which day NEVER leaves the device.
//
// With no endpoint set, nothing is sent and no device id is created. Events
// are still counted on the device, so the Admin screen can show them.

import { PRAYERS, STATUSES, type DayKey, type Prayer, type PrayerStatus, type SavedData } from '../types';
import { tally, WINDOW, type Days } from './consistency';
import { dayKey, lastNDays } from './day';
import type { KV } from './storage';

export const EVENTS = [
  'app_opened',
  'prayer_logged',
  'language_changed',
  'backlog_used',
  'month_view_opened',
] as const;
export type UsageEventName = (typeof EVENTS)[number];

export interface UsageEvent {
  name: UsageEventName;
  at: string; // ISO time. Fine here: it is when, not which day's log.
  language: string;
}

export const DEVICE_KEY = 'aqrab.device.v1';
export const QUEUE_KEY = 'aqrab.queue.v1';
export const QUEUE_MAX = 500;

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
        else if (st === 'jamaah' || st === 'on_time' || st === 'late') prayed++;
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
    const r = tally(days, keys, p);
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
}

export function createUsage(env: UsageEnv) {
  let sending = false;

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

  function payload(data: SavedData, events: UsageEvent[]): Payload {
    const today = dayKey(env.now());
    return {
      device: deviceId(),
      app_version: env.appVersion,
      language: data.language,
      gender: data.gender,
      events,
      daily: dailyRows(data.days, 7, today),
      weekly: prayerRateRows(data.days, today),
    };
  }

  // Sends the queue. Removes only what was sent, so events added while the
  // request was out are not lost.
  async function flush(data: SavedData): Promise<void> {
    if (!env.endpoint || sending || !env.online()) return;
    const sent = readQueue();
    if (!sent.length) return;
    sending = true;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (env.apiKey) {
        headers.apikey = env.apiKey;
        // Old anon keys are JWTs and also go in Authorization. New publishable
        // keys (sb_publishable_...) are not JWTs and must not.
        if (env.apiKey.startsWith('eyJ')) headers.Authorization = `Bearer ${env.apiKey}`;
        headers.Prefer = 'return=minimal';
      }
      const res = await env.fetch(env.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload(data, sent)),
      });
      if (res.ok) writeQueue(readQueue().slice(sent.length));
    } catch {
      /* offline or server down: keep the queue for next time */
    } finally {
      sending = false;
    }
  }

  function track(name: UsageEventName, data: SavedData): Promise<void> {
    const q = readQueue();
    q.push({ name, at: env.now().toISOString(), language: data.language });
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
