// Home's day strip: 4 days back, today, and 2 greyed days ahead that cannot
// be tapped — 7 in all (25 Dec 2026). They fit on the screen, so nothing
// scrolls. No reminder dots. Older days are logged from Month.

import { dateLocale, fmtNum } from '../i18n';
import { isFuture, keyToDate, stripDays } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import { Ring } from './Ring';

export function DayStrip() {
  const today = useAppStore((s) => s.today);
  const days = useAppStore((s) => s.data.days);
  const lang = useAppStore((s) => s.data.language);
  const selected = useAppStore((s) => s.selectedDay);
  const pick = useAppStore((s) => s.pickDay);

  const loc = dateLocale(lang);
  return (
    <div className="grid grid-cols-7 pt-1 pb-1">
      {stripDays(today).map((k) => {
        const d = keyToDate(k);
        const fut = isFuture(k, today);
        const isToday = k === today;
        const isSel = k === selected && !isToday;
        return (
          <button
            key={k}
            type="button"
            disabled={fut}
            aria-pressed={k === selected}
            aria-label={d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}
            onClick={() => pick(k)}
            className="flex min-w-0 flex-col items-center gap-[5px] py-1"
          >
            <span className={`text-[10.5px] leading-none font-light ${fut ? 'text-disabled' : 'text-muted'}`}>
              {d.toLocaleDateString(loc, { weekday: lang === 'ar' ? 'narrow' : 'short' })}
            </span>
            <span className={fut ? 'opacity-60' : ''}>
              <Ring log={fut ? undefined : days[k]} size={36} thickness={12.5} gap={6.5} outline={isToday} />
            </span>
            <span
              className={`rounded-full px-[7px] py-[2px] text-[12px] leading-none ${
                isSel ? 'bg-accent font-medium text-white'
                : isToday ? 'font-semibold text-ink'
                : fut ? 'font-light text-disabled' : 'text-ink2'
              }`}
            >
              {fmtNum(d.getDate(), lang)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
