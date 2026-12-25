import { expect, test } from 'vitest';
import { hijriDate, hijriSpan } from './hijri';

// 14 Dec 2026 is 5 Rajab 1448 (Umm al-Qura).
test('a known date in both languages', () => {
  expect(hijriDate(new Date(2026, 11, 14), 'en')).toBe('5 Rajab 1448');
  expect(hijriDate(new Date(2026, 11, 14), 'ar')).toBe('٥ رجب ١٤٤٨');
});

test('local midnight stays on the same Hijri day', () => {
  // 00:30 in Cairo is still the 14th locally, so still 5 Rajab.
  expect(hijriDate(new Date(2026, 11, 14, 0, 30), 'en')).toBe('5 Rajab 1448');
});

test('the months December 2026 spans', () => {
  expect(hijriSpan(new Date(2026, 11, 1), new Date(2026, 11, 31), 'en')).toBe('Jumada II – Rajab 1448');
  expect(hijriSpan(new Date(2026, 11, 1), new Date(2026, 11, 31), 'ar')).toBe('جمادى الآخرة – رجب ١٤٤٨');
});
