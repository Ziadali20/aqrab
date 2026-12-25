// Language (R8) and gender (R14). The test tools exist only in `npm run dev`.
import type { ReactNode } from 'react';

import { useTranslation } from 'react-i18next';
import { Choice } from '../components/Choice';
import { downloadJSON } from '../lib/download';
import { dailyRows, prayerRateRows, statusMix } from '../lib/usage';
import { useAppStore } from '../store/useAppStore';
import type { Gender, Language } from '../types';

export function Settings() {
  const { t } = useTranslation();
  const data = useAppStore((s) => s.data);
  const today = useAppStore((s) => s.today);
  const showTest = useAppStore((s) => s.showTestTools);
  const testLog = useAppStore((s) => s.testFullLog);
  const a = useAppStore.getState();

  return (
    <div className="flex flex-col gap-3.5">
      <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.4px]">{t('nav.settings')}</h1>

      <div>
        <h2 className="mb-2 text-[13px] font-medium text-muted">{t('language')}</h2>
        <Choice<Language>
          value={data.language}
          onPick={a.setLanguage}
          options={[
            { value: 'ar', label: t('arabic') },
            { value: 'en', label: t('english') },
          ]}
        />
      </div>

      <div>
        <h2 className="mb-2 text-[13px] font-medium text-muted">{t('gender')}</h2>
        <Choice<Gender>
          value={data.gender}
          onPick={a.setGender}
          options={[
            { value: 'male', label: t('male') },
            { value: 'female', label: t('female') },
          ]}
        />
      </div>

      {import.meta.env.DEV && showTest && (
        <div className="flex flex-col gap-2 rounded-[18px] border border-dashed border-ink/20 p-3">
          <div className="text-[12.5px] text-faint">{t('testTitle')}</div>
          <TestButton onClick={a.loadSample}>{t('loadSample')}</TestButton>
          <TestButton onClick={a.wipeLog}>{t('clearAll')}</TestButton>
          {/* Internal tools below: English only, like the Admin screen. */}
          <TestButton onClick={() => downloadJSON('daily.json', dailyRows(data.days, 30, today))}>export daily.json</TestButton>
          <TestButton onClick={() => downloadJSON('prayers.json', prayerRateRows(data.days, today))}>export prayers.json</TestButton>
          <TestButton onClick={() => downloadJSON('mix.json', statusMix(data.days))}>export mix.json</TestButton>
          <TestButton onClick={() => downloadJSON('events.json', a.eventQueue())}>export events.json</TestButton>
          <TestButton onClick={() => a.go('admin')}>open admin</TestButton>
          {/* On after onboarding or Welcome. */}
          <label className="surface flex w-full items-center gap-3 !rounded-[14px] p-[11px] text-start text-[13px]">
            <input
              type="checkbox"
              checked={testLog}
              onChange={(e) => a.setTestFullLog(e.target.checked)}
              className="size-4 flex-none accent-[var(--color-accent)]"
            />
            send my prayer log
          </label>
        </div>
      )}
    </div>
  );
}

function TestButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="surface w-full !rounded-[14px] p-[11px] text-[13px]">
      {children}
    </button>
  );
}
