// Simple line icons for each status, so the choice reads at a glance
// (client, 14 Dec 2026: "simple vector icons, nothing sophisticated").
// A check means on time and a clock means late, so the two never get mixed up.

import type { ReactNode } from 'react';
import type { PrayerStatus } from '../types';
import { STATUS_FILL } from './colors';

const PATHS: Record<PrayerStatus, ReactNode> = {
  masjid: (
    <>
      <path d="M12 3c-2 1.7-3.1 3.1-3.1 4.5 0 1.3 1.4 2.1 3.1 2.1s3.1-.8 3.1-2.1C15.1 6.1 14 4.7 12 3Z" />
      <path d="M5 21v-7.4a7 7 0 0 1 14 0V21" />
      <path d="M2.5 21h19" />
      <path d="M10 21v-3.1a2 2 0 0 1 4 0V21" />
    </>
  ),
  jamaah: (
    <>
      <circle cx="5.2" cy="7" r="1.8" />
      <circle cx="12" cy="7" r="1.8" />
      <circle cx="18.8" cy="7" r="1.8" />
      <path d="M5.2 11v7.5M12 11v7.5M18.8 11v7.5" />
      <path d="M2 18.8h20" />
    </>
  ),
  on_time: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="m8.2 12.3 2.6 2.6 5.1-5.5" />
    </>
  ),
  late: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 6.9v5.4l3.5 2.1" />
    </>
  ),
  missed: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="m8.9 8.9 6.2 6.2M15.1 8.9l-6.2 6.2" />
    </>
  ),
  excused: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M8.3 12h7.4" />
    </>
  ),
};

export function StatusIcon({ status, size = 16 }: { status: PrayerStatus; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="block flex-none"
    >
      {PATHS[status]}
    </svg>
  );
}

// The icon, white, in a circle of the status's own palette colour: the same
// colour as its ring arc and its dot in the legend (Ziad, 22 Dec 2026).
// Used in the rows and in the sheet.
export function StatusChip({ status, size = 30 }: { status: PrayerStatus; size?: number }) {
  return (
    <span
      className="flex flex-none items-center justify-center rounded-full text-white"
      style={{ width: size, height: size, background: STATUS_FILL[status] }}
    >
      <StatusIcon status={status} size={Math.round(size * 0.55)} />
    </span>
  );
}

export function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="block flex-none">
      <path d="m5.5 12.5 4 4 9-9.5" />
    </svg>
  );
}

// Filled when the Sunnah is logged, an outline when it is not. Unused since
// 22 Dec 2026 (Sunnah is a word now); kept for the design canvas.
export function SunnahStar({ size = 12, className = '', filled = true }: { size?: number; className?: string; filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size} aria-hidden className={`block flex-none ${className}`}
      fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={filled ? 0 : 1.8} strokeLinejoin="round"
    >
      <path d="M12 3.5 13.9 9.3 20 11.2 13.9 13.1 12 19 10.1 13.1 4 11.2 10.1 9.3Z" />
    </svg>
  );
}
