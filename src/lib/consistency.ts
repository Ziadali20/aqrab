// Rates, day colour, and the weakest prayer. R3 R12 R13 R15
//
// How each status counts (CLAUDE.md, decision 3):
//   jamaah, on_time  in the total, prayed, on time
//   late             in the total, prayed, NOT on time
//   missed           in the total, not prayed
//   not logged       in the total, not prayed
//   excused          NOT in the total at all. Never a miss.

import { PRAYERS, type DayKey, type DayLog, type Prayer, type PrayerStatus } from '../types';
import { dayKey, lastNDays } from './day';

export const WINDOW = 30; // days in the consistency rate
export const WEAKEST_MIN_DAYS = 7; // days with a log before the weakest prayer shows

export type Days = Record<DayKey, DayLog>;

export function isPrayed(s: PrayerStatus | null): boolean {
  return s === 'jamaah' || s === 'on_time' || s === 'late';
}

export function isOnTime(s: PrayerStatus | null): boolean {
  return s === 'jamaah' || s === 'on_time';
}

export interface Tally {
  total: number;
  prayed: number;
  onTime: number;
  rate: number | null; // null when the total is 0
  onTimeRate: number | null;
}

// Counts over some days, for one prayer or all five.
export function tally(days: Days, keys: DayKey[], prayer?: Prayer): Tally {
  const list = prayer ? [prayer] : PRAYERS;
  let total = 0;
  let prayed = 0;
  let onTime = 0;
  for (const k of keys) {
    for (const p of list) {
      const st = days[k]?.[p].status ?? null;
      if (st === 'excused') continue; // leaves the total entirely
      total++;
      if (isPrayed(st)) prayed++;
      if (isOnTime(st)) onTime++;
    }
  }
  return {
    total,
    prayed,
    onTime,
    rate: total === 0 ? null : prayed / total,
    onTimeRate: total === 0 ? null : onTime / total,
  };
}

// R3: how many of the five were prayed on this day.
export function prayedCount(days: Days, k: DayKey): number {
  const log = days[k];
  if (!log) return 0;
  return PRAYERS.filter((p) => isPrayed(log[p].status)).length;
}

// The colour of a day in the week row and the calendar.
//   full     every counted prayer prayed
//   partial  some prayed
//   none     nothing prayed, or nothing logged
//   neutral  every prayer excused
export type DayState = 'full' | 'partial' | 'none' | 'neutral';

export function dayState(days: Days, k: DayKey): DayState {
  const log = days[k];
  if (!log) return 'none';
  let slots = 0;
  let prayed = 0;
  for (const p of PRAYERS) {
    const st = log[p].status;
    if (st === 'excused') continue;
    slots++;
    if (isPrayed(st)) prayed++;
  }
  if (slots === 0) return 'neutral';
  if (prayed === slots) return 'full';
  return prayed > 0 ? 'partial' : 'none';
}

export function hasAnyStatus(log: DayLog | undefined): boolean {
  return !!log && PRAYERS.some((p) => log[p].status !== null);
}

export interface Weakest {
  prayer: Prayer;
  rate: number;
  done: number;
  total: number;
  target: number; // one small next step: about 20% more, at least 1
}

// R13: the prayer with the lowest rate over the last 30 days.
// Null until 7 of those days hold a log. Also null when every prayer is at
// 100%, because "try for 30 of 30" when you already have it says nothing.
// Ties go to the earlier prayer of the day.
export function weakest(days: Days, today: DayKey = dayKey()): Weakest | null {
  const keys = lastNDays(WINDOW, today);
  const logged = keys.filter((k) => hasAnyStatus(days[k]));
  if (logged.length < WEAKEST_MIN_DAYS) return null;

  let best: Weakest | null = null;
  for (const p of PRAYERS) {
    const r = tally(days, keys, p);
    if (r.rate === null) continue;
    if (!best || r.rate < best.rate) {
      best = { prayer: p, rate: r.rate, done: r.prayed, total: r.total, target: 0 };
    }
  }
  if (!best || best.rate === 1) return null;
  best.target = best.done === 0 ? 1 : Math.min(best.total, Math.ceil(best.done * 1.2));
  return best;
}
