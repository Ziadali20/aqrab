// The five prayers of one day. Tap a prayer to pick its status (R1),
// tap Sunnah to tick it (R2). Read-only outside the 7-day window (R4).

import { useTranslation } from 'react-i18next';
import { isEditable } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import { PRAYERS, type DayKey, type Prayer, type PrayerEntry } from '../types';
import { STATUS_COLOR, tint } from './colors';

// One shared object, so the store selector returns the same value each time.
const EMPTY: PrayerEntry = { status: null, sunnah: false };

function PrayerRow({ day, prayer, readOnly }: { day: DayKey; prayer: Prayer; readOnly: boolean }) {
  const { t } = useTranslation();
  const entry = useAppStore((s) => s.data.days[day]?.[prayer] ?? EMPTY);
  const openSheet = useAppStore((s) => s.openSheet);
  const toggleSunnah = useAppStore((s) => s.toggleSunnah);
  const color = entry.status ? STATUS_COLOR[entry.status] : null;

  return (
    <div className={`flex items-center gap-2.5 rounded-2xl bg-card px-3 py-2.5 ${readOnly ? 'opacity-45' : ''}`}>
      <button
        type="button"
        className="flex min-h-11 flex-1 items-center gap-2.5"
        disabled={readOnly}
        onClick={() => openSheet(day, prayer)}
      >
        <span className="flex-1 text-start text-base font-medium">{t(`prayers.${prayer}`)}</span>
        {entry.status && color ? (
          <span
            className="inline-flex min-h-[30px] items-center whitespace-nowrap rounded-full px-3 text-xs"
            style={{ background: tint(color, 13), color }}
          >
            {t(`st.${entry.status}`)}
          </span>
        ) : (
          <span className="inline-flex min-h-[30px] items-center rounded-full bg-white/5 px-3 text-xs text-faint">+</span>
        )}
      </button>
      <button
        type="button"
        aria-pressed={entry.sunnah}
        disabled={readOnly}
        onClick={() => toggleSunnah(day, prayer)}
        className={`flex min-h-11 min-w-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11.5px] ${
          entry.sunnah ? 'bg-amber/20 text-amber-300' : 'bg-white/5 text-faint'
        }`}
      >
        <span>{t('sunnah')}</span>
        <span aria-hidden>{entry.sunnah ? '✓' : '·'}</span>
      </button>
    </div>
  );
}

export function PrayerList({ day }: { day: DayKey }) {
  const today = useAppStore((s) => s.today);
  const readOnly = !isEditable(day, today);
  return (
    <div className="flex flex-col gap-2">
      {PRAYERS.map((p) => (
        <PrayerRow key={p} day={day} prayer={p} readOnly={readOnly} />
      ))}
    </div>
  );
}
