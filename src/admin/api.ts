// Talking to Supabase from the admin panel: sign in, refresh, read totals.
// Plain fetch, no Supabase library. English only: an internal tool.

import type { DeviceList, Insights, Summary } from './summary';

export interface AdminConfig {
  base: string; // https://xxxx.supabase.co
  key: string; // the public (publishable or anon) key
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // ms since epoch
  email: string;
}

// A message that is safe to show as it is.
export class AdminError extends Error {
  constructor(
    message: string,
    readonly kind: 'config' | 'login' | 'not_admin' | 'expired' | 'network' | 'server',
  ) {
    super(message);
  }
}

// The base URL comes from the same AQRAB_ENDPOINT the app sends to.
export function configFrom(endpoint: string | undefined, key: string | undefined): AdminConfig | null {
  if (!endpoint || !key) return null;
  try {
    return { base: new URL(endpoint).origin, key };
  } catch {
    return null;
  }
}

function keyHeaders(cfg: AdminConfig): Record<string, string> {
  return { apikey: cfg.key, 'Content-Type': 'application/json' };
}

async function send(f: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  try {
    return await f(url, init);
  } catch {
    throw new AdminError("Can't reach Supabase. Check the connection and try again.", 'network');
  }
}

async function readSession(res: Response, fallback: { email?: string }, now: number): Promise<Session> {
  const body = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: { email?: string };
  };
  if (!body.access_token || !body.refresh_token) {
    throw new AdminError('Supabase sent an unexpected answer. Try again.', 'server');
  }
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: now + (body.expires_in ?? 3600) * 1000,
    email: body.user?.email ?? fallback.email ?? '',
  };
}

export async function signIn(
  cfg: AdminConfig,
  email: string,
  password: string,
  f: typeof fetch = fetch,
  now = Date.now(),
): Promise<Session> {
  const res = await send(f, `${cfg.base}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: keyHeaders(cfg),
    body: JSON.stringify({ email, password }),
  });
  if (res.status === 400 || res.status === 401) throw new AdminError('Wrong email or password.', 'login');
  if (res.status === 429) throw new AdminError('Too many tries. Wait a minute and try again.', 'login');
  if (!res.ok) throw new AdminError(`Sign-in failed (${res.status}). Try again.`, 'server');
  return readSession(res, { email }, now);
}

export async function refresh(cfg: AdminConfig, s: Session, f: typeof fetch = fetch, now = Date.now()): Promise<Session> {
  const res = await send(f, `${cfg.base}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: keyHeaders(cfg),
    body: JSON.stringify({ refresh_token: s.refreshToken }),
  });
  if (!res.ok) throw new AdminError('Your session ended. Sign in again.', 'expired');
  return readSession(res, { email: s.email }, now);
}

// Calls one of the admin SQL functions with the signed-in user's token.
async function rpc<T>(cfg: AdminConfig, s: Session, fn: string, args: object, f: typeof fetch): Promise<T> {
  const res = await send(f, `${cfg.base}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { ...keyHeaders(cfg), Authorization: `Bearer ${s.accessToken}` },
    body: JSON.stringify(args),
  });
  if (res.status === 401) throw new AdminError('Your session ended. Sign in again.', 'expired');
  if (res.status === 403) {
    throw new AdminError(
      'This account is not an admin. Add it to aqrab_admins (step 4 in supabase/setup.sql).',
      'not_admin',
    );
  }
  if (res.status === 404) {
    throw new AdminError('An admin function is missing. Run supabase/setup.sql again in the SQL Editor.', 'config');
  }
  if (!res.ok) throw new AdminError(`Supabase error (${res.status}). Try again.`, 'server');
  return (await res.json()) as T;
}

export function fetchSummary(cfg: AdminConfig, s: Session, days: number, tz: string, f: typeof fetch = fetch): Promise<Summary> {
  return rpc<Summary>(cfg, s, 'aqrab_admin_summary', { p_days: days, p_tz: tz }, f);
}

export function fetchInsights(cfg: AdminConfig, s: Session, days: number, f: typeof fetch = fetch): Promise<Insights> {
  return rpc<Insights>(cfg, s, 'aqrab_admin_insights', { p_days: days }, f);
}

export function fetchDevices(cfg: AdminConfig, s: Session, days: number, limit = 200, f: typeof fetch = fetch): Promise<DeviceList> {
  return rpc<DeviceList>(cfg, s, 'aqrab_admin_devices', { p_days: days, p_limit: limit }, f);
}

// Signs in again with the refresh token when the access token is about to end.
export async function withFreshSession(
  cfg: AdminConfig,
  s: Session,
  f: typeof fetch = fetch,
  now = Date.now(),
): Promise<Session> {
  return s.expiresAt - now > 60_000 ? s : refresh(cfg, s, f, now);
}
