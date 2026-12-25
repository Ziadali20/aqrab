// The status picker that slides up from the bottom. R1
// One tap picks a status and closes the sheet; the row then shows it.
// Picking the status already set removes it: that is the undo.
// Sunnah is not here: it is its own toggle on the row (R2).
// Excused is offered to women only (R14).

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { dateLocale } from '../i18n';
import { keyToDate } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import { STATUSES } from '../types';
import { Ring } from './Ring';
import { StatusChip } from './StatusIcon';

export function StatusSheet() {
  const { t } = useTranslation();
  const sheet = useAppStore((s) => s.sheet);
  const today = useAppStore((s) => s.today);
  const lang = useAppStore((s) => s.data.language);
  const gender = useAppStore((s) => s.data.gender);
  const log = useAppStore((s) => (s.sheet ? s.data.days[s.sheet.day] : undefined));
  const setStatus = useAppStore((s) => s.setStatus);
  const closeSheet = useAppStore((s) => s.closeSheet);

  // Escape closes it.
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeSheet();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet, closeSheet]);

  if (!sheet) return null;
  const { day, prayer } = sheet;
  const current = log?.[prayer].status ?? null;
  const list = STATUSES.filter((s) => s !== 'excused' || gender === 'female');
  const date = keyToDate(day).toLocaleDateString(dateLocale(lang), { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/35" onClick={closeSheet}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('pickSt', { p: t(`prayers.${prayer}`) })}
        className="w-full max-w-[480px] rounded-t-[30px] bg-sheet px-[18px] pt-3 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_-10px_40px_rgb(21_23_26/0.14)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" onClick={closeSheet} aria-label={t('close')} className="mx-auto mb-3 block px-6 py-1.5">
          <span className="block h-1 w-9 rounded-full bg-[#e0dcd5]" />
        </button>

        <div className="mb-4 flex items-center gap-3 ps-1.5">
          <Ring log={log} size={46} thickness={12.5} gap={6.5} track="var(--color-line)" />
          <div className="flex flex-col gap-0.5">
            <span className="text-[21px] font-medium leading-tight">{t(`prayers.${prayer}`)}</span>
            <span className="text-[12.5px] font-light text-muted">{day === today ? t('todayOn', { d: date }) : date}</span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          {list.map((s) => {
            const on = s === current;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => setStatus(day, prayer, s)}
                className={`flex h-[58px] w-full items-center gap-3 rounded-full ps-3 pe-[18px] text-start text-base ${
                  on ? 'bg-card2 shadow-[inset_0_0_0_1.5px_var(--color-accent)]' : 'bg-bg'
                }`}
              >
                <StatusChip status={s} size={38} />
                <span className="flex-1">{t(`st.${s}`)}</span>
                {on && (
                  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="m5 12.5 4.5 4.5L19 7" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
