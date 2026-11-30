// This week, Saturday to Friday. Pick a day to fix it. R4 R7

import { useTranslation } from 'react-i18next';
import { PrayerList } from '../components/PrayerRow';
import { WeekRow } from '../components/WeekRow';
import { dateLocale } from '../i18n';
import { isEditable, keyToDate } from '../lib/day';
import { useAppStore } from '../store/useAppStore';

export function Week() {
  const { t } = useTranslation();
  const today = useAppStore((s) => s.today);
  const day = useAppStore((s) => s.weekDay);
  const lang = useAppStore((s) => s.data.language);
  const pick = useAppStore((s) => s.pickWeekDay);

  return (
    <div className="flex flex-col gap-3.5">
      <h1 className="text-[21px] font-semibold">{t('nav.week')}</h1>
      <WeekRow selected={day} onPick={pick} />
      <div className="flex items-center gap-2.5">
        <div className="flex-1 text-[15px] font-medium">
          {day === today ? t('todayLbl') : keyToDate(day).toLocaleDateString(dateLocale(lang), { dateStyle: 'long' })}
        </div>
        {!isEditable(day, today) && <span className="text-[12.5px] text-faint">{t('readOnly')}</span>}
      </div>
      <PrayerList day={day} />
    </div>
  );
}
