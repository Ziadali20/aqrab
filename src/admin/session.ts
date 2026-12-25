// Keeps the admin sign-in for this browser tab only (sessionStorage), so
// closing the tab signs you out.

import type { Session } from './api';

const KEY = 'aqrab.admin.session';

export function loadSession(): Session | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Session | null;
    return s && typeof s.accessToken === 'string' && typeof s.refreshToken === 'string' ? s : null;
  } catch {
    return null;
  }
}

export function saveSession(s: Session | null): void {
  try {
    if (s) sessionStorage.setItem(KEY, JSON.stringify(s));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* blocked storage: the session just lasts until reload */
  }
}
