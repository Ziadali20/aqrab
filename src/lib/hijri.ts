// The Hijri date, from the browser's own calendar data. No library needed.
// Umm al-Qura is the calendar most phones in the region use.
// If a browser cannot do it, we show nothing rather than a wrong date.

import type { Language } from '../types';

function locale(lang: Language): string {
  return lang === 'ar' ? 'ar-SA-u-ca-islamic-umalqura-nu-arab' : 'en-US-u-ca-islamic-umalqura';
}

function parts(d: Date, lang: Language): { day: string; month: string; year: string } | null {
  try {
    const p = new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(d);
    const get = (t: string) => p.find((x) => x.type === t)?.value ?? '';
    const out = { day: get('day'), month: get('month'), year: get('year') };
    return out.day && out.month && out.year ? out : null;
  } catch {
    return null;
  }
}

// "٥ رجب ١٤٤٨" or "5 Rajab 1448". Empty string if the browser cannot tell.
export function hijriDate(d: Date, lang: Language): string {
  const p = parts(d, lang);
  return p ? `${p.day} ${p.month} ${p.year}` : '';
}

// The Hijri months a Gregorian month spans: "جمادى الآخرة – رجب ١٤٤٨".
export function hijriSpan(first: Date, last: Date, lang: Language): string {
  const a = parts(first, lang);
  const b = parts(last, lang);
  if (!a || !b) return '';
  if (a.month === b.month && a.year === b.year) return `${a.month} ${a.year}`;
  if (a.year === b.year) return `${a.month} – ${b.month} ${b.year}`;
  return `${a.month} ${a.year} – ${b.month} ${b.year}`;
}
