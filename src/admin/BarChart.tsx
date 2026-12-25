// Vertical bars over days or hours, one series or a few stacked. Hover, tap or
// focus a bar to read it; "Show numbers" holds every value.

import { useState } from 'react';
import { Card, Legend, More } from './ui';

export interface Series {
  label: string;
  colour: string;
}

export interface Bar {
  label: string; // shown in the readout and the table, e.g. "Mon 30 Nov"
  values: (number | null)[]; // one per series; null = nothing to show
}

export function BarChart({
  title,
  hint,
  series,
  bars,
  format,
  max,
  ticks,
  totalLabel,
  className,
}: {
  title: string;
  hint?: string;
  series: Series[];
  bars: Bar[];
  format: (v: number | null) => string;
  max?: number; // fixed top of the scale, e.g. 1 for a share
  ticks?: string[]; // labels spread under the bars; default: first and last
  totalLabel?: string; // stacked series only: the name of their sum
  className?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const sum = (b: Bar) => b.values.reduce<number>((a, v) => a + (v ?? 0), 0);
  const top = max ?? Math.max(1, ...bars.map(sum));
  const cur = hover === null ? null : bars[hover];
  const read = (b: Bar) =>
    series.length === 1
      ? format(b.values[0] ?? null)
      : [...(totalLabel ? [`${totalLabel} ${format(sum(b))}`] : []), ...series.map((s, i) => `${s.label} ${format(b.values[i] ?? 0)}`)].join(', ');
  const under = ticks ?? [bars[0]?.label ?? '', bars[bars.length - 1]?.label ?? ''];

  return (
    <Card title={title} hint={hint} className={className}>
      <div className="mb-2 flex min-h-5 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[12.5px]">
        {series.length > 1 ? <Legend items={series} /> : <span />}
        <span className="text-muted" aria-live="polite">
          {cur ? (
            <>
              {cur.label}: <b className="font-semibold text-ink">{read(cur)}</b>
            </>
          ) : null}
        </span>
      </div>
      <div className="relative flex gap-2">
        <div className="flex h-36 w-8 flex-none flex-col justify-between text-end text-[11px] leading-none text-faint tabular-nums">
          <span>{format(top)}</span>
          <span>0</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex h-36 items-end border-t border-b border-line" onMouseLeave={() => setHover(null)}>
            {bars.map((b, i) => (
              // The whole column is the hit target, not just the bar.
              <div
                key={b.label + i}
                tabIndex={0}
                role="img"
                aria-label={`${b.label}: ${read(b)}`}
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className={`flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none ${i === hover ? 'bg-card2' : ''}`}
              >
                <div className="flex h-full w-full max-w-6 flex-col-reverse gap-0.5">
                  {series.map((s, j) => {
                    const v = b.values[j] ?? 0;
                    return v > 0 ? (
                      <span key={s.label} className="last:rounded-t-[4px]" style={{ height: `max(2px, ${(v / top) * 100}%)`, background: s.colour }} />
                    ) : null;
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-faint">
            {under.map((t, i) => (
              <span key={t + i}>{t}</span>
            ))}
          </div>
        </div>
      </div>
      <More label="Show numbers">
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-[12.5px]">
            {series.length > 1 && (
              <thead className="text-faint">
                <tr>
                  <th />
                  {series.map((s) => (
                    <th key={s.label} className="py-1 text-end font-normal">{s.label}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {bars.map((b, i) => (
                <tr key={b.label + i} className="border-t border-line">
                  <td className="py-1 text-muted">{b.label}</td>
                  {series.map((s, j) => (
                    <td key={s.label} className="py-1 text-end tabular-nums">{format(b.values[j] ?? null)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </More>
    </Card>
  );
}
