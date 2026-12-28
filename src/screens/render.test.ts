// Renders every screen in both languages, to catch crashes, missing strings
// and stray "undefined" text. Uses react-dom/server, so no browser is needed.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, test } from 'vitest';
import { App } from '../App';
import i18n from '../i18n';
import { addDays } from '../lib/day';
import { sampleDays } from '../lib/sample';
import { emptyData } from '../lib/storage';
import { useAppStore, type View } from '../store/useAppStore';
import type { Language } from '../types';

const TODAY = '2026-11-30'; // a Monday

// The server renderer reads the store's initial state, so update that too.
function setStore(patch: Partial<ReturnType<typeof useAppStore.getState>>) {
  useAppStore.setState(patch);
  Object.assign(useAppStore.getInitialState(), patch);
}

function render(view: View, lang: Language, extra: Partial<ReturnType<typeof useAppStore.getState>> = {}) {
  void i18n.changeLanguage(lang);
  const data = { ...emptyData(), language: lang, gender: 'female' as const, isFirstOpen: false, days: sampleDays(TODAY, 'female') };
  setStore({
    data, today: TODAY, view, selectedDay: TODAY, month: { y: 2026, m: 10 }, monthDay: null,
    sheet: null, tap: null, toast: null, showTestTools: false, firstStep: 1, testFullLog: true, ...extra,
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
      ? { sunnah: 'السنة', today: 'اليوم', week: 'الأسبوع', fajr: 'الفجر', readOnly: 'للقراءة فقط', lang: 'اختر اللغة', other: 'Choose your language', masjid: 'جماعة المسجد', excused: 'معذورة', year: '١٤٤٨', of: 'من', excusedNote: 'معذورة، لا تُحسب' }
      : { sunnah: 'Sunnah', today: 'Today', week: 'This week', fajr: 'Fajr', readOnly: 'Read only', lang: 'Choose your language', other: 'اختر اللغة', masjid: 'At Masjid', excused: 'Excused', year: '1448', of: 'of', excusedNote: 'Excused, not counted' };

    test('every screen renders with no undefined and no raw keys', () => {
      for (const v of ['first', 'today', 'month', 'settings', 'admin'] as View[]) {
        const t = text(render(v, lang, { showTestTools: true }));
        expect(t, v).not.toMatch(/undefined|NaN|\bnull\b/);
        expect(t, v).not.toMatch(/\b(nav|prayers|st)\.(?!json)\w+/); // an untranslated key
      }
    });

    test('three tabs, no Week tab', () => {
      const t = text(render('today', lang));
      expect(t).toContain(L.today);
      expect(t).not.toContain(L.week);
    });

    test('Home: Hijri date, a strip of 30 days back, today and 2 locked ahead, x of y, the 30-day rate', () => {
      const html = render('today', lang);
      const t = text(html);
      expect(t).toContain(L.year);
      // 33 strip days + 5 Sunnah toggles have aria-pressed; only the 2 days ahead are locked. No dots.
      expect((html.match(/<button[^>]*aria-pressed/g) ?? []).length).toBe(33 + 5);
      expect((html.match(/<button[^>]*disabled=""[^>]*aria-pressed/g) ?? []).length).toBe(2);
      expect(html).not.toContain('#b5760f');
      expect(t).toContain(` ${L.of} `);
      expect(t).toContain(L.fajr);
      expect(t).toMatch(/[\d٠-٩]+\s?[%٪]/);
    });

    test('Home: a day older than 7 days can be logged', () => {
      const html = render('today', lang, { selectedDay: addDays(TODAY, -9) });
      expect(text(html)).not.toContain(L.readOnly);
      expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="[^"]*(السنة|Sunnah)/);
    });

    test('no quick log: the next prayer has no status buttons in its row', () => {
      const days = { ...sampleDays(TODAY, 'female') };
      delete days[TODAY];
      render('today', lang);
      setStore({ data: { ...useAppStore.getState().data, days } });
      const html = renderToString(createElement(App));
      expect(html).not.toContain('role="group"');
      // five rows, each one button to open the sheet and one for Sunnah
      expect((html.match(/aria-label="[^"]*، [^"]*"/g) ?? []).length).toBeGreaterThanOrEqual(10);
    });

    test('Month: an old day can be logged, and the legend explains excused', () => {
      const html = render('month', lang, { monthDay: addDays(TODAY, -25) });
      const t = text(html);
      expect(t).not.toContain(L.readOnly);
      expect(t).toContain(L.excusedNote);
      expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="[^"]*(السنة|Sunnah)/);
    });

    test('first open: the language question in both languages, two choices, one picked', () => {
      const html = render('first', lang, { data: { ...emptyData(), language: lang } });
      const t = text(html);
      expect(t).toContain(L.lang);
      expect(t).toContain(L.other);
      expect((html.match(/role="radio"/g) ?? []).length).toBe(2);
      expect((html.match(/aria-checked="true"/g) ?? []).length).toBe(1);
      expect(html).not.toContain('role="status"'); // no toast area before the app starts
    });

    test('the bar says what changed or was removed, with Undo', () => {
      const bar = (status: 'late' | null) => {
        const toast = { id: 1, kind: 'status' as const, day: TODAY, prayer: 'fajr' as const, entry: { status, sunnah: false }, prev: { status: 'on_time' as const, sunnah: false } };
        const html = render('today', lang, { tap: toast, toast });
        return text(html.slice(html.indexOf('role="status"')));
      };
      expect(bar('late')).toContain(lang === 'ar' ? 'تغيّر الفجر إلى: متأخرة' : 'Fajr changed to Late');
      expect(bar(null)).toContain(lang === 'ar' ? 'أُزيل تسجيل الفجر' : 'Fajr log removed');
      expect(bar('late')).toContain(lang === 'ar' ? 'تراجع' : 'Undo');
    });

    test('the bar for a removed Sunnah names the Sunnah, not the prayer status', () => {
      const toast = { id: 1, kind: 'sunnah' as const, day: TODAY, prayer: 'fajr' as const, entry: { status: 'late' as const, sunnah: false }, prev: { status: 'late' as const, sunnah: true } };
      const html = render('today', lang, { tap: toast, toast });
      const bar = text(html.slice(html.indexOf('role="status"')));
      expect(bar).toContain(lang === 'ar' ? 'أُزيلت سنة الفجر' : 'Fajr Sunnah removed');
      expect(bar).toContain(lang === 'ar' ? 'تراجع' : 'Undo');
    });

    test('a new prayer has no bar, only words for screen readers', () => {
      const tap = { id: 1, kind: 'status' as const, day: TODAY, prayer: 'fajr' as const, entry: { status: 'masjid' as const, sunnah: false }, prev: { status: null, sunnah: false } };
      const html = render('today', lang, { tap });
      const live = html.slice(html.indexOf('role="status"'));
      expect(live).toContain('sr-only');
      expect(text(live)).toContain(L.masjid);
      expect(text(live)).not.toContain(lang === 'ar' ? 'تراجع' : 'Undo');
      expect(html).toContain('row-flash'); // the row itself answers
    });

    test('the sheet starts with At Masjid and offers Excused to women', () => {
      const t = text(render('today', lang, { sheet: { day: TODAY, prayer: 'fajr' } }));
      const sheet = t.slice(t.lastIndexOf(L.fajr));
      expect(sheet).toContain(L.masjid);
      expect(sheet.indexOf(L.masjid)).toBeLessThan(sheet.indexOf(L.excused));
    });

    test('Sunnah is a toggle on each row, not in the sheet', () => {
      const html = render('today', lang, { sheet: { day: TODAY, prayer: 'fajr' } });
      const before = html.slice(0, html.indexOf('role="dialog"'));
      const dialog = html.slice(html.indexOf('role="dialog"'));
      expect((before.match(new RegExp(`aria-label="${L.sunnah}،`, 'g')) ?? []).length).toBe(5);
      expect(text(dialog)).not.toContain(L.sunnah);
    });

    test('the sheet hides Excused from men', () => {
      render('today', lang);
      setStore({ data: { ...useAppStore.getState().data, gender: 'male' }, sheet: { day: TODAY, prayer: 'fajr' } });
      const html = renderToString(createElement(App));
      const dialog = html.slice(html.indexOf('role="dialog"'));
      expect(text(dialog)).not.toContain(L.excused);
    });
  });
}

test('Admin stays in English when the app is in Arabic', () => {
  const t = text(render('admin', 'ar'));
  expect(t).toContain('Consistency, 30 days');
  expect(t).toContain('Fajr');
  expect(t).not.toContain('الفجر');
});

test('the prayer-log switch is only in the hidden test tools', () => {
  // no version line either
  expect(text(render('settings', 'en'))).not.toMatch(/version|\d+\.\d+\.\d+/i);
  expect(render('settings', 'en')).not.toContain('checkbox');
  expect(render('settings', 'ar')).not.toContain('checkbox');
  const shown = render('settings', 'en', { showTestTools: true });
  expect(text(shown)).toContain('send my prayer log');
  expect(shown).toMatch(/<input type="checkbox"[^>]*checked/);
});

test('Welcome shows the last days, the same note, and no tabs', () => {
  const en = render('welcome', 'en');
  expect(text(en)).toContain('Welcome to the new Aqrab');
  expect(text(en)).toContain('By continuing, you agree to share your prayer log');
  expect(en).not.toContain('<nav');
  expect(text(render('welcome', 'ar'))).toContain('أهلًا بك في أقرب الجديد');
  // nothing logged: do not claim there is
  expect(text(render('welcome', 'en', { data: { ...emptyData(), language: 'en', isFirstOpen: false } }))).not.toContain('Your prayers are here');
});

test('the note about the prayer log is on both onboarding steps and nowhere else', () => {
  const en = 'By continuing, you agree to share your prayer log with the Aqrab team';
  const ar = 'بالمتابعة، أنت توافق على مشاركة سجل صلواتك';
  for (const firstStep of [1, 2] as const) {
    expect(text(render('first', 'en', { firstStep, data: { ...emptyData(), language: 'en', isFirstOpen: true } }))).toContain(en);
    expect(text(render('first', 'ar', { firstStep, data: { ...emptyData(), language: 'ar', isFirstOpen: true } }))).toContain(ar);
  }
  for (const v of ['today', 'month', 'settings'] as const) expect(text(render(v, 'en'))).not.toContain(en);
});
