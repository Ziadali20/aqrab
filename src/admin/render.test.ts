import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Report } from './AdminPanel';
import { DevicesTable } from './DevicesTable';
import { TABS, TAB_LABEL, TabBody, type Answers, type Tab } from './Insights';
// The real answer of aqrab_admin_insights from a test Postgres with app-shaped rows,
// one junk row and two devices that came back on another day (25 Dec 2026).
import sample from './insights.sample.json';
import { EVENTS } from '../lib/usage';
import { findings, type Insights as InsightsData, type Summary } from './summary';
import { word } from './ui';

const base: Summary = {
  days: 7, tz: 'Africa/Cairo', since: '2026-11-24', today: '2026-11-30',
  devices_all_time: 12, devices_in_range: 9, pings_in_range: 140,
  active_per_day: [{ date: '2026-11-29', value: 7 }, { date: '2026-11-30', value: 9 }],
  new_per_day: [{ date: '2026-11-30', value: 2 }],
  outcomes_per_day: [{ date: '2026-11-30', prayed: 30, missed: 5, excused: 5, devices: 9 }],
  prayer_rates: [{ prayer: 'asr', prayed_rate: 55, on_time_rate: 40, devices: 9 }],
  gender: [{ key: 'female', value: 5 }, { key: 'male', value: 4 }],
  language: [{ key: 'ar', value: 8 }, { key: 'en', value: 1 }],
  versions: [{ key: '0.3.0', value: 9 }],
  events: [{ key: 'prayer_logged', value: 80 }],
};

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const ins = sample as unknown as InsightsData;
const answers = (over: Partial<Answers> = {}): Answers => ({ s: base, ins, devices: null, days: 7, ...over });
const tab = (t: Tab, a: Answers = answers()) => text(renderToString(createElement(TabBody, { tab: t, a })));
const clean = (t: string) => expect(t.replace('TypeError: x is undefined', '')).not.toMatch(/undefined|NaN|null|Invalid/);

test('the report shows every section and opens on the one asked for', () => {
  const html = renderToString(createElement(Report, { a: answers(), start: 'prayers' }));
  const t = text(html);
  for (const l of Object.values(TAB_LABEL)) expect(t).toContain(l);
  expect(html).toMatch(/aria-selected="true"[^>]*>Prayers/);
  expect(t).toContain('Each prayer');
});

test('overview: four numbers, what to look at first, one chart', () => {
  const t = tab('overview');
  clean(t);
  expect(t).toContain('75%'); // 30 prayed of (9 * 5 - 5) = 40
  expect(t).toContain('25% 2 of 8 devices'); // came back on another day
  expect(t).toContain('2 new, 12 all time');
  expect(t).toContain('The app had 3 errors');
  expect(t).toContain('2 of 6 new users did not finish onboarding');
  expect(t).toContain('Only 9 devices so far');
  // a header row, then every day of the range, quiet days as 0
  const html = renderToString(createElement(TabBody, { tab: 'overview', a: answers() }));
  expect((html.match(/<tr/g) ?? []).length).toBe(1 + 7);
  // 30 Nov: 9 active, 2 of them new, so 7 came back
  expect(html).toContain('Mon 30 Nov: All 9, Coming back 7, New 2');
});

test('findings: worst first, and "least" only when there is something to compare', () => {
  const f = findings(base, ins);
  expect(f[0]).toEqual({ tone: 'problem', tab: 'quality', text: 'The app had 3 errors' });
  expect(f.some((x) => x.text.includes('prayed least'))).toBe(false); // only Asr has a rate
  const two: Summary = { ...base, prayer_rates: [...base.prayer_rates, { prayer: 'fajr', prayed_rate: 30, on_time_rate: 20, devices: 9 }] };
  expect(findings(two, null)).toEqual([{ tone: 'look', tab: 'prayers', text: 'Fajr is prayed least: 30%' }]);
  const calm = { ...ins, errors: [], load_ms: null, funnel: { step1: 0, step2: 0, done: 0 }, logging: { ...ins.logging, closed_no_pick: 0 } };
  expect(findings(base, calm)).toEqual([]);
  expect(tab('overview', answers({ ins: calm }))).toContain('Nothing stands out');
});

test('prayers: rates, totals, how late and the hour of day', () => {
  const t = tab('prayers');
  clean(t);
  expect(t).toContain('Asr 55% prayed');
  expect(renderToString(createElement(TabBody, { tab: 'prayers', a: answers() }))).toContain('On time % 40, Late % 15');
  expect(t).toContain('Excused (never counted as missed)');
  expect(t).toContain('Same day');
  expect(t).toContain('Hour people log');
  expect((renderToString(createElement(TabBody, { tab: 'prayers', a: answers() })).match(/<tr/g) ?? []).length).toBe(7 + 24);
});

test('usage: onboarding and logging, in plain words, no code names', () => {
  const t = tab('usage');
  clean(t);
  expect(t).toContain('Reached the gender step 5 83%');
  expect(t).toContain('Tapped Start 4 67%');
  expect(t).toContain('Closed without a choice 6 18%'); // 6 of 33
  expect(t).toContain('Prayer logged 80');
  expect(t).not.toMatch(/[a-z]_[a-z]/);
});

test('every event the app can send has a plain name', () => {
  for (const e of EVENTS) expect(word(e), e).not.toBe(e);
});

test('devices and quality', () => {
  const d = tab('devices');
  clean(d);
  expect(d).toContain('Africa/Cairo');
  expect(d).toContain('Home screen');
  expect(d).toContain('iPhone, iPad');
  expect(d).toContain('could not load');
  const q = tab('quality');
  clean(q);
  expect(q).toContain('585 ms');
  expect(q).toContain('1.4 s');
  expect(q).toContain('TypeError: x is undefined');
  expect(q).toContain('main.js:12, on 2 devices');
});

test('prayer log: per prayer, day by day and per device', () => {
  const t = tab('test');
  clean(t);
  expect(t).toContain('2 devices. The percentage is prayed, without excused.');
  expect(t).toContain('Day by day');
  expect(t).toContain('dev-0');
  expect(t).toContain('80% 8 of 10');
});

test('empty parts say so instead of showing zeros', () => {
  const empty: InsightsData = {
    ...ins, context_devices: 0, platform: [], browser: [], installed: [], screen: [], timezone: [], locale: [],
    load_ms: { median: null, p90: null, n: 0 }, errors: [], test_log: { devices: 0, cells: [], sunnah: [] },
    funnel: { step1: 0, step2: 0, done: 0 },
  };
  const a = answers({ ins: empty });
  for (const t of TABS) clean(tab(t, a));
  expect(tab('devices', a)).toContain('No phone details yet');
  expect(tab('quality', a)).toContain('No errors');
  expect(tab('test', a)).toContain('No prayer log yet');
  const none: Summary = {
    ...base, devices_all_time: 0, devices_in_range: 0, pings_in_range: 0,
    active_per_day: [], new_per_day: [], outcomes_per_day: [], prayer_rates: [],
    gender: [], language: [], versions: [], events: [],
  };
  expect(text(renderToString(createElement(Report, { a: answers({ s: none }) })))).toContain('No data yet');
});

test('an older database: no insights at all, or insights without the new fields', () => {
  const a = answers({ ins: null });
  clean(tab('overview', a));
  expect(tab('usage', a)).toContain('newest database setup');
  const old = { ...ins } as Partial<InsightsData>;
  delete old.returning; delete old.devices_seen; delete old.avg_days_seen; delete old.per_device; delete old.log_hours;
  const b = answers({ ins: { ...(old as InsightsData), test_log: { devices: 1, cells: ins.test_log.cells, sunnah: [] } } });
  for (const t of TABS) clean(tab(t, b));
});

test('the devices table shows a short id, counts, and says when the list is cut', () => {
  const list = {
    total: 3,
    devices: [
      { device: '3f9c1a2b-aaaa-bbbb', first_seen: '2026-11-01T10:00:00Z', last_seen: '2026-11-30T18:30:00Z', reports: 9,
        app_version: '0.3.0', language: 'ar', gender: 'female', opens: 12, prayers_logged: 40 },
      { device: 'b2', first_seen: 'garbage', last_seen: '2026-11-29T08:00:00Z', reports: 1,
        app_version: null, language: null, gender: null, opens: 0, prayers_logged: 0 },
    ],
  };
  const t = text(renderToString(createElement(DevicesTable, { list, days: 30 })));
  expect(t).not.toMatch(/undefined|NaN|null|Invalid/);
  expect(t).toContain('3f9c1a2b');
  expect(t).not.toContain('3f9c1a2b-aaaa');
  expect(t).toContain('newest 2 of 3 active');
  expect(t).toContain('40');
});

test('the devices table shows the phone once the device sent its details', () => {
  const list = {
    total: 2,
    devices: [
      { device: 'aaaa1111', first_seen: '2026-12-01T10:00:00Z', last_seen: '2026-12-25T18:30:00Z', reports: 3,
        app_version: '0.4.0', language: 'ar', gender: 'male', opens: 4, prayers_logged: 9,
        platform: 'ios', browser: 'safari', installed: true },
      { device: 'bbbb2222', first_seen: '2026-12-01T10:00:00Z', last_seen: '2026-12-24T18:30:00Z', reports: 1,
        app_version: '0.3.0', language: 'ar', gender: null, opens: 1, prayers_logged: 0 },
    ],
  };
  const t = text(renderToString(createElement(DevicesTable, { list, days: 30 })));
  expect(t).toContain('iPhone, iPad, Safari Home screen Man, Arabic');
  expect(t).not.toMatch(/undefined|null/);
});
