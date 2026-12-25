// The small pieces every admin tab is built from.
// Colour rule: teal, amber, red and purple mean a prayer status, as in the app.
// Everything else (devices, screens, taps) is the accent blue.

import type { ReactNode } from 'react';
import { STATUS_FILL } from '../components/colors';
import { keyToDate } from '../lib/day';
import { STATUSES } from '../types';
import { share, sumBy, type KeyValue } from './summary';

export const PRAYER_LABEL = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
export const STATUS_LABEL: Record<string, string> = {
  masjid: 'At Masjid', jamaah: 'In Jamaah', on_time: 'On time', late: 'Late', missed: 'Missed', excused: 'Excused', not_logged: 'Not logged',
};
export const STATUS_ORDER: string[] = [...STATUSES, 'not_logged'];
export const NONE = '#d8d4cc';
export const statusColour = (s: string) => (s in STATUS_FILL ? STATUS_FILL[s as keyof typeof STATUS_FILL] : NONE);

// Plain words for the names the app and the database use.
const WORDS: Record<string, string> = {
  unknown: 'Unknown', male: 'Men', female: 'Women', ar: 'Arabic', en: 'English',
  ios: 'iPhone, iPad', android: 'Android', windows: 'Windows', mac: 'Mac', macos: 'Mac', linux: 'Linux', other: 'Other',
  chrome: 'Chrome', safari: 'Safari', edge: 'Edge', samsung: 'Samsung Internet', firefox: 'Firefox', opera: 'Opera',
  today: 'Today', month: 'Month', settings: 'Settings',
  app_opened: 'App opened', prayer_logged: 'Prayer logged', language_changed: 'Language changed', gender_changed: 'Gender changed',
  backlog_used: 'Older day logged', month_view_opened: 'Month opened', screen_viewed: 'Screen opened',
  first_open_step: 'Onboarding step seen', first_open_done: 'Onboarding finished', update_seen: 'Welcome screen seen (old users)', update_accepted: 'Welcome screen, Continue tapped',
  sheet_opened: 'Status list opened',
  sheet_closed_no_pick: 'Status list closed, no choice', sunnah_toggled: 'Sunnah tapped', undo_used: 'Undo used',
  strip_day_picked: 'Day picked on Home', month_changed: 'Moved to another month', month_day_picked: 'Day picked in Month',
  app_error: 'Error', test_log_switched: 'Prayer log switch changed',
};
export const word = (k: string) => WORDS[k] ?? k;

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`);
export const num = (v: number | null | undefined) => (v === null || v === undefined ? '—' : String(Math.round(v)));
export const dec = (v: number | null | undefined) => (v === null || v === undefined ? '—' : String(v));
export const ms = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : v < 1000 ? `${v} ms` : `${(v / 1000).toFixed(1)} s`;
export const shortDay = (k: string) => keyToDate(k).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const when = (iso: string, clock = true) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', ...(clock ? { hour: '2-digit', minute: '2-digit' } : {}) });
};

export function Card({ title, hint, children, className = '' }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-[18px] bg-card p-5 ${className}`}>
      <h3 className="text-[14.5px] font-semibold">{title}</h3>
      {hint && <p className="mt-0.5 text-[12.5px] leading-relaxed text-faint">{hint}</p>}
      <div className="mt-3.5">{children}</div>
    </section>
  );
}

export function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[18px] bg-card px-5 py-4">
      <div className="text-[12.5px] text-muted">{label}</div>
      <div className="mt-1 text-[28px] leading-tight font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-[12.5px] text-faint">{sub}</div>}
    </div>
  );
}

export function Note({ children, role }: { children: ReactNode; role?: string }) {
  return (
    <div role={role} className="rounded-[14px] bg-card2 px-4 py-3 text-[13px] leading-relaxed text-muted">
      {children}
    </div>
  );
}

// One line per item: name, bar, number. Long lists show the first few.
export function Rows({ rows, show = 5, empty = 'Nothing yet.' }: { rows: KeyValue[]; show?: number; empty?: string }) {
  const total = sumBy(rows, (r) => r.value);
  if (rows.length === 0) return <div className="text-[13px] text-faint">{empty}</div>;
  // Hiding a single row would not save space.
  const cut = rows.length > show + 1 ? show : rows.length;
  const line = (r: KeyValue) => <Row key={r.key} label={word(String(r.key))} value={share(r.value, total)} text={String(r.value)} />;
  return (
    <>
      {rows.slice(0, cut).map(line)}
      {rows.length > cut && <More label={`${rows.length - cut} more`}>{rows.slice(cut).map(line)}</More>}
    </>
  );
}

export function Row({ label, value, text }: { label: string; value: number | null; text: string }) {
  const w = value === null ? 0 : Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] items-center gap-3 py-[5px] text-[13px]">
      <span className="break-words text-ink2">{label}</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-card2">
        <i className="block h-full rounded-full bg-accent" style={{ width: `${w}%` }} />
      </span>
      <span className="min-w-[70px] text-end whitespace-nowrap tabular-nums">
        <b className="font-semibold">{text}</b> <span className="text-faint">{pct(value)}</span>
      </span>
    </div>
  );
}

export function Line({ k, v, sub }: { k: string; v: number | string; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[5px] text-[13px]">
      <span className="text-ink2">{k}</span>
      <span className="tabular-nums">
        <b className="font-semibold">{v}</b>
        {sub && <span className="text-faint"> {sub}</span>}
      </span>
    </div>
  );
}

export function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group mt-1.5">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md py-1 text-[12.5px] font-medium text-accent [&::-webkit-details-marker]:hidden">
        <svg viewBox="0 0 12 12" aria-hidden="true" className="size-2.5 transition-transform group-open:rotate-90">
          <path d="m4 2 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {label}
      </summary>
      <div className="mt-1.5">{children}</div>
    </details>
  );
}

export interface Part {
  label: string;
  value: number;
  colour: string;
}

// Parts of one whole, with a small gap so neighbours never blur together.
export function PartsBar({ parts, total, tall = false }: { parts: Part[]; total?: number; tall?: boolean }) {
  const all = total ?? sumBy(parts, (p) => p.value);
  return (
    <div
      role="img"
      aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}
      className={`flex gap-0.5 overflow-hidden rounded-full ${total !== undefined ? 'bg-card2' : ''} ${tall ? 'h-3' : 'h-2'}`}
    >
      {all > 0 &&
        parts.map((p) => (p.value > 0 ? <span key={p.label} title={`${p.label} ${p.value}`} style={{ width: `${(p.value / all) * 100}%`, background: p.colour }} /> : null))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; colour: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: i.colour }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}
