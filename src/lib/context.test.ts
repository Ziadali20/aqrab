import { describe, expect, test } from 'vitest';
import { browserOf, buildContext, platformOf } from './context';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36';
const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';
const IOS_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';

describe('device context (R11, 25 Dec 2026)', () => {
  test('phone type and browser from the user agent', () => {
    expect([platformOf(IPHONE, 5), browserOf(IPHONE)]).toEqual(['ios', 'safari']);
    expect([platformOf(IPAD, 5), browserOf(IPAD)]).toEqual(['ios', 'safari']); // iPadOS calls itself a Mac
    expect(platformOf(IPAD, 0)).toBe('mac'); // a real Mac has no touch
    expect([platformOf(ANDROID, 5), browserOf(ANDROID)]).toEqual(['android', 'chrome']);
    expect(browserOf(SAMSUNG)).toBe('samsung');
    expect([platformOf(EDGE, 0), browserOf(EDGE)]).toEqual(['windows', 'edge']);
    expect(browserOf(IOS_CHROME)).toBe('chrome');
    expect([platformOf('', 0), browserOf('')]).toEqual(['other', 'other']);
  });

  test('numbers are rounded, strings are capped, nothing names a person', () => {
    const c = buildContext({
      userAgent: ANDROID, maxTouchPoints: 5, standalone: true, screenW: 393, screenH: 873, dpr: 2.625,
      timezone: 'Africa/Cairo', locale: 'ar-EG', loadMs: 412.7,
    });
    expect(c).toEqual({
      platform: 'android', browser: 'chrome', installed: true, screen_w: 390, screen_h: 870, dpr: 2.6,
      timezone: 'Africa/Cairo', locale: 'ar-EG', load_ms: 413,
    });
    expect(JSON.stringify(c)).not.toContain('Pixel'); // the model name is not kept
  });
});
