// Stats for the product owner, read live from this device's storage.
// English only on purpose: an internal tool, not part of the app.
// One device only. It is not an admin panel: that needs a server.
import type { ReactNode } from 'react';

import { useTranslation } from 'react-i18next';
import { pct } from '../components/colors';
import { RateBar } from '../components/RateBar';
import { hasAnyStatus, tally, weakest, WINDOW } from '../lib/consistency';
import { lastNDays } from '../lib/day';
import { dailyRows, prayerRateRows, statusMix } from '../lib/usage';
import { useAppStore } from '../store/useAppStore';
import { PRAYERS } from '../types';

const STATUS_LABEL = { masjid: 'At Masjid', jamaah: 'In Jamaah', on_time: 'On time', late: 'Late', missed: 'Missed', excused: 'Excused' };
const PRAYER_LABEL = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };

export function Admin() {
  useTranslation(); // re-render on language change
  const data = useAppStore((s) => s.data);
  const today = useAppStore((s) => s.today);
  const sends = useAppStore((s) => s.sendsUsage);
  const { go, eventCounts } = useAppStore.getState();

  const days = data.days;
  const r = tally(days, lastNDays(WINDOW, today), undefined, today);
  const logged = Object.keys(days).filter((k) => hasAnyStatus(days[k])).sort();
  let logs = 0;
  let sunnahs = 0;
  for (const log of Object.values(days)) {
    for (const p of PRAYERS) {
      if (log[p].status) logs++;
      if (log[p].sunnah) sunnahs++;
    }
  }
  const w = weakest(days, today);
  const mix = statusMix(days).sort((a, b) => b.count - a.count);
  const mixMax = Math.max(1, ...mix.map((m) => m.count));
  const rows14 = dailyRows(days, 14, today);
  const max14 = Math.max(1, ...rows14.map((d) => d.prayers_logged));
  const events = Object.entries(eventCounts()).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div dir="ltr" lang="en" className="flex flex-col gap-3.5 font-latin">
      <div className="flex items-center justify-between">
        <h1 className="text-[21px] font-semibold">Admin</h1>
        <button type="button" onClick={() => go('settings')} className="rounded-[11px] bg-card px-3 py-1.5 text-[13px]">
          Close
        </button>
      </div>
      <div className="text-[12.5px] text-faint">Live from this device. Updates every time you log a prayer.</div>

      <div className="flex items-stretch gap-2.5">
        <Tile label="Consistency, 30 days" value={pct(r.rate)} />
        <Tile label="On time" value={pct(r.onTimeRate)} />
      </div>

      <Card>
        <Line k="Days with a log" v={logged.length} />
        <Line k="Prayers logged" v={logs} />
        <Line k="Sunnah ticks" v={sunnahs} />
        <Line k="First day logged" v={logged[0] ?? '-'} />
        <Line k="Weakest prayer" v={w ? `${PRAYER_LABEL[w.prayer]} ${Math.round(w.rate * 100)}%` : 'none yet'} />
      </Card>

      <Card title="Rate per prayer, 30 days">
        {prayerRateRows(days, today).map((row) => (
          <RateBar key={row.prayer} label={PRAYER_LABEL[row.prayer]} value={row.prayed_rate / 100} text={`${row.prayed_rate}%`} />
        ))}
      </Card>

      <Card title="Which status gets chosen">
        {mix.length === 0 && <div className="text-[12.5px] text-faint">Nothing logged yet.</div>}
        {mix.map((m) => (
          <RateBar key={m.status} label={STATUS_LABEL[m.status]} value={m.count / mixMax} text={String(m.count)} />
        ))}
      </Card>

      <Card title="Prayers logged, last 14 days">
        <div className="flex gap-1.5">
          {rows14.map((d) => (
            <div key={d.date} className="flex h-[60px] flex-1 flex-col justify-end gap-[3px]">
              <div className="rounded-[3px] bg-green" style={{ height: `${Math.max(3, Math.round((d.prayers_logged / max14) * 100))}%` }} />
              <div className="text-center text-[9px] text-faint">{d.date.slice(8)}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Events counted">
        {events.length === 0 && <div className="text-[12.5px] text-faint">No events yet.</div>}
        {events.map(([name, n]) => (
          <Line key={name} k={name} v={n} />
        ))}
      </Card>

      <Card>
        <Line k="Language" v={data.language} />
        <Line k="Gender" v={data.gender ?? '-'} />
        <Line k="Sending to a server" v={sends ? 'yes' : 'no'} />
      </Card>

      <div className="rounded-[14px] bg-card2 px-3 py-2.5 text-[13.5px] text-muted">
        This is one device, read straight from this browser. Seeing every user at once needs a server. Everything here
        is the same data the app would send.
      </div>
    </div>
  );
}

function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-[18px] bg-card p-4">
      {title && <h2 className="mb-1 text-[13px] font-medium text-muted">{title}</h2>}
      {children}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex-1 rounded-[18px] bg-card p-4">
      <div className="text-[12.5px] text-faint">{label}</div>
      <div className="text-[40px] leading-tight font-semibold">{value}</div>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string | number }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[13px] text-muted">{k}</span>
      <b>{v}</b>
    </div>
  );
}
