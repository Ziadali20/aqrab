// The five prayers of one day, as rows inside a card.
//   - A logged prayer: its status word and icon. Tap to change it (opens the sheet).
//   - Today's next prayer: marked, with a blue "+". Tap opens the sheet.
//     (Quick log in the row was tried on 22 Dec 2026 and taken out.)
//   - Any other unlogged prayer: a dashed "+" that opens the sheet.
//   - Sunnah: a small "Sunnah" button on every row, green with a check once
//     logged. Its own toggle (R2); it never touches the status.
// Any past day can be logged; future days cannot (R4, changed 22 Dec 2026).
// After a tap the row lights up and its icon pops: that is the feedback. The
// toast comes only when a logged status was changed or removed.

import { useTranslation } from 'react-i18next';
import { nextUnlogged } from '../lib/consistency';
import { isEditable } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import { PRAYERS, type DayKey, type Prayer, type PrayerEntry } from '../types';
import { STATUS_FILL, SUNNAH_FILL, SUNNAH_INK } from './colors';
import { CheckIcon, StatusChip } from './StatusIcon';

// One shared object, so the store selector returns the same value each time.
const EMPTY: PrayerEntry = { status: null, sunnah: false };

function PrayerRow({ day, prayer, readOnly, isNext, compact }: {
  day: DayKey; prayer: Prayer; readOnly: boolean; isNext: boolean; compact: boolean;
}) {
  const { t } = useTranslation();
  const entry = useAppStore((s) => s.data.days[day]?.[prayer] ?? EMPTY);
  const openSheet = useAppStore((s) => s.openSheet);
  const toggleSunnah = useAppStore((s) => s.toggleSunnah);
  // The last tap, if it was on this row: its id restarts the animations.
  const hit = useAppStore((s) => (s.tap && s.tap.day === day && s.tap.prayer === prayer ? s.tap : null));
  const name = t(`prayers.${prayer}`);
  const next = isNext && !readOnly && !entry.status;

  return (
    <div className={`relative ${next ? 'bg-bg' : ''} [&+&]:shadow-[inset_0_1px_0_var(--color-line)]`}>
      {hit?.kind === 'status' && hit.entry.status && (
        <span
          key={hit.id}
          aria-hidden
          className="row-flash pointer-events-none absolute inset-0 opacity-0"
          style={{ background: STATUS_FILL[hit.entry.status] }}
        />
      )}

      <div className={`relative flex items-center gap-1 pe-1.5 ${compact ? 'h-[50px]' : 'h-[56px]'}`}>
        <button
          type="button"
          disabled={readOnly}
          aria-label={`${name}، ${entry.status ? t(`st.${entry.status}`) : t('notLogged')}`}
          onClick={() => openSheet(day, prayer)}
          className="flex h-full min-w-0 flex-1 items-center gap-2.5 ps-[18px] pe-1 text-start"
        >
          {next && <span className="-ms-1.5 h-[22px] w-[3px] flex-none rounded-full bg-accent" />}
          <span className={`flex-1 ${compact ? 'text-[15px]' : 'text-base'} ${entry.status || next ? '' : 'text-muted'} ${next ? 'font-medium' : ''}`}>
            {name}
          </span>
          {entry.status ? (
            <>
              <span className="truncate text-[13.5px] font-light text-ink2">{t(`st.${entry.status}`)}</span>
              <span key={hit?.kind === 'status' ? hit.id : 0} className={hit?.kind === 'status' ? 'pop' : ''}>
                <StatusChip status={entry.status} size={compact ? 28 : 30} />
              </span>
            </>
          ) : (
            <span
              aria-hidden
              className={`flex size-[30px] flex-none items-center justify-center rounded-full ${
                next ? 'bg-accent text-white' : 'text-disabled shadow-[inset_0_0_0_1.5px_#d8d4cc]'
              }`}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 6v12M6 12h12" />
              </svg>
            </span>
          )}
        </button>

        {/* Sunnah: the word, 44px tall to tap, its own toggle. Green once logged.
            One fixed width, so nothing moves when the check appears. */}
        <button
          type="button"
          disabled={readOnly}
          aria-pressed={entry.sunnah}
          aria-label={`${t('sunnah')}، ${name}`}
          onClick={() => toggleSunnah(day, prayer)}
          className="flex h-11 flex-none items-center px-1"
        >
          <span
            key={hit?.kind === 'sunnah' ? hit.id : 0}
            className={`flex h-8 w-[88px] items-center justify-center gap-1 rounded-full text-[12.5px] transition-colors duration-150 ${
              entry.sunnah ? 'font-medium' : 'text-muted shadow-[inset_0_0_0_1.5px_#dcd8d0]'
            } ${hit?.kind === 'sunnah' ? 'pop' : ''}`}
            style={entry.sunnah ? { color: SUNNAH_INK, background: `color-mix(in srgb, ${SUNNAH_FILL} 15%, transparent)` } : undefined}
          >
            {entry.sunnah && <CheckIcon size={13} />}
            {t('sunnah')}
          </span>
        </button>
      </div>

    </div>
  );
}

export function PrayerList({ day, compact = false }: { day: DayKey; compact?: boolean }) {
  const today = useAppStore((s) => s.today);
  const log = useAppStore((s) => s.data.days[day]);
  const readOnly = !isEditable(day, today);
  // Only today gets a "next": on a past day, every gap is just a gap.
  const next = day === today ? nextUnlogged(log) : null;
  return (
    <div className={`shadow-[inset_0_1px_0_var(--color-line)] ${readOnly ? 'opacity-55' : ''}`}>
      {PRAYERS.map((p) => (
        <PrayerRow key={p} day={day} prayer={p} readOnly={readOnly} isNext={p === next} compact={compact} />
      ))}
    </div>
  );
}
