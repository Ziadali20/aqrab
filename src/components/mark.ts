import { emptyDay, type DayLog } from '../types';

// The mark: a full day, prayed well. Used on onboarding, Welcome and
// the admin sign-in.
export const MARK: DayLog = (() => {
  const d = emptyDay();
  d.fajr.status = 'masjid';
  d.dhuhr.status = 'jamaah';
  d.asr.status = 'on_time';
  d.maghrib.status = 'jamaah';
  d.isha.status = 'masjid';
  return d;
})();
