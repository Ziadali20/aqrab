// The month calendar: seven columns Saturday to Friday, one row per week,
// each day one colour. R15

import { useTranslation } from 'react-i18next';
import { dateLocale } from '../i18n';
import { dayState } from '../lib/consistency';
import { addDays, dayKey, isFuture, keyToDate } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import type { DayKey } from '../types';
import { dayColor, dayInk } from './colors';

const A_SATURDAY = '2026-11-28'; // any Saturday, for the column names

export function monthKeys(y: number, m: number): DayKey[] {
  const n = new Date(y, m + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => dayKey(new Date(y, m, i + 1)));
}

export function Calendar({ keys }: { keys: DayKey[] }) {
  const { t } = useTranslation();
  const today = useAppStore((s) => s.today);
  const days = useAppStore((s) => s.data.days);
  const lang = useAppStore((s) => s.data.language);
  const selected = useAppStore((s) => s.monthDay);
  const pick = useAppStore((s) => s.pickMonthDay);

  const first = keys[0];
  const blanks = first ? (keyToDate(first).getDay() + 1) % 7 : 0; // Saturday = 0

  return (
    <div>
      <div className="grid grid-cols-7 gap-[5px]">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={`h${i}`} className="min-w-0 overflow-hidden pb-0.5 text-center text-[9.5px] whitespace-nowrap text-faint">
            {keyToDate(addDays(A_SATURDAY, i)).toLocaleDateString(dateLocale(lang), { weekday: 'short' })}
          </div>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <div key={`b${i}`} />
        ))}
        {keys.map((k) => {
          const fut = isFuture(k, today);
          const st = fut ? 'none' : dayState(days, k);
          const ring =
            k === selected ? 'shadow-[0_0_0_2px_rgb(255_255_255/0.85)]'
            : k === today ? 'shadow-[inset_0_0_0_2px_rgb(255_255_255/0.45)]'
            : '';
          return (
            <button
              key={k}
              type="button"
              disabled={fut}
              aria-pressed={k === selected}
              aria-label={keyToDate(k).toLocaleDateString(dateLocale(lang), { dateStyle: 'long' })}
              onClick={() => pick(k)}
              className={`flex aspect-square w-full min-w-0 items-center justify-center rounded-[11px] p-0 text-[12.5px] ${ring} ${fut ? 'opacity-20' : ''}`}
              style={{ background: dayColor(st), color: dayInk(st) }}
            >
              {keyToDate(k).getDate()}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-faint">
        <Legend color={dayColor('full')} label={t('legFull')} />
        <Legend color={dayColor('partial')} label={t('legPart')} />
        <Legend color={dayColor('none')} label={t('legNone')} />
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <i className="block size-2.5 rounded-[3px]" style={{ background: color }} />
      {label}
    </span>
  );
}
