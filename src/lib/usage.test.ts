import { describe, expect, test, vi } from 'vitest';
import { emptyDay, PRAYERS } from '../types';
import { addDays } from './day';
import { memoryKV } from './memoryKV';
import { emptyData } from './storage';
import { createUsage, dailyRows, DEVICE_KEY, prayerRateRows, QUEUE_KEY, QUEUE_MAX, type Payload, type UsageEnv } from './usage';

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

  test('an event added while a send is out is not lost', async () => {
    let release!: () => void;
    const slow = (() => new Promise<Response>((r) => { release = () => r(new Response(null, { status: 201 })); })) as typeof fetch;
    const { usage } = setup({ endpoint, fetch: slow });
    const first = usage.track('app_opened', sampleData());
    await usage.track('prayer_logged', sampleData()); // queued while the first send is out
    release();
    await first;
    expect(usage.readQueue().map((e) => e.name)).toEqual(['prayer_logged']);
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
