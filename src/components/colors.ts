import type { DayState } from '../lib/consistency';
import type { PrayerStatus } from '../types';

// No red anywhere. A miss is grey: shown plainly, not as a failure.
export const STATUS_COLOR: Record<PrayerStatus, string> = {
  jamaah: 'var(--color-green)',
  on_time: 'var(--color-teal)',
  late: 'var(--color-amber)',
  missed: 'var(--color-grey)',
  excused: 'var(--color-purple)',
};

export function dayColor(s: DayState): string {
  if (s === 'full') return 'var(--color-green)';
  if (s === 'partial') return 'var(--color-amber)';
  if (s === 'neutral') return 'var(--color-purple)';
  return 'rgb(255 255 255 / 0.1)';
}

// Text colour on top of dayColor.
export function dayInk(s: DayState): string {
  return s === 'none' ? 'rgb(230 235 244 / 0.5)' : 'rgb(2 6 23 / 0.8)';
}

export function tint(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
}

export function pct(x: number | null): string {
  return x === null ? '—' : `${Math.round(x * 100)}%`;
}
