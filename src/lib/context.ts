// What kind of device and setting the app runs in (25 Dec 2026). Sent with
// usage counting (R11) so we can see who uses Aqrab and where it breaks.
// Nothing here names a person: no IP is read, no exact location, no prayer data.

export interface UsageContext {
  platform: 'ios' | 'android' | 'windows' | 'mac' | 'linux' | 'other';
  browser: 'safari' | 'chrome' | 'samsung' | 'firefox' | 'edge' | 'other';
  installed: boolean; // opened from the home screen, not a browser tab
  screen_w: number; // CSS pixels, rounded to 10
  screen_h: number;
  dpr: number; // pixel ratio, one decimal
  timezone: string; // e.g. Africa/Cairo: the rough region, never GPS
  locale: string; // the phone's language setting, e.g. ar-EG
  load_ms: number | null; // page start to first screen, this session
}

export interface ContextSource {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
  screenW: number;
  screenH: number;
  dpr: number;
  timezone: string;
  locale: string;
  loadMs: number | null;
}

export function platformOf(ua: string, touch: number): UsageContext['platform'] {
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Macintosh/.test(ua) && touch > 1) return 'ios'; // iPadOS says it is a Mac
  if (/Android/.test(ua)) return 'android';
  if (/Windows/.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/.test(ua)) return 'mac';
  if (/Linux|CrOS/.test(ua)) return 'linux';
  return 'other';
}

export function browserOf(ua: string): UsageContext['browser'] {
  if (/SamsungBrowser/.test(ua)) return 'samsung';
  if (/Edg\//.test(ua)) return 'edge';
  if (/Firefox|FxiOS/.test(ua)) return 'firefox';
  if (/Chrome|CriOS/.test(ua)) return 'chrome';
  if (/Safari/.test(ua)) return 'safari';
  return 'other';
}

export function buildContext(s: ContextSource): UsageContext {
  const r10 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) / 10) * 10;
  return {
    platform: platformOf(s.userAgent, s.maxTouchPoints),
    browser: browserOf(s.userAgent),
    installed: s.standalone,
    screen_w: r10(s.screenW),
    screen_h: r10(s.screenH),
    dpr: Math.round((s.dpr || 1) * 10) / 10,
    timezone: s.timezone.slice(0, 64),
    locale: s.locale.slice(0, 16),
    load_ms: s.loadMs === null ? null : Math.round(s.loadMs),
  };
}

// The first screen's time, set once by main.tsx after the first render.
let loadMs: number | null = null;
export function markLoaded(ms: number): void {
  if (loadMs === null && Number.isFinite(ms) && ms >= 0) loadMs = ms;
}

// Reads the real browser. Every read is guarded: counting must never break the app.
export function browserContext(): UsageContext | null {
  try {
    if (typeof navigator === 'undefined') return null;
    const w = typeof window !== 'undefined' ? window : undefined;
    const nav = navigator as Navigator & { standalone?: boolean };
    let standalone = nav.standalone === true;
    try {
      standalone ||= w?.matchMedia?.('(display-mode: standalone)').matches === true;
    } catch {
      /* no matchMedia */
    }
    let timezone = '';
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    } catch {
      /* no Intl */
    }
    return buildContext({
      userAgent: nav.userAgent ?? '',
      maxTouchPoints: nav.maxTouchPoints ?? 0,
      standalone,
      screenW: w?.screen?.width ?? 0,
      screenH: w?.screen?.height ?? 0,
      dpr: w?.devicePixelRatio ?? 1,
      timezone,
      locale: nav.language ?? '',
      loadMs,
    });
  } catch {
    return null;
  }
}
