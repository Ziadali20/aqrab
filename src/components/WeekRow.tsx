// This week, Saturday to Friday, each day coloured by how much was prayed. R7
// Future days are dimmed and cannot be tapped.

import { dateLocale } from '../i18n';
import { dayState } from '../lib/consistency';
import { currentWeekDays, isFuture, keyToDate } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import type { DayKey } from '../types';
import { dayColor, dayInk } from './colors';

export function WeekRow({ selected, onPick }: { selected: DayKey; onPick: (k: DayKey) => void }) {
  const today = useAppStore((s) => s.today);
  const days = useAppStore((s) => s.data.days);
  const lang = useAppStore((s) => s.data.language);

  return (
    <div className="flex gap-1.5">
      {currentWeekDays(today).map((k) => {
        const fut = isFuture(k, today);
        const st = fut ? 'none' : dayState(days, k);
        const d = keyToDate(k);
        return (
          <button
            key={k}
            type="button"
            disabled={fut}
            aria-pressed={k === selected}
            aria-label={d.toLocaleDateString(dateLocale(lang), { weekday: 'long', day: 'numeric' })}
            onClick={() => onPick(k)}
            className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-px rounded-xl text-[11px] ${
              k === selected ? 'outline-2 outline-offset-1 outline-white/75' : ''
            } ${fut ? 'opacity-30' : ''}`}
            style={{ background: dayColor(st), color: dayInk(st) }}
          >
            <span>{d.toLocaleDateString(dateLocale(lang), { weekday: 'narrow' })}</span>
            <span className="text-[10px] opacity-75">{d.getDate()}</span>
          </button>
        );
      })}
    </div>
  );
}
