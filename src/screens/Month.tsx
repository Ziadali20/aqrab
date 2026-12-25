// The month as a grid of day rings. Tap a day to see and fix its prayers.
// The colour legend lives here, and each prayer's rate this month. R15

import { useTranslation } from 'react-i18next';
import { STATUS_FILL } from '../components/colors';
import { PrayerList } from '../components/PrayerRow';
import { RateRing, Ring } from '../components/Ring';
import { dateLocale, fmtNum, fmtPct } from '../i18n';
import { dayCount, tally } from '../lib/consistency';
import { hijriSpan } from '../lib/hijri';
import { addDays, dayKey, isEditable, isFuture, keyToDate } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import { PRAYERS, STATUSES, type DayKey } from '../types';

const A_SATURDAY = '2026-11-28'; // any Saturday, for the column names

export function monthKeys(y: number, m: number): DayKey[] {
  const n = new Date(y, m + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => dayKey(new Date(y, m, i + 1)));
}


export function Month() {
  const { t } = useTranslation();
  const today = useAppStore((s) => s.today);
  const days = useAppStore((s) => s.data.days);
  const lang = useAppStore((s) => s.data.language);
  const gender = useAppStore((s) => s.data.gender);
  const { y, m } = useAppStore((s) => s.month);
  const picked = useAppStore((s) => s.monthDay);
  const pick = useAppStore((s) => s.pickMonthDay);
  const shift = useAppStore((s) => s.shiftMonth);

  const loc = dateLocale(lang);
  const keys = monthKeys(y, m);
  const now = keyToDate(today);
  const atNow = y === now.getFullYear() && m === now.getMonth();
  const first = keys[0]!;
  const blanks = (keyToDate(first).getDay() + 1) % 7; // Saturday = 0
  const back = lang === 'ar' ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7';
  const fwd = lang === 'ar' ? 'm15 5-7 7 7 7' : 'm9 5 7 7-7 7';

  return (
    <div className="flex flex-col">
      <header className="flex items-center justify-between">
        <ArrowButton label={t('prevMonth')} path={back} onClick={() => shift(-1)} />
        <div className="flex flex-col items-center gap-0.5">
          <h1 className="text-[19px] font-medium">{new Date(y, m, 1).toLocaleDateString(loc, { month: 'long', year: 'numeric' })}</h1>
          <span className="text-[11.5px] font-light text-muted">{hijriSpan(keyToDate(first), keyToDate(keys[keys.length - 1]!), lang)}</span>
        </div>
        <ArrowButton label={t('nextMonth')} path={fwd} disabled={atNow} onClick={() => shift(1)} />
      </header>

      <section className="surface mt-[18px] px-3 pt-[18px] pb-3.5">
        <div className="grid grid-cols-7 gap-1 pb-2.5">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="min-w-0 overflow-hidden text-center text-[10.5px] font-light whitespace-nowrap text-muted">
              {keyToDate(addDays(A_SATURDAY, i)).toLocaleDateString(loc, { weekday: lang === 'ar' ? 'narrow' : 'short' })}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-x-1 gap-y-2">
          {Array.from({ length: blanks }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {keys.map((k) => {
            const fut = isFuture(k, today);
            const sel = k === picked;
            const isToday = k === today;
            return (
              <button
                key={k}
                type="button"
                disabled={fut}
                aria-pressed={sel}
                aria-label={keyToDate(k).toLocaleDateString(loc, { dateStyle: 'long' })}
                onClick={() => pick(k)}
                className="flex min-w-0 flex-col items-center gap-[5px]"
              >
                <Ring log={fut ? undefined : days[k]} size={32} thickness={12.5} gap={6.5} outline={isToday} track="var(--color-line)" />
                <span
                  className={`rounded-full px-[7px] py-[3px] text-[11.5px] leading-none ${
                    sel ? 'bg-accent font-medium text-white'
                    : isToday ? 'font-semibold text-ink'
                    : fut ? 'font-light text-disabled' : 'font-light text-ink2'
                  }`}
                >
                  {fmtNum(keyToDate(k).getDate(), lang)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {picked ? <PickedDay day={picked} /> : <p className="mt-3.5 text-center text-[12.5px] font-light text-muted">{t('calHint')}</p>}

      <section className="surface mt-3.5 px-[18px] py-4">
        <h2 className="mb-3 text-[13px] text-muted">{t('legendTitle')}</h2>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          {STATUSES.filter((s) => s !== 'excused' || gender === 'female').map((s) => (
            <span key={s} className="flex items-center gap-2.5 text-[13px] font-light text-ink2">
              <span className="size-[18px] flex-none rounded-full" style={{ background: STATUS_FILL[s] }} />
              {s === 'excused' ? t('excusedNote') : t(`st.${s}`)}
            </span>
          ))}
        </div>
      </section>

      <section className="surface mt-3.5 px-3.5 pt-4 pb-[18px]">
        <h2 className="mb-3.5 ps-1 text-[13px] text-muted">{t('monthRates')}</h2>
        <div className="flex justify-between">
          {PRAYERS.map((p) => {
            // Days of this month up to today; today's unlogged prayers are left out.
            const r = tally(days, keys.filter((k) => !isFuture(k, today)), p, today);
            return (
              <span key={p} className="flex flex-col items-center gap-[7px]">
                {/* One colour for every rate (25 Dec 2026): a status colour here read as "late". */}
                <RateRing value={r.rate} text={fmtPct(r.rate, lang)} color="var(--color-accent)" />
                <span className="text-[11.5px] font-light text-ink2">{t(`prayers.${p}`)}</span>
              </span>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function PickedDay({ day }: { day: DayKey }) {
  const { t } = useTranslation();
  const today = useAppStore((s) => s.today);
  const days = useAppStore((s) => s.data.days);
  const lang = useAppStore((s) => s.data.language);
  const c = dayCount(days, day);
  const editable = isEditable(day, today);
  return (
    <section className="surface mt-3.5 overflow-hidden">
      <div className="flex items-center gap-3.5 px-[18px] py-3.5">
        <Ring log={days[day]} size={44} thickness={12.5} gap={6.5} track="var(--color-line)" />
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="text-base font-medium">
            {keyToDate(day).toLocaleDateString(dateLocale(lang), { weekday: 'long', day: 'numeric', month: 'long' })}
          </span>
          <span className="text-[12px] font-light text-muted">
            {c.total === 0 ? t('allExcused') : t('ofDay', { a: fmtNum(c.prayed, lang), b: fmtNum(c.total, lang) })}
            {editable && ` · ${t('dayHint')}`}
          </span>
        </div>
      </div>
      <PrayerList day={day} compact />
    </section>
  );
}

function ArrowButton({ label, path, disabled, onClick }: { label: string; path: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-[38px] items-center justify-center rounded-full bg-card shadow-[0_1px_2px_rgb(21_23_26/0.08)] disabled:opacity-35"
    >
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={path} />
      </svg>
    </button>
  );
}
