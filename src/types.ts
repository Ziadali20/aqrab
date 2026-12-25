// Shared types for the whole app.

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Prayer = (typeof PRAYERS)[number];

// One status per prayer (R1). Order here is the order in the status sheet:
// best to worst, as the client set it on 14 Dec 2026. Excused stays last.
export const STATUSES = ['masjid', 'jamaah', 'on_time', 'late', 'missed', 'excused'] as const;
export type PrayerStatus = (typeof STATUSES)[number];

// status null = not logged yet. Sunnah is separate and never affects a rate (R2).
export interface PrayerEntry {
  status: PrayerStatus | null;
  sunnah: boolean;
}

export type DayLog = Record<Prayer, PrayerEntry>;

// 'YYYY-MM-DD' in LOCAL time, never UTC. See lib/day.ts.
export type DayKey = string;

export type Language = 'ar' | 'en';
export type Gender = 'male' | 'female';

// The blob saved in localStorage.
export interface SavedData {
  version: 1;
  days: Record<DayKey, DayLog>;
  language: Language;
  gender: Gender | null; // decides only whether Excused is offered
  isFirstOpen: boolean;
}

export function emptyDay(): DayLog {
  return {
    fajr: { status: null, sunnah: false },
    dhuhr: { status: null, sunnah: false },
    asr: { status: null, sunnah: false },
    maghrib: { status: null, sunnah: false },
    isha: { status: null, sunnah: false },
  };
}
