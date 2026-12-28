import { describe, expect, test, vi } from 'vitest';
import { emptyDay, PRAYERS } from '../types';
import { addDays } from './day';
import { memoryKV } from './memoryKV';
import { emptyData } from './storage';
import type { UsageContext } from './context';
import { cleanProps, createUsage, dailyRows, fullLog, FULL_LOG_DAYS, DEVICE_KEY, prayerRateRows, QUEUE_KEY, QUEUE_MAX, type Payload, type UsageEnv } from './usage';

const TODAY = '2026-11-30';
const NOW = new Date(2026, 10, 30, 12, 0);

function setup(over: Partial<UsageEnv> = {}) {
  const kv = memoryKV();
  const fetch = vi.fn(async () => new Response(null, { status: 201 }));
  const env: UsageEnv = {
    kv, endpoint: '', apiKey: '', appVersion: '0.3.0',
    fetch: fetch as unknown as typeof globalThis.fetch,
    online: () => true, now: () => NOW,
    ...over,
  };
  return { kv, fetch, usage: createUsage(env), env };
}

function sampleData() {
  const d = emptyData();
  d.gender = 'female';
  const log = emptyDay();
  log.fajr.status = 'late';
  log.dhuhr.status = 'missed';
  log.asr.status = 'excused';
  d.days[TODAY] = log;
  return d;
}

describe('no endpoint set', () => {
  test('nothing is sent and no device id is created', async () => {
    const { kv, fetch, usage } = setup();
    await usage.track('app_opened', sampleData());
    await usage.track('prayer_logged', sampleData());
    await usage.flush(sampleData());
    expect(fetch).not.toHaveBeenCalled();
    expect(kv.getItem(DEVICE_KEY)).toBeNull();
  });

  test('events are still counted on the device, for Admin', async () => {
    const { usage } = setup();
    await usage.track('app_opened', sampleData());
    await usage.track('prayer_logged', sampleData());
    await usage.track('prayer_logged', sampleData());
    expect(usage.counts()).toEqual({ app_opened: 1, prayer_logged: 2 });
  });
});

describe('with an endpoint', () => {
  const endpoint = 'https://example.test/rest/v1/aqrab_pings';

  test('sends and empties the queue', async () => {
    const { kv, fetch, usage } = setup({ endpoint, apiKey: 'anon' });
    await usage.track('app_opened', sampleData());
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(endpoint);
    expect((init.headers as Record<string, string>).apikey).toBe('anon');
    const body = JSON.parse(init.body as string) as Payload;
    expect(body.events.map((e) => e.name)).toEqual(['app_opened']);
    expect(body.device).toBe(kv.getItem(DEVICE_KEY));
    expect(body.gender).toBe('female');
    expect(usage.readQueue()).toEqual([]);
  });

  test('a new publishable key goes in apikey only, an old JWT key in both', async () => {
    const headersFor = async (apiKey: string) => {
      const { fetch, usage } = setup({ endpoint, apiKey });
      await usage.track('app_opened', sampleData());
      return (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    };
    const pub = await headersFor('sb_publishable_abc');
    expect(pub.apikey).toBe('sb_publishable_abc');
    expect(pub.Authorization).toBeUndefined();
    const jwt = await headersFor('eyJhbGciOiJIUzI1NiJ9.x.y');
    expect(jwt.Authorization).toBe('Bearer eyJhbGciOiJIUzI1NiJ9.x.y');
  });

  test('queues while offline and sends when back online', async () => {
    let online = false;
    const { fetch, usage } = setup({ endpoint, online: () => online });
    await usage.track('app_opened', sampleData());
    await usage.track('prayer_logged', sampleData());
    expect(fetch).not.toHaveBeenCalled();
    expect(usage.readQueue()).toHaveLength(2);
    online = true;
    await usage.flush(sampleData());
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(usage.readQueue()).toHaveLength(0);
  });

  test('a failed send keeps the queue', async () => {
    const { usage } = setup({ endpoint, fetch: (async () => new Response(null, { status: 500 })) as typeof fetch });
    await usage.track('app_opened', sampleData());
    expect(usage.readQueue()).toHaveLength(1);
  });

  test('a network error keeps the queue', async () => {
    const { usage } = setup({ endpoint, fetch: (async () => { throw new Error('offline'); }) as typeof fetch });
    await usage.track('app_opened', sampleData());
    expect(usage.readQueue()).toHaveLength(1);
  });

  // A server that answers only when told to.
  function slowServer(over: Partial<UsageEnv> = {}) {
    const bodies: Payload[] = [];
    const waiting: ((status: number) => void)[] = [];
    const fetch = ((_: unknown, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string) as Payload);
      return new Promise<Response>((r) => waiting.push((status) => r(new Response(null, { status }))));
    }) as typeof globalThis.fetch;
    const answer = async (status: number) => {
      waiting.shift()!(status);
      await new Promise((r) => setTimeout(r)); // let the next send start
    };
    return { bodies, answer, usage: setup({ endpoint, fetch, ...over }).usage };
  }

  test('a prayer logged while a send is out goes right after it, with the newest data', async () => {
    const { usage, bodies, answer } = slowServer();
    void usage.track('sheet_opened', { ...sampleData(), days: {} });
    void usage.track('prayer_logged', sampleData()); // a fast tap: the first send is still out
    expect(bodies).toHaveLength(1);
    await answer(201);
    expect(bodies.map((x) => x.events.map((e) => e.name))).toEqual([['sheet_opened'], ['prayer_logged']]);
    expect(bodies.map((x) => x.daily.some((d) => d.active_devices === 1))).toEqual([false, true]);
    await answer(201);
    expect(usage.readQueue()).toEqual([]);
    expect(bodies).toHaveLength(2); // and it stops there
  });

  test('a phone that stops saving never sends the same events again and again', async () => {
    const kv = memoryKV();
    const real = kv.setItem.bind(kv);
    let full = false;
    kv.setItem = (k: string, v: string) => { if (full) throw new Error('storage full'); real(k, v); };
    const { bodies, answer, usage } = slowServer({ kv });
    void usage.track('sheet_opened', sampleData());
    void usage.track('prayer_logged', sampleData());
    full = true;
    await answer(201);
    expect(bodies).toHaveLength(1);
  });

  test('if that send fails, both events wait and it does not try again and again', async () => {
    const { usage, bodies, answer } = slowServer();
    void usage.track('sheet_opened', sampleData());
    void usage.track('prayer_logged', sampleData());
    await answer(500);
    expect(bodies).toHaveLength(1);
    expect(usage.readQueue().map((e) => e.name)).toEqual(['sheet_opened', 'prayer_logged']);
  });

  test('the payload never says which prayer had which status on which day', async () => {
    const { fetch, usage } = setup({ endpoint });
    await usage.track('app_opened', sampleData());
    const body = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string) as Payload;
    expect(Object.keys(body.daily[0]!).sort()).toEqual(
      ['active_devices', 'date', 'excused', 'installs', 'missed', 'prayed', 'prayers_logged'],
    );
    expect(Object.keys(body.weekly[0]!).sort()).toEqual(['on_time_rate', 'prayed_rate', 'prayer']);
    expect(JSON.stringify(body)).not.toMatch(/"status"|"sunnah"|"days"/);
  });
});

test('the queue is capped', async () => {
  const { kv, usage } = setup();
  for (let i = 0; i < QUEUE_MAX + 20; i++) await usage.track('prayer_logged', sampleData());
  expect(JSON.parse(kv.getItem(QUEUE_KEY)!)).toHaveLength(QUEUE_MAX);
});

describe('rows', () => {
  test('dailyRows counts per day, excused apart', () => {
    const rows = dailyRows(sampleData().days, 2, TODAY);
    expect(rows[0]).toMatchObject({ date: addDays(TODAY, -1), active_devices: 0, prayed: 0 });
    expect(rows[1]).toMatchObject({ date: TODAY, active_devices: 1, prayed: 1, missed: 1, excused: 1, prayers_logged: 2 });
  });

  test('prayerRateRows uses fixed ids, not translated names', () => {
    expect(prayerRateRows({}, TODAY).map((r) => r.prayer)).toEqual([...PRAYERS]);
  });
});

test('At Masjid counts as prayed in the daily row', () => {
  const log = emptyDay();
  log.fajr.status = 'masjid';
  log.dhuhr.status = 'missed';
  const [row] = dailyRows({ [TODAY]: log }, 1, TODAY);
  expect(row).toMatchObject({ prayed: 1, missed: 1, prayers_logged: 2 });
});

describe('more data (25 Dec 2026): event details and device context', () => {
  const endpoint = 'https://example.test/rest/v1/aqrab_pings';
  const CTX: UsageContext = {
    platform: 'android', browser: 'chrome', installed: true, screen_w: 390, screen_h: 870, dpr: 2.6,
    timezone: 'Africa/Cairo', locale: 'ar-EG', load_ms: 400,
  };

  test('an event keeps its small details', async () => {
    const { usage } = setup();
    await usage.track('screen_viewed', sampleData(), { view: 'month' });
    expect(usage.readQueue()[0]).toMatchObject({ name: 'screen_viewed', props: { view: 'month' } });
  });

  test('details are capped: 6 keys, 200 characters', () => {
    const long = 'x'.repeat(500);
    const p = cleanProps({ a: long, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6 })!;
    expect(Object.keys(p)).toHaveLength(6);
    expect((p.a as string).length).toBe(200);
    expect(cleanProps({})).toBeUndefined();
  });

  test('the device context goes with each send', async () => {
    const { fetch, usage } = setup({ endpoint, context: () => CTX });
    await usage.track('app_opened', sampleData());
    const body = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string) as Payload;
    expect(body.context).toEqual(CTX);
  });

  test('before the context column exists, it sends without it, and keeps doing so', async () => {
    const replies = [
      new Response('{"code":"PGRST204","message":"Could not find the \'context\' column of \'aqrab_pings\'"}', { status: 400 }),
      new Response(null, { status: 201 }),
      new Response(null, { status: 201 }),
    ];
    const fetch = vi.fn(async () => replies.shift()!);
    const { usage } = setup({ endpoint, context: () => CTX, fetch: fetch as unknown as typeof globalThis.fetch });
    await usage.track('app_opened', sampleData());
    expect(fetch).toHaveBeenCalledTimes(2);
    const bodies = fetch.mock.calls.map((c) => JSON.parse(((c as unknown as [string, RequestInit])[1]).body as string) as Payload);
    expect(bodies[0]!.context).toEqual(CTX);
    expect(bodies[1]!.context).toBeUndefined();
    expect(usage.readQueue()).toEqual([]); // nothing lost
    await usage.track('prayer_logged', sampleData());
    const third = JSON.parse(((fetch.mock.calls[2] as unknown as [string, RequestInit])[1]).body as string) as Payload;
    expect(third.context).toBeUndefined(); // no second failed try
  });

  test('another 400 is not retried, and the events stay queued', async () => {
    const fetch = vi.fn(async () => new Response('{"message":"bad"}', { status: 400 }));
    const { usage } = setup({ endpoint, context: () => CTX, fetch: fetch as unknown as typeof globalThis.fetch });
    await usage.track('app_opened', sampleData());
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(usage.readQueue()).toHaveLength(1);
  });

  test('still never sends which prayer had which status on which day', async () => {
    const { fetch, usage } = setup({ endpoint, context: () => CTX });
    await usage.track('prayer_logged', sampleData(), { days_back: 0 });
    const raw = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string;
    for (const p of PRAYERS) expect(raw).not.toMatch(new RegExp(`"${p}"\\s*:\\s*\\{`));
    expect(raw).not.toContain('"status"');
    // no status as a value anywhere ("missed" as a daily count's name is fine)
    expect(raw).not.toMatch(/:\s*"(late|missed|masjid|jamaah|on_time|excused)"/);
  });
});

describe('the full log — testing only (25 Dec 2026)', () => {
  const endpoint = 'https://example.test/rest/v1/aqrab_pings';
  const bodyOf = (f: ReturnType<typeof vi.fn>, i = 0) =>
    JSON.parse(((f.mock.calls[i] as unknown as [string, RequestInit])[1]).body as string) as Payload;

  test('not sent unless the test switch says so', async () => {
    for (const sendFullLog of [undefined, () => false]) {
      const { fetch, usage } = setup({ endpoint, sendFullLog });
      await usage.track('prayer_logged', sampleData());
      expect(bodyOf(fetch).log).toBeUndefined();
    }
  });

  test('with the switch: each day\'s five prayers, status and Sunnah', async () => {
    const { fetch, usage } = setup({ endpoint, sendFullLog: () => true });
    await usage.track('prayer_logged', sampleData());
    const log = bodyOf(fetch).log!;
    expect(Object.keys(log)).toEqual([TODAY]);
    expect(log[TODAY]!.fajr).toEqual({ status: 'late', sunnah: false });
    expect(log[TODAY]!.asr.status).toBe('excused');
  });

  test('only the last 30 days, days with nothing saved left out', () => {
    const d = sampleData();
    d.days[addDays(TODAY, -40)] = emptyDay();
    d.days[addDays(TODAY, -29)] = emptyDay();
    const log = fullLog(d.days, TODAY);
    expect(FULL_LOG_DAYS).toBe(30);
    expect(Object.keys(log).sort()).toEqual([addDays(TODAY, -29), TODAY]);
  });

  test('before the log column exists, it sends without it', async () => {
    const replies = [
      new Response('{"code":"PGRST204","message":"Could not find the \'log\' column of \'aqrab_pings\'"}', { status: 400 }),
      new Response(null, { status: 201 }),
    ];
    const fetch = vi.fn(async () => replies.shift()!);
    const { usage } = setup({ endpoint, sendFullLog: () => true, fetch: fetch as unknown as typeof globalThis.fetch });
    await usage.track('prayer_logged', sampleData());
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(bodyOf(fetch, 0).log).toBeDefined();
    expect(bodyOf(fetch, 1).log).toBeUndefined();
    expect(usage.readQueue()).toEqual([]);
  });

  test('both columns missing: drops both and still sends', async () => {
    const replies = [
      new Response('{"message":"Could not find the \'context\' column of \'aqrab_pings\'"}', { status: 400 }),
      new Response('{"message":"Could not find the \'log\' column of \'aqrab_pings\'"}', { status: 400 }),
      new Response(null, { status: 201 }),
    ];
    const fetch = vi.fn(async () => replies.shift()!);
    const ctx = () => ({ platform: 'ios', browser: 'safari', installed: false, screen_w: 390, screen_h: 840, dpr: 3, timezone: 'Africa/Cairo', locale: 'ar', load_ms: 1 }) as const;
    const { usage } = setup({ endpoint, context: ctx, sendFullLog: () => true, fetch: fetch as unknown as typeof globalThis.fetch });
    await usage.track('app_opened', sampleData());
    expect(fetch).toHaveBeenCalledTimes(3);
    const last = bodyOf(fetch, 2);
    expect(last.context).toBeUndefined();
    expect(last.log).toBeUndefined();
    expect(usage.readQueue()).toEqual([]);
  });
});
