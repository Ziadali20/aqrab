// A bar with Undo, only when a logged status was changed or removed, or a
// Sunnah was removed: then the old one is gone, and a wrong tap needs a way back (28 Dec 2026). For a new
// prayer or Sunnah the row itself is the feedback, so nothing covers the
// screen; screen readers still hear what was saved through the live region.

import type { TFunction } from 'i18next';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { dateLocale } from '../i18n';
import { keyToDate } from '../lib/day';
import { useAppStore, type Toast as T } from '../store/useAppStore';
import { STATUS_FILL } from './colors';
import { StatusIcon } from './StatusIcon';

const SHOW_MS = 5000; // time to read it and decide
const TAP_MS = 1000; // the row has finished lighting up

export function Toast() {
  const toast = useAppStore((s) => s.toast);
  const dismiss = useAppStore((s) => s.dismissToast);
  const tap = useAppStore((s) => s.tap);
  const clearTap = useAppStore((s) => s.clearTap);
  const { t } = useTranslation();

  // A new tap restarts the clock.
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(dismiss, SHOW_MS);
    return () => clearTimeout(id);
  }, [toast, dismiss]);

  // Forget the tap, so the row does not light up again when it is drawn again.
  useEffect(() => {
    if (!tap) return;
    const id = setTimeout(clearTap, TAP_MS);
    return () => clearTimeout(id);
  }, [tap, clearTap]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4"
    >
      {tap && tap !== toast && <span className="sr-only">{said(tap, t)}</span>}
      {toast && <Bar key={toast.id} toast={toast} />}
    </div>
  );
}

// New prayers and Sunnah, for screen readers only.
function said({ kind, prayer, entry }: T, t: TFunction): string {
  const p = t(`prayers.${prayer}`);
  if (kind === 'sunnah') return t(entry.sunnah ? 'toastSunnahOn' : 'toastSunnahOff', { p });
  return entry.status ? t('toastSaved', { p, s: t(`st.${entry.status}`) }) : t('toastRemoved', { p });
}

function Bar({ toast }: { toast: T }) {
  const { t } = useTranslation();
  const today = useAppStore((s) => s.today);
  const lang = useAppStore((s) => s.data.language);
  const undo = useAppStore((s) => s.undo);
  const p = t(`prayers.${toast.prayer}`);
  const st = toast.kind === 'status' ? toast.entry.status : null;

  const text = st ? t('toastChanged', { p, s: t(`st.${st}`) }) : said(toast, t);
  const when =
    toast.day === today ? null : keyToDate(toast.day).toLocaleDateString(dateLocale(lang), { weekday: 'long', day: 'numeric', month: 'long' });

  // The new status in its colour, or a dash when there is none now.
  const icon = st ? (
    <StatusIcon status={st} size={17} />
  ) : (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M7 12h10" />
    </svg>
  );

  return (
    <div className="toast-in pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-full bg-accent py-2 ps-2 pe-2 text-white shadow-[0_12px_32px_rgb(21_23_26/0.28)]">
      <span className="pop flex size-9 flex-none items-center justify-center rounded-full text-white" style={{ background: st ? STATUS_FILL[st] : 'rgb(255 255 255 / 0.16)' }}>
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-snug">
        <span className="text-[14px]">{text}</span>
        {when && <span className="truncate text-[11.5px] font-light text-white/70">{when}</span>}
      </span>
      <button type="button" onClick={undo} className="flex-none rounded-full bg-white/14 px-4 py-2 text-[13px] font-medium">
        {t('undo')}
      </button>
    </div>
  );
}
