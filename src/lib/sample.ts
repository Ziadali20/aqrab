// 30 days of made-up data, for the hidden test tools only.
// Asr is the weakest on purpose. For women, days 7-11 are excused.

import { emptyDay, PRAYERS, type DayKey, type DayLog, type Gender } from '../types';
import { addDays } from './day';

export function sampleDays(today: DayKey, gender: Gender | null): Record<DayKey, DayLog> {
  const out: Record<DayKey, DayLog> = {};
  for (let i = 0; i < 30; i++) {
    const day = emptyDay();
    if (gender === 'female' && i >= 7 && i <= 11) {
      for (const p of PRAYERS) day[p].status = 'excused';
    } else {
      day.fajr.status = i % 3 === 0 ? 'missed' : i % 6 === 1 ? 'jamaah' : 'on_time';
      day.dhuhr.status = i % 11 === 0 ? 'missed' : 'on_time';
      day.asr.status = i % 2 === 0 ? 'missed' : 'late';
      day.maghrib.status = i % 4 === 0 ? 'jamaah' : i % 3 === 0 ? 'masjid' : 'on_time';
      day.isha.status = i % 5 === 0 ? 'late' : 'on_time';
      day.dhuhr.sunnah = i % 3 === 0;
    }
    out[addDays(today, -i)] = day;
  }
  return out;
}
