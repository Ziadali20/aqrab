// Three tabs. The Week tab is gone since 14 Dec 2026: Home's day strip does its job.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore, type View } from '../store/useAppStore';

const ICON: Record<'today' | 'month' | 'settings', ReactNode> = {
  today: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v5l3.2 1.9" />
    </>
  ),
  month: (
    <>
      <circle cx="7" cy="7" r="2.6" />
      <circle cx="17" cy="7" r="2.6" />
      <circle cx="7" cy="17" r="2.6" />
      <circle cx="17" cy="17" r="2.6" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 13.6a7.6 7.6 0 0 0 0-3.2l2-1.5-2-3.4-2.3 1a7.6 7.6 0 0 0-2.8-1.6L13.8 2h-3.6l-.5 2.9a7.6 7.6 0 0 0-2.8 1.6l-2.3-1-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3.2l-2 1.5 2 3.4 2.3-1a7.6 7.6 0 0 0 2.8 1.6l.5 2.9h3.6l.5-2.9a7.6 7.6 0 0 0 2.8-1.6l2.3 1 2-3.4Z" />
    </>
  ),
};
const TABS = ['today', 'month', 'settings'] as const satisfies readonly View[];

export function TabBar() {
  const { t } = useTranslation();
  const view = useAppStore((s) => s.view);
  const go = useAppStore((s) => s.go);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 bg-bg/92 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[480px] px-2.5 pt-2 pb-[max(14px,env(safe-area-inset-bottom))]">
        {TABS.map((v) => {
          const on = view === v;
          return (
            <button
              key={v}
              type="button"
              aria-current={on ? 'page' : undefined}
              onClick={() => go(v)}
              className={`flex flex-1 flex-col items-center gap-1 py-1.5 text-[10.5px] ${on ? 'font-medium text-ink' : 'text-muted'}`}
            >
              <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {ICON[v]}
              </svg>
              {t(`nav.${v}`)}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
