// Arabic and English, and the RTL switch. R8

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Language } from '../types';
import ar from './ar.json';
import en from './en.json';

void i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar }, en: { translation: en } },
  lng: 'ar',
  fallbackLng: 'ar',
  interpolation: { escapeValue: false }, // React already escapes
});

// Switches the strings and flips the whole page to RTL or LTR.
export function applyLanguage(lang: Language): void {
  if (i18n.language !== lang) void i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

// For dates: Arabic month and weekday names, or English ones.
export function dateLocale(lang: Language): string {
  return lang === 'ar' ? 'ar-EG' : 'en-GB';
}

export default i18n;

// Numbers in the app's language: "٧٨" in Arabic, "78" in English.
export function fmtNum(n: number, lang: Language): string {
  return new Intl.NumberFormat(dateLocale(lang)).format(n);
}

// A rate as a percentage, or a dash when there is nothing to count yet.
export function fmtPct(x: number | null, lang: Language): string {
  return x === null ? '—' : new Intl.NumberFormat(dateLocale(lang), { style: 'percent' }).format(x);
}
