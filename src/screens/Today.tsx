// Home. Logs today only; past days are fixed from the Week tab.
// R3 (prayed today), R12 (consistency and on time), R13 (weakest prayer).

import { useTranslation } from 'react-i18next';
import { pct } from '../components/colors';
import { PrayerList } from '../components/PrayerRow';
import { dateLocale } from '../i18n';
import { prayedCount, tally, weakest, WINDOW } from '../lib/consistency';
import { keyToDate, lastNDays } from '../lib/day';
import { useAppStore } from '../store/useAppStore';

export function Today() {
  const { t } = useTranslation();
  const today = useAppStore((s) => s.today);
  const days = useAppStore((s) => s.data.days);
  const lang = useAppStore((s) => s.data.language);

  const r = tally(days, lastNDays(WINDOW, today));
  const w = weakest(days, today);

  return (
    <div className="flex flex-col gap-3.5">
      <div>
        <h1 className="mb-0.5 text-[21px] font-semibold">{t('nav.today')}</h1>
        <div className="text-muted">{keyToDate(today).toLocaleDateString(dateLocale(lang), { dateStyle: 'full' })}</div>
        <div className="text-muted">{t('ofFive', { a: prayedCount(days, today), b: 5 })}</div>
      </div>

      <div className="rounded-[18px] bg-card p-4">
        <div className="text-[40px] leading-tight font-semibold">{pct(r.rate)}</div>
        <div className="text-[13px] text-muted">{t('consistency')}</div>
        <div className="mt-1 text-[12.5px] text-faint">
          {r.onTimeRate === null ? '—' : t('onTime', { x: Math.round(r.onTimeRate * 100) })}
        </div>
      </div>

      {w && (
        <div className="rounded-[14px] bg-white/4 px-3 py-2.5 text-[13.5px] text-muted">
          {t('weak', { p: t(`prayers.${w.prayer}`), d: w.done, t: w.total, g: w.target })}
        </div>
      )}

      <PrayerList day={today} />
    </div>
  );
}
