// Says what the last tap saved, for a few seconds, with Undo (21 Dec 2026).
// Logging is one tap and the sheet closes at once, so this is the proof that
// it worked, and the way back if the tap was a mistake. Read out by screen
// readers through the live region, which stays mounted.

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { dateLocale } from '../i18n';
import { keyToDate } from '../lib/day';
import { useAppStore, type Toast as T } from '../store/useAppStore';
import { STATUS_FILL, SUNNAH_FILL } from './colors';
import { CheckIcon, StatusIcon } from './StatusIcon';

const SHOW_MS = 4000;

export function Toast() {
  const toast = useAppStore((s) => s.toast);
  const dismiss = useAppStore((s) => s.dismissToast);

  // A new tap restarts the clock.
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(dismiss, SHOW_MS);
    return () => clearTimeout(id);
  }, [toast, dismiss]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4"
    >
      {toast && <Bar key={toast.id} toast={toast} />}
    </div>
  );
}

function Bar({ toast }: { toast: T }) {
  const { t } = useTranslation();
  const today = useAppStore((s) => s.today);
  const lang = useAppStore((s) => s.data.language);
  const undo = useAppStore((s) => s.undo);
  const p = t(`prayers.${toast.prayer}`);
  const st = toast.entry.status;

  const text =
    toast.kind === 'sunnah'
      ? t(toast.entry.sunnah ? 'toastSunnahOn' : 'toastSunnahOff', { p })
      : st
        ? t('toastSaved', { p, s: t(`st.${st}`) })
        : t('toastCleared', { p });
  const when =
    toast.day === today ? null : keyToDate(toast.day).toLocaleDateString(dateLocale(lang), { weekday: 'long', day: 'numeric', month: 'long' });

  // The icon says what changed: the status in its colour, or the Sunnah star.
  const iconBg =
    toast.kind === 'status' && st ? STATUS_FILL[st]
    : toast.kind === 'sunnah' && toast.entry.sunnah ? SUNNAH_FILL
    : 'rgb(255 255 255 / 0.16)';
  const icon =
    toast.kind === 'sunnah' ? (
      toast.entry.sunnah ? <CheckIcon size={16} /> : <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M7 12h10" /></svg>
    ) : st ? (
      <StatusIcon status={st} size={17} />
    ) : (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M7 12h10" />
      </svg>
    );

  return (
    <div className="toast-in pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-full bg-accent py-2 ps-2 pe-2 text-white shadow-[0_12px_32px_rgb(21_23_26/0.28)]">
      <span className="pop flex size-9 flex-none items-center justify-center rounded-full text-white" style={{ background: iconBg }}>
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-snug">
        <span className="truncate text-[14px]">{text}</span>
        {when && <span className="truncate text-[11.5px] font-light text-white/70">{when}</span>}
      </span>
      <button type="button" onClick={undo} className="flex-none rounded-full bg-white/14 px-4 py-2 text-[13px] font-medium">
        {t('undo')}
      </button>
    </div>
  );
}
