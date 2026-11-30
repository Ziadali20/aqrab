import { useEffect } from 'react';
import { StatusSheet } from './components/StatusSheet';
import { TabBar } from './components/TabBar';
import { applyLanguage } from './i18n';
import { Admin } from './screens/Admin';
import { FirstOpen } from './screens/FirstOpen';
import { Month } from './screens/Month';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';
import { Week } from './screens/Week';
import { useAppStore } from './store/useAppStore';

export function App() {
  const view = useAppStore((s) => s.view);
  const lang = useAppStore((s) => s.data.language);

  // R8: strings and RTL follow the saved language.
  useEffect(() => applyLanguage(lang), [lang]);

  // R1: a new day at local midnight, also after the phone wakes up.
  useEffect(() => {
    const { tick } = useAppStore.getState();
    const id = setInterval(tick, 30_000);
    const onVisible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // R11: count the open, and send the queue when the network comes back.
  useEffect(() => {
    const { appOpened, flushUsage } = useAppStore.getState();
    appOpened();
    window.addEventListener('online', flushUsage);
    return () => window.removeEventListener('online', flushUsage);
  }, []);

  return (
    <>
      <main className="mx-auto max-w-[480px] px-4 pt-[22px] pb-[110px]">
        {view === 'first' ? <FirstOpen />
          : view === 'today' ? <Today />
          : view === 'week' ? <Week />
          : view === 'month' ? <Month />
          : view === 'admin' ? <Admin />
          : <Settings />}
      </main>
      {view !== 'first' && view !== 'admin' && <TabBar />}
      <StatusSheet />
    </>
  );
}
