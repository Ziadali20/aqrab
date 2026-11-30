// The status picker that slides up from the bottom. R1
// Excused is offered to women only (R14).

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../store/useAppStore';
import type { PrayerStatus } from '../types';
import { STATUS_COLOR } from './colors';

export function StatusSheet() {
  const { t } = useTranslation();
  const sheet = useAppStore((s) => s.sheet);
  const gender = useAppStore((s) => s.data.gender);
  const current = useAppStore((s) => (s.sheet ? s.data.days[s.sheet.day]?.[s.sheet.prayer].status ?? null : null));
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
  const list: PrayerStatus[] = ['jamaah', 'on_time', 'late', 'missed'];
  if (gender === 'female') list.push('excused');

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg/60" onClick={closeSheet}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        className="w-full max-w-[480px] rounded-t-[22px] border-t border-line bg-sheet px-4 pt-4 pb-7"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="sheet-title" className="mb-3 text-[15px] font-semibold">
          {t('pickSt', { p: t(`prayers.${sheet.prayer}`) })}
        </h3>
        {list.map((s) => {
          const on = s === current;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => setStatus(sheet.day, sheet.prayer, s)}
              className={`mb-2 flex min-h-[50px] w-full items-center gap-3 rounded-2xl px-3 py-3 ${on ? 'bg-white/13' : 'bg-card'}`}
            >
              <span className="size-[13px] flex-none rounded-full" style={{ background: STATUS_COLOR[s] }} />
              {t(`st.${s}`)}
              {on && <span className="ms-auto text-[13px] text-muted">✓</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
