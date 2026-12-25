// A day as a ring of five arcs, one per prayer: Fajr at the top, then
// clockwise like the sun. An unlogged prayer shows only the grey track.
// The same ring is used at every size: the strip, the month, the day card.

import { PRAYERS, type DayLog } from '../types';
import { STATUS_FILL } from './colors';

export function Ring({
  log,
  size,
  thickness,
  gap = 4,
  outline = false,
  track = 'var(--color-track)',
  label,
  draw = false,
}: {
  log: DayLog | undefined;
  size: number; // px on screen
  thickness: number; // in a 100-unit box
  gap?: number; // space between arcs, same units
  outline?: boolean; // the black ring that marks today
  track?: string;
  label?: string; // set it when the ring is the only thing saying this
  draw?: boolean; // arcs draw in one after another (first open only)
}) {
  const r = 50 - thickness / 2 - (outline ? 7 : 0);
  const circ = 2 * Math.PI * r;
  const seg = circ / PRAYERS.length;
  const len = seg - gap;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={`block flex-none ${draw ? 'ring-draw' : ''}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <circle cx="50" cy="50" r={r} fill="none" stroke={track} strokeWidth={thickness} />
      {PRAYERS.map((p, i) => {
        const st = log?.[p].status;
        if (!st) return null;
        return (
          <circle
            key={p}
            data-arc
            style={draw ? { animationDelay: `${150 + i * 110}ms` } : undefined}
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={STATUS_FILL[st]}
            strokeWidth={thickness}
            strokeDasharray={`${len.toFixed(2)} ${(circ - len).toFixed(2)}`}
            strokeDashoffset={(-(i * seg)).toFixed(2)}
            transform="rotate(-90 50 50)"
          />
        );
      })}
      {outline && <circle cx="50" cy="50" r="47.5" fill="none" stroke="var(--color-accent)" strokeWidth="4.5" />}
    </svg>
  );
}

// One rate as a ring with the number inside. Month: each prayer this month.
export function RateRing({ value, text, color, size = 56 }: { value: number | null; text: string; color: string; size?: number }) {
  const r = 42;
  const circ = 2 * Math.PI * r;
  const len = value === null ? 0 : Math.max(0, Math.min(1, value)) * circ;
  return (
    <span className="relative block flex-none" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden className="block">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-line)" strokeWidth="10" />
        {len > 0 && (
          <circle
            cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
            strokeDasharray={`${len.toFixed(2)} ${circ.toFixed(2)}`} transform="rotate(-90 50 50)"
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-medium">{text}</span>
    </span>
  );
}
