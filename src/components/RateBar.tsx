// A labelled bar for a rate. Used by the English-only Admin screens.

export function RateBar({ label, value, text }: { label: string; value: number | null; text: string }) {
  const w = value === null ? 0 : Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="mb-2.5">
      <div className="flex items-center justify-between gap-2.5">
        <span className="text-[13px]">{label}</span>
        <span className="text-[12.5px] text-faint">{text}</span>
      </div>
      <div className="h-[7px] overflow-hidden rounded-full bg-track">
        <i className="block h-full rounded-full bg-green" style={{ width: `${w}%` }} />
      </div>
    </div>
  );
}
