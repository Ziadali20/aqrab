import { describe, expect, test, vi } from 'vitest';
import { AdminError, configFrom, fetchDevices, fetchInsights, fetchSummary, signIn, withFreshSession, type Session } from './api';
import { fillDays, prayedShare } from './summary';

const cfg = { base: 'https://abc.supabase.co', key: 'sb_publishable_x' };
const json = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
const session: Session = { accessToken: 'at', refreshToken: 'rt', expiresAt: 10_000_000, email: 'me@x.com' };

async function failsWith(p: Promise<unknown>, kind: AdminError['kind']) {
  const e = await p.then(() => null, (err: unknown) => err);
  expect(e).toBeInstanceOf(AdminError);
  expect((e as AdminError).kind).toBe(kind);
}

describe('configFrom', () => {
  test('takes the base URL from the app endpoint', () => {
    expect(configFrom('https://abc.supabase.co/rest/v1/aqrab_pings', 'k')).toEqual({ base: 'https://abc.supabase.co', key: 'k' });
  });
  test('nothing set, or a broken URL', () => {
    expect(configFrom('', 'k')).toBeNull();
    expect(configFrom('https://abc.supabase.co/x', '')).toBeNull();
    expect(configFrom('not a url', 'k')).toBeNull();
  });
});

describe('signIn', () => {
  test('posts email and password with the public key, returns a session', async () => {
    const f = json(200, { access_token: 'A', refresh_token: 'R', expires_in: 3600, user: { email: 'me@x.com' } });
    const s = await signIn(cfg, 'me@x.com', 'pw', f as unknown as typeof fetch, 1000);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/auth/v1/token?grant_type=password');
    expect((init.headers as Record<string, string>).apikey).toBe('sb_publishable_x');
    expect(JSON.parse(init.body as string)).toEqual({ email: 'me@x.com', password: 'pw' });
    expect(s).toEqual({ accessToken: 'A', refreshToken: 'R', expiresAt: 1000 + 3600_000, email: 'me@x.com' });
  });
  test('wrong password', async () => {
    await failsWith(signIn(cfg, 'a', 'b', json(400, { error: 'invalid_grant' }) as unknown as typeof fetch), 'login');
  });
  test('no network', async () => {
    const f = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;
    await failsWith(signIn(cfg, 'a', 'b', f), 'network');
  });
});

describe('fetchSummary', () => {
  test('calls the function with the user token', async () => {
    const f = json(200, { days: 30 });
    await fetchSummary(cfg, session, 30, 'Africa/Cairo', f as unknown as typeof fetch);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/rest/v1/rpc/aqrab_admin_summary');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer at');
    expect(JSON.parse(init.body as string)).toEqual({ p_days: 30, p_tz: 'Africa/Cairo' });
  });
  test('not an admin', async () => {
    await failsWith(fetchSummary(cfg, session, 30, 'UTC', json(403, {}) as unknown as typeof fetch), 'not_admin');
  });
  test('expired token', async () => {
    await failsWith(fetchSummary(cfg, session, 30, 'UTC', json(401, {}) as unknown as typeof fetch), 'expired');
  });
  test('setup.sql not run yet', async () => {
    await failsWith(fetchSummary(cfg, session, 30, 'UTC', json(404, {}) as unknown as typeof fetch), 'config');
  });
});

describe('fetchInsights (25 Dec 2026)', () => {
  test('calls the insights function with the range', async () => {
    const f = json(200, { days: 7 });
    await fetchInsights(cfg, session, 7, f as unknown as typeof fetch);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/rest/v1/rpc/aqrab_admin_insights');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer at');
    expect(JSON.parse(init.body as string)).toEqual({ p_days: 7 });
  });
  test('missing function means setup.sql needs running again', async () => {
    await failsWith(fetchInsights(cfg, session, 7, json(404, {}) as unknown as typeof fetch), 'config');
  });
});

describe('fetchDevices', () => {
  test('calls the devices function with the range and limit', async () => {
    const f = json(200, { total: 0, devices: [] });
    await fetchDevices(cfg, session, 7, 50, f as unknown as typeof fetch);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/rest/v1/rpc/aqrab_admin_devices');
    expect(JSON.parse(init.body as string)).toEqual({ p_days: 7, p_limit: 50 });
  });
  test('missing function means setup.sql needs running again', async () => {
    await failsWith(fetchDevices(cfg, session, 7, 50, json(404, {}) as unknown as typeof fetch), 'config');
  });
});

describe('withFreshSession', () => {
  test('keeps a token with time left', async () => {
    const f = vi.fn();
    expect(await withFreshSession(cfg, session, f as unknown as typeof fetch, 0)).toBe(session);
    expect(f).not.toHaveBeenCalled();
  });
  test('refreshes a token about to end', async () => {
    const f = json(200, { access_token: 'A2', refresh_token: 'R2', expires_in: 3600 });
    const s = await withFreshSession(cfg, session, f as unknown as typeof fetch, session.expiresAt - 1000);
    expect(s.accessToken).toBe('A2');
    expect(s.email).toBe('me@x.com');
  });
  test('a failed refresh means sign in again', async () => {
    await failsWith(withFreshSession(cfg, session, json(400, {}) as unknown as typeof fetch, session.expiresAt), 'expired');
  });
});

describe('summary sums', () => {
  test('fillDays puts 0 on quiet days', () => {
    expect(fillDays('2026-11-28', '2026-11-30', [{ date: '2026-11-29', value: 4 }])).toEqual([
      { date: '2026-11-28', value: 0 },
      { date: '2026-11-29', value: 4 },
      { date: '2026-11-30', value: 0 },
    ]);
  });
  test('prayedShare leaves excused out of the total', () => {
    // 2 devices logged: 5 + 5 slots, minus 5 excused = 5; 4 prayed
    expect(prayedShare([{ prayed: 4, excused: 5, devices: 2 }])).toBeCloseTo(4 / 5);
  });
  test('prayedShare with nothing to count', () => {
    expect(prayedShare([])).toBeNull();
    expect(prayedShare([{ prayed: 0, excused: 5, devices: 1 }])).toBeNull();
  });
});
