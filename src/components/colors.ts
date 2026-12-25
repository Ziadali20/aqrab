import type { PrayerStatus } from '../types';

// Status colours, best to worst (order: client, 14 Dec 2026). Palette
// "teal-green" picked by Ziad on 22 Dec 2026: one colour per status, no
// repeated green. Missed is red here and on the rings only — never on the
// consistency number or any total.
// FILL is the palette: ring arcs, legend dots, and the status icon circles
// (a white icon on the fill). INK is a darker shade, used only for small
// text on a light tint of the fill (the Sunnah word), so it reads at 4.5:1.
export const STATUS_FILL: Record<PrayerStatus, string> = {
  masjid: '#0e5e6f', // deep teal: the best
  jamaah: '#1f9a8a', // teal green
  on_time: '#6cc4a4', // mint
  late: '#f0a541', // amber
  missed: '#e4572e', // red-orange
  excused: '#9a88d8', // lavender
};

export const STATUS_INK: Record<PrayerStatus, string> = {
  masjid: '#0e5e6f',
  jamaah: '#18786c',
  on_time: '#437a66',
  late: '#956628',
  missed: '#b64625',
  excused: '#7265a0',
};

// Sunnah when logged: green, like a prayed prayer (Ziad, 22 Dec 2026).
export const SUNNAH_FILL = STATUS_FILL.jamaah;
export const SUNNAH_INK = STATUS_INK.jamaah; // 4.5:1 on its tint

// For the English-only Admin screens: "78%" or a dash.
export function pct(x: number | null): string {
  return x === null ? '—' : `${Math.round(x * 100)}%`;
}
