// First open: language, then gender. Nothing explained. R14

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Choice } from '../components/Choice';
import { useAppStore } from '../store/useAppStore';
import type { Gender, Language } from '../types';

export function FirstOpen() {
  const { t } = useTranslation();
  const step = useAppStore((s) => s.firstStep);
  const lang = useAppStore((s) => s.data.language);
  const pickLanguage = useAppStore((s) => s.pickFirstLanguage);
  const toStep = useAppStore((s) => s.toFirstStep);
  const finish = useAppStore((s) => s.finishFirstOpen);
  const [gender, setGender] = useState<Gender | null>(null);

  return (
    <div className="flex min-h-[calc(100dvh-44px)] flex-col justify-center gap-5">
      <h1 className="text-[21px] font-semibold">أقرب · Aqrab</h1>
      {step === 1 ? (
        <>
          <div>
            <h2 className="mb-2 text-[13px] font-medium text-muted">{t('firstLang')}</h2>
            <Choice<Language>
              value={lang}
              onPick={pickLanguage}
              options={[
                { value: 'ar', label: 'العربية' },
                { value: 'en', label: 'English' },
              ]}
            />
          </div>
          <button type="button" onClick={() => toStep(2)} className="mt-1.5 w-full rounded-2xl bg-green p-[15px] text-base font-semibold text-[#04121f]">
            {t('next')}
          </button>
        </>
      ) : (
        <>
          <div>
            <h2 className="mb-2 text-[13px] font-medium text-muted">{t('firstGender')}</h2>
            <Choice<Gender>
              value={gender}
              onPick={setGender}
              options={[
                { value: 'male', label: t('male') },
                { value: 'female', label: t('female') },
              ]}
            />
          </div>
          <button
            type="button"
            disabled={!gender}
            onClick={() => gender && finish(gender)}
            className="mt-1.5 w-full rounded-2xl bg-green p-[15px] text-base font-semibold text-[#04121f] disabled:opacity-35"
          >
            {t('start')}
          </button>
        </>
      )}
    </div>
  );
}
