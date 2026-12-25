// Saving and loading the log. R1 R9
//
// Every read and write is wrapped: private mode, a full disk or blocked
// storage must never crash the app. Bad data is cleaned field by field, so
// one broken entry does not lose the rest.

import { emptyDay, PRAYERS, STATUSES, type DayLog, type PrayerStatus, type SavedData } from '../types';
import { isDayKey } from './day';

// Same key as the single-file app, so testers keep their history.
export const DATA_KEY = 'aqrab.data.v1';
// Where an unreadable blob is kept, so a bug never silently erases a log.
export const CORRUPT_KEY = 'aqrab.data.corrupt';
export const CURRENT_VERSION = 1;

// The part of localStorage we use. Tests pass a fake.
export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function browserKV(): KV | null {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return null;
    const probe = '__aqrab_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return null;
  }
}

export function emptyData(): SavedData {
  return { version: 1, days: {}, language: 'ar', gender: null, isFirstOpen: true };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function cleanStatus(v: unknown): PrayerStatus | null {
  return (STATUSES as readonly unknown[]).includes(v) ? (v as PrayerStatus) : null;
}

function cleanDay(v: unknown): DayLog {
  const day = emptyDay();
  if (!isRecord(v)) return day;
  for (const p of PRAYERS) {
    const e = v[p];
    if (!isRecord(e)) continue;
    day[p] = { status: cleanStatus(e.status), sunnah: e.sunnah === true };
  }
  return day;
}

// Version 1, field by field. Anything unknown is dropped.
function cleanV1(d: Record<string, unknown>): SavedData {
  const out = emptyData();
  out.language = d.language === 'en' ? 'en' : 'ar';
  out.gender = d.gender === 'male' || d.gender === 'female' ? d.gender : null;
  out.isFirstOpen = d.isFirstOpen !== false;
  if (isRecord(d.days)) {
    for (const k of Object.keys(d.days)) {
      if (isDayKey(k)) out.days[k] = cleanDay(d.days[k]);
    }
  }
  return out;
}

// Upgrades older saved data to the current shape.
// To change the shape: bump CURRENT_VERSION, add a step that turns
// version N into N+1, and a test for it.
const STEPS: Record<number, (d: Record<string, unknown>) => Record<string, unknown>> = {
  // 1: (d) => ({ ...d, version: 2, newField: ... }),
};

export function migrate(input: unknown): SavedData {
  if (!isRecord(input)) return emptyData();
  let d = input;
  // Data saved before versions existed is treated as version 1.
  let v = typeof d.version === 'number' ? d.version : 1;
  while (v < CURRENT_VERSION) {
    const step = STEPS[v];
    if (!step) break;
    d = step(d);
    v++;
  }
  // A newer version than this app knows: keep what still fits.
  return cleanV1(d);
}

export function parseData(raw: string | null): { data: SavedData; corrupt: boolean } {
  if (!raw) return { data: emptyData(), corrupt: false };
  try {
    return { data: migrate(JSON.parse(raw)), corrupt: false };
  } catch {
    return { data: emptyData(), corrupt: true };
  }
}

export function loadData(kv: KV | null = browserKV()): SavedData {
  if (!kv) return emptyData();
  try {
    const raw = kv.getItem(DATA_KEY);
    const { data, corrupt } = parseData(raw);
    if (corrupt && raw) kv.setItem(CORRUPT_KEY, raw);
    return data;
  } catch {
    return emptyData();
  }
}

// Returns false when the save failed (storage full or blocked).
export function saveData(data: SavedData, kv: KV | null = browserKV()): boolean {
  if (!kv) return false;
  try {
    kv.setItem(DATA_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
