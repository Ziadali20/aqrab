// Once, for people who used Aqrab before the prayer-log note (26 Dec 2026).
// It shows their own last days, so they see that nothing was lost, and the
// same note as onboarding. The log stays off until they tap Continue.

import { useTranslation } from 'react-i18next';
import { MARK } from '../components/mark';
import { Ring } from '../components/Ring';
import { dateLocale, fmtNum } from '../i18n';
import { keyToDate } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import { PRAYERS, type DayKey, type DayLog } from '../types';

const SHOWN = 5;

// The newest days with something logged, oldest first.
export function lastLogged(days: Record<DayKey, DayLog>, n = SHOWN): DayKey[] {
  return Object.keys(days)
    .filter((k) => PRAYERS.some((p) => days[k]?.[p]?.status))
    .sort()
    .slice(-n);
}

export function Welcome() {
  const { t } = useTranslation();
  const lang = useAppStore((s) => s.data.language);
  const days = useAppStore((s) => s.data.days);
  const accept = useAppStore((s) => s.acceptUpdate);
  const mine = lastLogged(days);
  const loc = dateLocale(lang);

  return (
    <div className="flex min-h-[calc(100dvh-60px)] flex-col">
      <div className="mt-[72px] flex flex-col items-center gap-6 text-center">
        <Ring log={MARK} size={112} thickness={13} gap={5} track="var(--color-line)" draw />
        <div>
          <h1 className="text-[26px] leading-snug font-semibold tracking-[-0.4px]">{t('updateTitle')}</h1>
          {mine.length > 0 && <p className="mt-1.5 text-[15px] leading-relaxed font-light text-ink2">{t('updateKept')}</p>}
        </div>
      </div>

      {mine.length > 0 && (
        <div className="surface mt-8 flex justify-center gap-4 px-4 py-5">
          {mine.map((k) => {
            const d = keyToDate(k);
            return (
              <div key={k} role="img" aria-label={d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })} className="flex flex-col items-center gap-2">
                <Ring log={days[k]} size={42} thickness={12.5} gap={6.5} />
                <span className="text-[12px] leading-none text-ink2">{fmtNum(d.getDate(), lang)}</span>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-auto pt-8">
        <button type="button" onClick={accept} className="h-[56px] w-full rounded-full bg-accent text-base font-medium text-white">
          {t('continue')}
        </button>
        <p className="mt-3 text-center text-[12px] leading-relaxed text-faint">{t('testLogNote')}</p>
      </div>
    </div>
  );
}
