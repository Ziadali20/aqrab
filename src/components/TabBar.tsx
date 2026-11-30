import { useTranslation } from 'react-i18next';
import { useAppStore, type View } from '../store/useAppStore';

const TABS: View[] = ['today', 'week', 'month', 'settings'];

export function TabBar() {
  const { t } = useTranslation();
  const view = useAppStore((s) => s.view);
  const go = useAppStore((s) => s.go);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[480px] gap-1 px-2.5 pt-2 pb-[max(22px,env(safe-area-inset-bottom))]">
        {TABS.map((v) => (
          <button
            key={v}
            type="button"
            aria-current={view === v ? 'page' : undefined}
            onClick={() => go(v)}
            className={`flex-1 rounded-xl px-1 py-2.5 text-[12.5px] ${view === v ? 'bg-card2 text-ink' : 'text-faint'}`}
          >
            {t(`nav.${v}`)}
          </button>
        ))}
      </div>
    </nav>
  );
}
