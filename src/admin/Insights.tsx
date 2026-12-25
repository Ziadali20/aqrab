// The admin dashboard's sections (redesigned 26 Dec 2026): Overview, Prayers,
// Prayer log, Usage, Devices, Quality. Each reads the three admin answers: the
// totals (Summary), how the app is used (Insights) and the devices list.
// English only: an internal tool.

import type { ReactNode } from 'react';
import { STATUS_FILL } from '../components/colors';
import { PRAYERS } from '../types';
import { BarChart } from './BarChart';
import { DevicesTable } from './DevicesTable';
import { fillDays, findings, prayedShare, share, sumBy, type DeviceList, type Insights as Data, type KeyValue, type Summary } from './summary';
import {
  Card, dec, Legend, Line, More, ms, Note, num, PartsBar, pct, PRAYER_LABEL, Row, Rows, shortDay, STATUS_LABEL, STATUS_ORDER, statusColour, Tile, when,
} from './ui';

export const TABS = ['overview', 'prayers', 'test', 'usage', 'devices', 'quality'] as const;
export type Tab = (typeof TABS)[number];
export const TAB_LABEL: Record<Tab, string> = {
  overview: 'Overview', prayers: 'Prayers', test: 'Prayer log', usage: 'Usage', devices: 'Devices', quality: 'Quality',
};
export const TAB_ABOUT: Record<Tab, string> = {
  overview: 'The main numbers, and what to look at first.',
  prayers: 'How much people pray and when they log it. Totals only.',
  test: 'Each prayer, day by day.',
  usage: 'What people do in the app, from the first open on.',
  devices: 'Which phones people use.',
  quality: 'Speed and errors.',
};

const BLUE = 'var(--color-accent)';
const BLUE_SOFT = '#9db9d2';

export interface Answers {
  s: Summary;
  ins: Data | null; // null if the insights could not load
  devices: DeviceList | null;
  days: number;
}

export function TabBody({ tab, a, go = () => {} }: { tab: Tab; a: Answers; go?: (t: Tab) => void }) {
  if (tab === 'overview') return <Overview a={a} go={go} />;
  if (tab === 'prayers') return <Prayers a={a} />;
  if (a.ins === null) return <Note>This part needs the newest database setup. Run supabase/setup.sql again, then Refresh.</Note>;
  if (tab === 'usage') return <Usage s={a.s} d={a.ins} />;
  if (tab === 'devices') return <Devices s={a.s} d={a.ins} devices={a.devices} days={a.days} />;
  if (tab === 'quality') return <Quality d={a.ins} />;
  return <PrayerLog d={a.ins} />;
}

// Two columns from a tablet up; each card keeps its own height.
const Two = ({ children }: { children: ReactNode }) => <div className="grid items-start gap-4 md:grid-cols-2">{children}</div>;

// ---------- Overview ----------

function Overview({ a, go }: { a: Answers; go: (t: Tab) => void }) {
  const { s, ins } = a;
  const fresh = fillDays(s.since, s.today, s.new_per_day);
  const newBy = new Map(fresh.map((d) => [d.date, d.value]));
  const active = fillDays(s.since, s.today, s.active_per_day);
  const todo = findings(s, ins);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Active devices" value={String(s.devices_in_range)} sub={`${sumBy(fresh, (d) => d.value)} new, ${s.devices_all_time} all time`} />
        <Tile
          label="Came back another day"
          value={ins?.returning !== undefined ? pct(share(ins.returning, ins.devices_seen ?? 0)) : '—'}
          sub={ins?.returning !== undefined ? `${ins.returning} of ${ins.devices_seen ?? 0} devices` : undefined}
        />
        <Tile
          label="Prayers logged"
          value={dec(ins?.per_device?.logs)}
          sub={ins?.per_device ? `per device, in ${dec(ins.per_device.opens)} opens` : undefined}
        />
        <Tile label="Prayed" value={pct(prayedShare(s.outcomes_per_day))} sub="of prayers that count" />
      </div>

      <Card title="Look at first">
        {todo.length === 0 ? (
          <div className="text-[13px] text-muted">Nothing stands out in this period.</div>
        ) : (
          <ul className="-my-1.5">
            {todo.map((f) => (
              <li key={f.text} className="border-t border-line first:border-t-0">
                <button type="button" onClick={() => go(f.tab)} className="flex w-full items-center gap-3 py-2.5 text-start text-[13.5px]">
                  <Mark problem={f.tone === 'problem'} />
                  <span className="flex-1">{f.text}</span>
                  <span className="flex-none text-[12.5px] font-medium text-accent">Open {TAB_LABEL[f.tab]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {s.devices_in_range < 20 && (
          <p className="mt-3 text-[12.5px] text-faint">
            {`Only ${s.devices_in_range} ${s.devices_in_range === 1 ? 'device' : 'devices'} so far, so read the percentages as a hint.`}
          </p>
        )}
      </Card>

      <BarChart
        title="Active devices per day"
        series={[{ label: 'Coming back', colour: BLUE }, { label: 'New', colour: BLUE_SOFT }]}
        totalLabel="All"
        bars={active.map((d) => {
          const n = Math.min(d.value, newBy.get(d.date) ?? 0);
          return { label: shortDay(d.date), values: [d.value - n, n] };
        })}
        format={num}
      />
    </>
  );
}

// The shape says it too, not only the colour.
function Mark({ problem }: { problem: boolean }) {
  return (
    <span
      role="img"
      aria-label={problem ? 'Problem' : 'Worth a look'}
      className={`flex size-5 flex-none items-center justify-center rounded-full text-[12px] leading-none font-semibold ${problem ? 'bg-[#b64625] text-white' : 'bg-accent-soft text-accent'}`}
    >
      {problem ? '!' : 'i'}
    </span>
  );
}

// ---------- Prayers ----------

function Prayers({ a }: { a: Answers }) {
  const { s, ins } = a;
  const outcomes = new Map(s.outcomes_per_day.map((o) => [o.date, o]));
  const daily = fillDays(s.since, s.today, []).map((d) => {
    const o = outcomes.get(d.date);
    return { label: shortDay(d.date), values: [o ? prayedShare([o]) : null] };
  });
  const parts = [
    { label: 'Prayed', value: sumBy(s.outcomes_per_day, (o) => o.prayed), colour: STATUS_FILL.jamaah },
    { label: 'Missed', value: sumBy(s.outcomes_per_day, (o) => o.missed), colour: STATUS_FILL.missed },
    { label: 'Excused', value: sumBy(s.outcomes_per_day, (o) => o.excused), colour: STATUS_FILL.excused },
  ];
  return (
    <>
      <Two>
        <Card title="Each prayer" hint="Average over devices, last 30 days on each phone.">
          <Legend items={[{ label: 'On time', colour: STATUS_FILL.jamaah }, { label: 'Late', colour: STATUS_FILL.late }]} />
          <div className="mt-2.5">
            {PRAYERS.map((p) => {
              const r = s.prayer_rates.find((x) => x.prayer === p);
              return (
                <div key={p} className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-3 py-[7px] text-[13px]">
                  <span>{PRAYER_LABEL[p]}</span>
                  <PartsBar
                    total={100}
                    parts={
                      r
                        ? [
                            { label: 'On time %', value: r.on_time_rate, colour: STATUS_FILL.jamaah },
                            { label: 'Late %', value: Math.max(0, r.prayed_rate - r.on_time_rate), colour: STATUS_FILL.late },
                          ]
                        : []
                    }
                  />
                  <span className="min-w-[78px] text-end tabular-nums">
                    {r ? <><b className="font-semibold">{`${r.prayed_rate}%`}</b> <span className="text-faint">prayed</span></> : <span className="text-faint">No data</span>}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
        <Card title="All logged prayers" hint={`Last ${s.days} days, all devices together.`}>
          <PartsBar tall parts={parts} />
          <div className="mt-3">
            {parts.map((p) => (
              <div key={p.label} className="flex items-center gap-2 py-[5px] text-[13px]">
                <span className="size-2.5 rounded-[3px]" style={{ background: p.colour }} />
                <span className="flex-1 text-ink2">
                  {p.label}
                  {p.label === 'Excused' && <span className="text-faint"> (never counted as missed)</span>}
                </span>
                <b className="font-semibold tabular-nums">{p.value}</b>
              </div>
            ))}
          </div>
        </Card>
      </Two>

      <BarChart title="Prayed, day by day" hint="Only devices that logged that day." series={[{ label: 'Prayed', colour: STATUS_FILL.jamaah }]} bars={daily} format={pct} max={1} />

      {ins && (
        <Two>
          <Card title="How late people log" hint="Days between the prayer and logging it.">
            <Rows rows={ins.how_late} />
          </Card>
          {ins.log_hours && (
            <BarChart
              title="Hour people log"
              hint="In the phone's own time."
              series={[{ label: 'Prayers', colour: BLUE }]}
              bars={ins.log_hours.map((h) => ({ label: `${String(h.key).padStart(2, '0')}:00`, values: [h.value] }))}
              ticks={['00:00', '06:00', '12:00', '18:00', '23:00']}
              format={num}
            />
          )}
        </Two>
      )}
    </>
  );
}

// ---------- Prayer log (test version only) ----------

const PRAYED = ['masjid', 'jamaah', 'on_time', 'late'];

function PrayerLog({ d }: { d: Data }) {
  const t = d.test_log;
  if (!t || t.devices === 0) {
    return <Note>No prayer log yet.</Note>;
  }
  const perDay = t.per_day ?? [];
  const days = [...new Set(perDay.map((r) => r.date))].sort().slice(-30);
  const at = (rows: { status: string; value: number }[], s: string) => rows.find((r) => r.status === s)?.value ?? 0;
  const series = STATUS_ORDER.map((s) => ({ label: STATUS_LABEL[s]!, colour: statusColour(s) }));
  return (
    <>
      <Card title="Each prayer" hint={`${t.devices} ${t.devices === 1 ? 'device' : 'devices'}. The percentage is prayed, without excused.`}>
        <Legend items={series} />
        <div className="mt-2.5">
          {PRAYERS.map((p) => {
            const rows = t.cells.filter((c) => c.prayer === p);
            const counted = sumBy(rows, (r) => (r.status === 'excused' ? 0 : r.value));
            const sunnah = t.sunnah.find((x) => x.key === p)?.value ?? 0;
            return (
              <div key={p} className="grid grid-cols-[60px_minmax(0,1fr)_36px_72px] items-center gap-3 py-[7px] text-[13px]">
                <span>{PRAYER_LABEL[p]}</span>
                <PartsBar tall parts={STATUS_ORDER.map((s) => ({ label: STATUS_LABEL[s]!, value: at(rows, s), colour: statusColour(s) }))} />
                <b className="text-end font-semibold tabular-nums">{pct(share(sumBy(rows, (r) => (PRAYED.includes(r.status) ? r.value : 0)), counted))}</b>
                <span className="text-end whitespace-nowrap text-faint tabular-nums">{`Sunnah ${sunnah}`}</span>
              </div>
            );
          })}
        </div>
      </Card>

      {days.length > 0 && (
        <BarChart
          title="Day by day"
          hint="Number of prayers with each status."
          series={series}
          bars={days.map((day) => {
            const rows = perDay.filter((r) => r.date === day);
            return { label: shortDay(day), values: STATUS_ORDER.map((s) => at(rows, s)) };
          })}
          format={num}
        />
      )}

      {t.by_device && t.by_device.length > 0 && (
        <Card title="Each device" hint="A prayer that is not logged counts as not prayed.">
          <div className="-mx-5 overflow-x-auto px-5">
            <table className="w-full min-w-[480px] text-[13px]">
              <thead className="text-faint">
                <tr>
                  <th className="py-2 pe-4 text-start font-normal">Device</th>
                  <th className="py-2 pe-4 text-start font-normal">Last day</th>
                  <th className="py-2 pe-4 text-end font-normal">Days</th>
                  <th className="py-2 pe-4 text-end font-normal">Prayed</th>
                  <th className="py-2 text-end font-normal">Sunnah</th>
                </tr>
              </thead>
              <tbody>
                {t.by_device.map((r) => (
                  <tr key={r.device} className="border-t border-line">
                    <td className="py-2 pe-4 text-muted" title={r.device}>{r.device.slice(0, 8)}</td>
                    <td className="py-2 pe-4 whitespace-nowrap">{shortDay(r.last_day)}</td>
                    <td className="py-2 pe-4 text-end tabular-nums">{r.days}</td>
                    <td className="py-2 pe-4 text-end tabular-nums">
                      <b className="font-semibold">{pct(share(r.prayed, r.counted))}</b> <span className="text-faint">{`${r.prayed} of ${r.counted}`}</span>
                    </td>
                    <td className="py-2 text-end tabular-nums">{r.sunnah}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}

// ---------- Usage ----------

function Usage({ s, d }: { s: Summary; d: Data }) {
  const f = d.funnel;
  const L = d.logging;
  const N = d.navigation;
  return (
    <>
      <Card title="Onboarding" hint="Devices that reached each step. A drop shows where new users stop.">
        <Row label="Saw the language step" value={f.step1 ? 1 : null} text={String(f.step1)} />
        <Row label="Reached the gender step" value={share(f.step2, f.step1)} text={String(f.step2)} />
        <Row label="Tapped Start" value={share(f.done, f.step1)} text={String(f.done)} />
      </Card>
      <Two>
        <Card title="Logging a prayer">
          <Line k="Status list opened" v={L.sheet_opened} />
          <Line k="Prayers logged" v={L.prayer_logged} />
          <Line k="Closed without a choice" v={L.closed_no_pick} sub={pct(share(L.closed_no_pick, L.sheet_opened))} />
          <Line k="Sunnah tapped" v={L.sunnah_toggled} />
          <Line k="Undo used" v={L.undo_status + L.undo_sunnah} />
        </Card>
        <Card title="Moving around">
          <Line k="Month opened" v={N.month_opened} />
          <Line k="Moved to another month" v={N.month_prev + N.month_next} />
          <Line k="Day picked in Month" v={N.month_day} />
          <Line k="Day picked on Home" v={N.strip_day} />
          <Line k="Language or gender changed" v={N.language + N.gender} />
        </Card>
        <Card title="Screens opened">
          <Rows rows={d.screens} />
        </Card>
        <Card title="Who uses it" hint="Devices, by the choices made in the app.">
          <Rows rows={s.gender} />
          <div className="my-2 border-t border-line" />
          <Rows rows={s.language} />
        </Card>
      </Two>
      <Card title="All events" hint="Everything the app counts, for checking.">
        <More label={`Show all ${s.events.length}`}>
          <Rows rows={s.events} show={99} />
        </More>
      </Card>
    </>
  );
}

// ---------- Devices ----------

function Devices({ s, d, devices, days }: { s: Summary; d: Data; devices: DeviceList | null; days: number }) {
  const cards: [string, KeyValue[]][] = [
    ['Phone', d.platform], ['Browser', d.browser], ['Opened from', d.installed], ['App version', s.versions],
  ];
  const extra: [string, KeyValue[]][] = [['Time zone', d.timezone], ['Phone language', d.locale], ['Screen width', d.screen]];
  const grid = (list: [string, KeyValue[]][]) => (
    <Two>
      {list.map(([t, rows]) => (
        <Card key={t} title={t}>
          <Rows rows={rows} show={4} />
        </Card>
      ))}
    </Two>
  );
  return (
    <>
      {d.context_devices === 0 ? (
        <Note>No phone details yet. They arrive with the next report from each phone.</Note>
      ) : (
        <div>
          {grid(cards)}
          <div className="mt-2">
            <More label="Time zone, phone language and screen width">{grid(extra)}</More>
          </div>
        </div>
      )}
      {devices ? <DevicesTable list={devices} days={days} /> : <Note>The devices list could not load. Try Refresh.</Note>}
    </>
  );
}

// ---------- Quality ----------

function Quality({ d }: { d: Data }) {
  const total = sumBy(d.errors, (e) => e.count);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tile label="Usual load time" value={ms(d.load_ms?.median)} sub={`median of ${d.load_ms?.n ?? 0} devices`} />
        <Tile label="Slow load time" value={ms(d.load_ms?.p90)} sub="1 in 10 is slower" />
        <Tile label="Errors" value={String(total)} sub={`last ${d.days} days`} />
      </div>
      <Card title="Errors" hint="Caught on the phone, at most 5 each time the app is open.">
        {d.errors.length === 0 ? (
          <div className="text-[13px] text-muted">No errors in this period.</div>
        ) : (
          <ul className="-my-2">
            {d.errors.map((e, i) => (
              <li key={i} className="border-t border-line py-2.5 text-[13px] first:border-t-0">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="min-w-0 font-medium break-words">{e.message}</span>
                  <b className="flex-none font-semibold tabular-nums">{`${e.count}×`}</b>
                </div>
                <div className="mt-0.5 text-[12.5px] break-words text-faint">
                  {`${e.source || 'Place unknown'}, on ${e.devices} ${e.devices === 1 ? 'device' : 'devices'}, last ${when(e.last_at)}`}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
