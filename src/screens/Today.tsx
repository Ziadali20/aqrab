// Home. Pick a day on the strip; that day's ring and prayers sit right under it.
// R3 (x of 5), R4 (fix the last 7 days), R12 (consistency, on time), R13 (weakest).

import { useTranslation } from 'react-i18next';
import { DayStrip } from '../components/DayStrip';
import { PrayerList } from '../components/PrayerRow';
import { Ring } from '../components/Ring';
import { dateLocale, fmtNum, fmtPct } from '../i18n';
import { dayCount, nextUnlogged, tally, weakest, WINDOW } from '../lib/consistency';
import { hijriDate } from '../lib/hijri';
import { keyToDate, lastNDays } from '../lib/day';
import { useAppStore } from '../store/useAppStore';

export function Today() {
  const { t } = useTranslation();
  const today = useAppStore((s) => s.today);
  const day = useAppStore((s) => s.selectedDay);
  const days = useAppStore((s) => s.data.days);
  const lang = useAppStore((s) => s.data.language);
  const pickDay = useAppStore((s) => s.pickDay);

  const loc = dateLocale(lang);
  const todayDate = keyToDate(today);
  const c = dayCount(days, day);
  const next = day === today ? nextUnlogged(days[day]) : null;
  const r = tally(days, lastNDays(WINDOW, today), undefined, today);
  const w = weakest(days, today);

  return (
    <div className="flex flex-col">
      <header className="flex items-start justify-between">
        <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.4px]">{lang === 'ar' ? 'أقرب' : 'Aqrab'}</h1>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-[13px]">{todayDate.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <span className="text-[12px] font-light text-muted">{hijriDate(todayDate, lang)}</span>
        </div>
      </header>

      <div className="mt-4">
        <DayStrip />
      </div>

      {/* The picked day: the ring is the glance, the rows are the detail. */}
      <section className="surface mt-3.5 overflow-hidden" aria-label={keyToDate(day).toLocaleDateString(loc, { dateStyle: 'full' })}>
        <div className="flex items-center gap-3.5 px-5 py-3.5">
          <Ring log={days[day]} size={64} thickness={14} gap={4} track="var(--color-line)" />
          <div className="flex flex-col items-start gap-[2px]">
            <span className="text-[12.5px] leading-snug font-light text-muted">
              {day === today ? t('todayLbl') : keyToDate(day).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}
            </span>
            <span className="text-[21px] leading-[1.2] font-medium tracking-[-0.4px]">
              {c.total === 0 ? t('allExcused') : t('ofDay', { a: fmtNum(c.prayed, lang), b: fmtNum(c.total, lang) })}
            </span>
            {day !== today ? (
              <button type="button" onClick={() => pickDay(today)} className="-my-1 py-1 text-[12.5px] leading-snug font-medium text-accent">
                {t('backToToday')}
              </button>
            ) : (
              next && <span className="text-[12.5px] leading-snug font-light text-muted">{t('nextPrayer', { p: t(`prayers.${next}`) })}</span>
            )}
          </div>
        </div>
        <PrayerList day={day} />
      </section>

      {/* The last 30 days, apart from the picked day. */}
      <section className="surface mt-3.5 px-5 py-4">
        <div className="flex gap-7">
          <div className="flex flex-col gap-0.5">
            <span className="text-[24px] leading-[1.1] font-medium tracking-[-0.6px]">{fmtPct(r.rate, lang)}</span>
            <span className="text-[12px] font-light text-muted">{t('consistency')}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[24px] leading-[1.1] font-medium tracking-[-0.6px]">{fmtPct(r.onTimeRate, lang)}</span>
            <span className="text-[12px] font-light text-muted">{t('onTimeLbl')}</span>
          </div>
        </div>
        {w && (
          <p className="mt-3 text-[13px] leading-[1.75] font-light text-ink2">
            {t('weak', {
              p: t(`prayers.${w.prayer}`),
              d: fmtNum(w.done, lang),
              t: fmtNum(w.total, lang),
              g: fmtNum(w.target, lang),
            })}
          </p>
        )}
      </section>
    </div>
  );
}
