// Home's day strip: the last 30 days, today, and 2 greyed days ahead that
// cannot be tapped. About 7 show at once, with today near the end; swipe for
// older days (28 Dec 2026). A bit of the next older day shows at the edge, so
// it is clear there is more. Even older days are logged from Month.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dateLocale, fmtNum } from '../i18n';
import { isFuture, keyToDate, stripDays } from '../lib/day';
import { useAppStore } from '../store/useAppStore';
import { Ring } from './Ring';

export function DayStrip() {
  const today = useAppStore((s) => s.today);
  const days = useAppStore((s) => s.data.days);
  const lang = useAppStore((s) => s.data.language);
  const selected = useAppStore((s) => s.selectedDay);
  const pick = useAppStore((s) => s.pickDay);
  const box = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(false); // the oldest day is on screen

  // Open on today: the end of the strip. scrollLeft runs backwards in Arabic.
  useLayoutEffect(() => {
    const el = box.current;
    if (el) el.scrollLeft = (lang === 'ar' ? -1 : 1) * el.scrollWidth;
  }, [today, lang]);

  // "Back to today" brings the strip back too.
  useEffect(() => {
    const el = box.current;
    if (el && selected === today) el.scrollTo({ left: (lang === 'ar' ? -1 : 1) * el.scrollWidth, behavior: 'smooth' });
  }, [selected, today, lang]);

  // One swipe too many at either end makes some browsers go back a page, and
  // CSS alone does not stop it. React cannot cancel touchmove, so listen here.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let x = 0;
    let y = 0;
    const start = (e: TouchEvent) => {
      x = e.touches[0]!.clientX;
      y = e.touches[0]!.clientY;
    };
    const move = (e: TouchEvent) => {
      const dx = e.touches[0]!.clientX - x;
      if (!e.cancelable || Math.abs(dx) <= Math.abs(e.touches[0]!.clientY - y)) return; // the page scrolls
      const toOlder = dx > 0 !== (lang === 'ar');
      const at = Math.abs(el.scrollLeft); // 0 is the oldest day
      if (toOlder ? at <= 1 : at >= el.scrollWidth - el.clientWidth - 1) e.preventDefault();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
    };
  }, [lang]);

  const loc = dateLocale(lang);
  return (
    <div
      ref={box}
      onScroll={(e) => {
        const el = e.currentTarget;
        setAtStart(Math.abs(el.scrollLeft) < 4);
      }}
      className={`no-scrollbar -mx-2 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain px-2 pt-1 pb-1 ${atStart ? '' : 'strip-fade'}`}
    >
      {stripDays(today).map((k) => {
        const d = keyToDate(k);
        const fut = isFuture(k, today);
        const isToday = k === today;
        const isSel = k === selected && !isToday;
        return (
          <button
            key={k}
            type="button"
            disabled={fut}
            aria-pressed={k === selected}
            aria-label={d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}
            onClick={() => pick(k)}
            className="flex w-[13.6%] flex-none snap-end scroll-me-2 flex-col items-center gap-[5px] py-1"
          >
            <span className={`text-[10.5px] leading-none font-light ${fut ? 'text-disabled' : 'text-muted'}`}>
              {d.toLocaleDateString(loc, { weekday: lang === 'ar' ? 'narrow' : 'short' })}
            </span>
            <span className={fut ? 'opacity-60' : ''}>
              <Ring log={fut ? undefined : days[k]} size={36} thickness={12.5} gap={6.5} outline={isToday} />
            </span>
            <span
              className={`rounded-full px-[7px] py-[2px] text-[12px] leading-none ${
                isSel ? 'bg-accent font-medium text-white'
                : isToday ? 'font-semibold text-ink'
                : fut ? 'font-light text-disabled' : 'text-ink2'
              }`}
            >
              {fmtNum(d.getDate(), lang)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
