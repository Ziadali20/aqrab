// The month calendar, the picked day's prayers, and each prayer's rate. R15

import { useTranslation } from 'react-i18next';
import { Calendar, monthKeys } from '../components/Calendar';
import { pct } from '../components/colors';
import { PrayerList } from '../components/PrayerRow';
import { RateBar } from '../components/RateBar';
import { dateLocale } from '../i18n';
import { tally } from '../lib/consistency';
import { isEditable, keyToDate } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import { PRAYERS } from '../types';

export function Month() {
  const { t } = useTranslation();
  const today = useAppStore((s) => s.today);
  const days = useAppStore((s) => s.data.days);
  const lang = useAppStore((s) => s.data.language);
  const { y, m } = useAppStore((s) => s.month);
  const picked = useAppStore((s) => s.monthDay);
  const shift = useAppStore((s) => s.shiftMonth);

  const keys = monthKeys(y, m);
  const now = keyToDate(today);
  const atNow = y === now.getFullYear() && m === now.getMonth();
  // Arrows point the way time runs on screen: right-to-left in Arabic.
  const back = lang === 'ar' ? '›' : '‹';
  const fwd = lang === 'ar' ? '‹' : '›';

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <button type="button" aria-label={t('prevMonth')} onClick={() => shift(-1)} className="rounded-xl bg-card px-3.5 py-2">
          {back}
        </button>
        <h1 className="text-[21px] font-semibold">
          {new Date(y, m, 1).toLocaleDateString(dateLocale(lang), { month: 'long', year: 'numeric' })}
        </h1>
        <button
          type="button"
          aria-label={t('nextMonth')}
          disabled={atNow}
          onClick={() => shift(1)}
          className="rounded-xl bg-card px-3.5 py-2 disabled:opacity-30"
        >
          {fwd}
        </button>
      </div>

      <Calendar keys={keys} />

      {picked ? (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium">
              {keyToDate(picked).toLocaleDateString(dateLocale(lang), { dateStyle: 'long' })}
            </span>
            {!isEditable(picked, today) && <span className="text-[12.5px] text-faint">{t('readOnly')}</span>}
          </div>
          <PrayerList day={picked} />
        </div>
      ) : (
        <div className="text-[12.5px] text-faint">{t('calHint')}</div>
      )}

      <div>
        <h2 className="mb-2 text-[13px] font-medium text-muted">{t('monthRates')}</h2>
        {PRAYERS.map((p) => {
          const r = tally(days, keys, p);
          return <RateBar key={p} label={t(`prayers.${p}`)} value={r.rate} text={pct(r.rate)} />;
        })}
      </div>
    </div>
  );
}
