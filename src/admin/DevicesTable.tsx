// One row per device. A device is a random id made on the phone; there are no
// names, emails or exact locations to show. Tap a column to sort by it.

import { useState } from 'react';
import type { DeviceList, DeviceRow } from './summary';
import { Card, when, word } from './ui';

// "iPhone or iPad, Safari", or — before the device sent its details.
const phone = (d: DeviceRow) => (d.platform ? [d.platform, d.browser].filter(Boolean).map((x) => word(x as string)).join(', ') : '—');
const from = (d: DeviceRow) => (d.installed === true ? 'Home screen' : d.installed === false ? 'Browser' : '—');

const SORTS = { last_seen: 'Last seen', first_seen: 'First seen', opens: 'Opens', prayers_logged: 'Prayers logged' } as const;
type Sort = keyof typeof SORTS;

const time = (iso: string) => {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
};

export function sortDevices(rows: DeviceRow[], by: Sort): DeviceRow[] {
  const v = (d: DeviceRow) => (by === 'last_seen' || by === 'first_seen' ? time(d[by]) : d[by]);
  return [...rows].sort((a, b) => v(b) - v(a));
}

export function DevicesTable({ list, days }: { list: DeviceList; days: number }) {
  const [by, setBy] = useState<Sort>('last_seen');
  const cut = list.devices.length < list.total;
  const head = (k: Sort, end = false) => (
    <th aria-sort={by === k ? 'descending' : 'none'} className={`py-2 pe-3 font-normal ${end ? 'text-end' : 'text-start'}`}>
      <button type="button" onClick={() => setBy(k)} className={`whitespace-nowrap ${by === k ? 'font-semibold text-ink' : 'text-faint'}`}>
        {SORTS[k]}
        {by === k ? ' ↓' : ''}
      </button>
    </th>
  );
  return (
    <Card
      title="Every device"
      hint={`${cut ? `The newest ${list.devices.length} of ${list.total}` : `${list.total}`} active in the last ${days} days. Tap a column name to sort.`}
    >
      {list.devices.length === 0 ? (
        <div className="text-[13px] text-faint">No devices in this period.</div>
      ) : (
        // Scrolls sideways on a phone instead of squeezing the columns.
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-[740px] text-[13px]">
            <thead className="text-faint">
              <tr>
                <th className="py-2 pe-3 text-start font-normal">Device</th>
                {head('last_seen')}
                {head('first_seen')}
                {head('opens', true)}
                {head('prayers_logged', true)}
                <th className="py-2 pe-3 text-start font-normal">Phone</th>
                <th className="py-2 pe-3 text-start font-normal">Opened from</th>
                <th className="py-2 pe-3 text-start font-normal">User</th>
                <th className="py-2 text-start font-normal">Version</th>
              </tr>
            </thead>
            <tbody>
              {sortDevices(list.devices, by).map((d) => (
                <tr key={d.device} className="border-t border-line">
                  <td className="py-2 pe-3 whitespace-nowrap text-muted" title={d.device}>{d.device.slice(0, 8)}</td>
                  <td className="py-2 pe-3 whitespace-nowrap">{when(d.last_seen)}</td>
                  <td className="py-2 pe-3 whitespace-nowrap text-muted">{when(d.first_seen, false)}</td>
                  <td className="py-2 pe-3 text-end tabular-nums">{d.opens}</td>
                  <td className="py-2 pe-3 text-end tabular-nums">{d.prayers_logged}</td>
                  <td className="py-2 pe-3 whitespace-nowrap">{phone(d)}</td>
                  <td className="py-2 pe-3 whitespace-nowrap">{from(d)}</td>
                  <td className="py-2 pe-3 whitespace-nowrap">
                    {[d.gender === 'male' ? 'Man' : d.gender === 'female' ? 'Woman' : null, d.language ? word(d.language) : null].filter(Boolean).join(', ') || '—'}
                  </td>
                  <td className="py-2">{d.app_version ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
