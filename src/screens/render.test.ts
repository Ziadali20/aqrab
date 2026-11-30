// Renders every screen in both languages, to catch crashes, missing strings
// and stray "undefined" text. Uses react-dom/server, so no browser is needed.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, test } from 'vitest';
import { App } from '../App';
import i18n from '../i18n';
import { sampleDays } from '../lib/sample';
import { emptyData } from '../lib/storage';
import { useAppStore, type View } from '../store/useAppStore';
import { addDays } from '../lib/day';
import type { Language } from '../types';

const TODAY = '2026-11-30';

// The server renderer reads the store's initial state, so update that too.
function setStore(patch: Partial<ReturnType<typeof useAppStore.getState>>) {
  useAppStore.setState(patch);
  Object.assign(useAppStore.getInitialState(), patch);
}

function render(view: View, lang: Language, extra: Partial<ReturnType<typeof useAppStore.getState>> = {}) {
  void i18n.changeLanguage(lang);
  const data = { ...emptyData(), language: lang, gender: 'female' as const, isFirstOpen: false, days: sampleDays(TODAY, 'female') };
  setStore({
    data, today: TODAY, view, weekDay: TODAY, month: { y: 2026, m: 10 }, monthDay: null,
    sheet: null, showTestTools: false, firstStep: 1, ...extra,
  });
  return renderToString(createElement(App));
}

function text(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
}

beforeEach(() => {
  setStore({ sheet: null });
});

for (const lang of ['ar', 'en'] as const) {
  describe(`${lang}`, () => {
    const L = lang === 'ar'
      ? { today: 'اليوم', week: 'الأسبوع', fajr: 'الفجر', sunnah: 'السنة', readOnly: 'للقراءة فقط', excused: 'معذورة' }
      : { today: 'Today', week: 'This week', fajr: 'Fajr', sunnah: 'Sunnah', readOnly: 'Read only', excused: 'Excused' };

    test('every screen renders with no undefined and no raw keys', () => {
      for (const v of ['first', 'today', 'week', 'month', 'settings', 'admin'] as View[]) {
        const t = text(render(v, lang, { showTestTools: true }));
        expect(t, v).not.toMatch(/undefined|NaN|\bnull\b/);
        expect(t, v).not.toMatch(/\b(nav|prayers|st)\.(?!json)\w+/); // an untranslated key
      }
    });

    test('Today: today only, with the rate, the weakest prayer and no week row', () => {
      const html = render('today', lang);
      const t = text(html);
      expect(t).toContain(L.today);
      expect(t).toMatch(/\d+%/);
      expect(t).toContain(L.fajr);
      expect((html.match(/aria-label/g) ?? []).length).toBe(0); // week days carry aria-labels
    });

    test('Week: the week row and a read-only day', () => {
      const html = render('week', lang, { weekDay: addDays(TODAY, -2) });
      expect((html.match(/aria-label/g) ?? []).length).toBe(7);
      // 30 Nov 2026 is a Monday: Sat, Sun, Mon editable, Tue-Fri in the future
      expect((html.match(/<button[^>]*disabled=""[^>]*aria-label/g) ?? []).length).toBe(4);
    });

    test('Month: a day older than 7 days is read only', () => {
      const t = text(render('month', lang, { monthDay: addDays(TODAY, -10) }));
      expect(t).toContain(L.readOnly);
    });

    test('the status sheet offers Excused to women', () => {
      const t = text(render('today', lang, { sheet: { day: TODAY, prayer: 'fajr' } }));
      expect(t).toContain(L.excused);
    });

    test('the status sheet hides Excused from men', () => {
      render('today', lang);
      setStore({ data: { ...useAppStore.getState().data, gender: 'male' }, sheet: { day: TODAY, prayer: 'fajr' } });
      const t = text(renderToString(createElement(App)));
      expect(t).not.toContain(L.excused);
    });
  });
}

test('Admin stays in English when the app is in Arabic', () => {
  const t = text(render('admin', 'ar'));
  expect(t).toContain('Consistency, 30 days');
  expect(t).toContain('Fajr');
  expect(t).not.toContain('الفجر');
});
