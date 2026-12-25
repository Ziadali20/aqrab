// First open: language, then gender. Nothing explained. R14
// Redesigned 21 Dec 2026 in the ring style: the mark draws in once, the
// choices are large cards, and the button sits low where the thumb is.

import { useTranslation } from 'react-i18next';
import { useState, type ReactNode } from 'react';
import { MARK } from '../components/mark';
import { Ring } from '../components/Ring';
import { fmtNum } from '../i18n';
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
  const back = lang === 'ar' ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7';

  return (
    <div className="flex min-h-[calc(100dvh-60px)] flex-col">
      <div className="flex h-10 items-center justify-between">
        {step === 2 ? (
          <button
            type="button"
            aria-label={t('back')}
            onClick={() => toStep(1)}
            className="flex size-10 items-center justify-center rounded-full bg-card shadow-[0_1px_2px_rgb(21_23_26/0.08)]"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={back} />
            </svg>
          </button>
        ) : (
          <span />
        )}
        <span className="flex items-center gap-1.5" role="img" aria-label={t('stepOf', { a: fmtNum(step, lang), b: fmtNum(2, lang) })}>
          {[1, 2].map((n) => (
            <span key={n} className={`h-1.5 rounded-full transition-all duration-300 ${n === step ? 'w-5 bg-accent' : 'w-1.5 bg-track'}`} />
          ))}
        </span>
      </div>

      <div className="mt-8 flex flex-col items-center gap-4">
        <Ring log={MARK} size={112} thickness={13} gap={5} track="var(--color-line)" draw />
        <div className="flex flex-col items-center">
          <span className="text-[34px] leading-tight font-semibold tracking-[-0.6px]">{lang === 'ar' ? 'أقرب' : 'Aqrab'}</span>
          <span className="text-[13px] font-light text-muted">{lang === 'ar' ? 'Aqrab' : 'أقرب'}</span>
        </div>
      </div>

      {step === 1 ? (
        <Question
          title={t('firstLang')}
          // Before a language is chosen, say it in both.
          subtitle={lang === 'ar' ? 'Choose your language' : 'اختر اللغة'}
        >
          <Option<Language> value="ar" current={lang} onPick={pickLanguage} glyph="ع" label="العربية" />
          <Option<Language> value="en" current={lang} onPick={pickLanguage} glyph="A" label="English" />
        </Question>
      ) : (
        <Question title={t('firstGender')}>
          <Option<Gender> value="male" current={gender} onPick={setGender} label={t('male')} />
          <Option<Gender> value="female" current={gender} onPick={setGender} label={t('female')} />
        </Question>
      )}

      <div className="mt-auto pt-8">
        {step === 1 ? (
          <button type="button" onClick={() => toStep(2)} className="h-[56px] w-full rounded-full bg-accent text-base font-medium text-white">
            {t('next')}
          </button>
        ) : (
          <button
            type="button"
            disabled={!gender}
            onClick={() => gender && finish(gender)}
            className="h-[56px] w-full rounded-full bg-accent text-base font-medium text-white transition-opacity disabled:opacity-30"
          >
            {t('start')}
          </button>
        )}
        {/* Test version: going on means yes to sending the prayer log. Nothing of it is sent before Start. */}
        <p className="mt-3 text-center text-[12px] leading-relaxed text-faint">{t('testLogNote')}</p>
      </div>
    </div>
  );
}

function Question({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="mt-10 flex flex-col gap-3">
      <div className="mb-1 flex flex-col gap-0.5 px-1">
        <h1 id="first-q" className="text-[19px] font-medium">{title}</h1>
        {subtitle && <span className="text-[13px] font-light text-muted">{subtitle}</span>}
      </div>
      <div role="radiogroup" aria-labelledby="first-q" className="flex flex-col gap-2.5">
        {children}
      </div>
    </section>
  );
}

function Option<T extends string>({ value, current, onPick, label, glyph }: {
  value: T; current: T | null; onPick: (v: T) => void; label: string; glyph?: string;
}) {
  const on = value === current;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={() => onPick(value)}
      className={`flex h-[66px] w-full items-center gap-3.5 rounded-[22px] bg-card pe-4 text-start ${glyph ? 'ps-3' : 'ps-5'} transition-shadow duration-150 ${
        on ? 'shadow-[inset_0_0_0_1.75px_var(--color-accent)]' : 'shadow-[0_1px_1px_rgb(21_23_26/0.03),0_8px_22px_rgb(21_23_26/0.05)]'
      }`}
    >
      {glyph && (
        <span className="flex size-[42px] flex-none items-center justify-center rounded-full bg-card2 text-[18px] font-medium">{glyph}</span>
      )}
      <span className="flex-1 text-[16px]">{label}</span>
      <span
        aria-hidden
        className={`flex size-6 flex-none items-center justify-center rounded-full transition-colors duration-150 ${
          on ? 'bg-accent text-white' : 'shadow-[inset_0_0_0_1.5px_#d8d4cc]'
        }`}
      >
        {on && (
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 12.5 4 4 8-9" />
          </svg>
        )}
      </span>
    </button>
  );
}
