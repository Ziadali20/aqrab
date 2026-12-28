// Day keys, the day strip on Home, the Saturday-to-Friday week (Month
// columns), and the 7-day edit window. R4 R15
//
// A day key is 'YYYY-MM-DD' in LOCAL time. Build it from getFullYear,
// getMonth and getDate. Never use toISOString: that is UTC, so a prayer
// logged at 00:30 in Cairo would land on the day before.

import type { DayKey } from '../types';


export function dayKey(d: Date = new Date()): DayKey {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function isDayKey(k: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(k);
}

// Local midnight of that day.
export function keyToDate(k: DayKey): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1);
}

export function addDays(k: DayKey, n: number): DayKey {
  const d = keyToDate(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

// Whole days from b to a. Rounded, so a daylight-saving hour does not matter.
export function daysBetween(a: DayKey, b: DayKey): number {
  return Math.round((keyToDate(a).getTime() - keyToDate(b).getTime()) / 86400000);
}

// The n days ending on `end`, oldest first.
export function lastNDays(n: number, end: DayKey = dayKey()): DayKey[] {
  const out: DayKey[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(addDays(end, -i));
  return out;
}

// R4 (changed 22 Dec 2026): any day up to today. Never a future day.
export function isEditable(k: DayKey, today: DayKey = dayKey()): boolean {
  return daysBetween(today, k) >= 0;
}

export function isFuture(k: DayKey, today: DayKey = dayKey()): boolean {
  return daysBetween(today, k) < 0;
}

// R7: the week runs Saturday to Friday. getDay(): Sun=0 ... Fri=5, Sat=6.
export function weekStartSat(k: DayKey): DayKey {
  const back = (keyToDate(k).getDay() + 1) % 7; // Sat -> 0, Sun -> 1, Fri -> 6
  return addDays(k, -back);
}

export function currentWeekDays(today: DayKey = dayKey()): DayKey[] {
  const start = weekStartSat(today);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

// The day strip on Home: the last 30 days, today, and 2 days ahead,
// oldest first. The days ahead are shown greyed so today is not stuck
// at the very edge; they can never be picked.
// Home's day strip (25 Dec 2026; it was 30 back and 2 ahead): 7 days in
// all — the 4 days before today, today, then 2 greyed days ahead, oldest
// first. Older days are logged from Month.
export const STRIP_DAYS = 31; // today and the 30 days before it
export const STRIP_AHEAD = 2;

export function stripDays(today: DayKey = dayKey()): DayKey[] {
  return [...lastNDays(STRIP_DAYS, today), ...Array.from({ length: STRIP_AHEAD }, (_, i) => addDays(today, i + 1))];
}
