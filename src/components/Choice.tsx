// Two or more big buttons, one of them chosen. Language and gender pickers.

export function Choice<T extends string>({
  options,
  value,
  onPick,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onPick: (v: T) => void;
}) {
  return (
    <div className="flex gap-2.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onPick(o.value)}
          className={`min-h-14 flex-1 rounded-2xl px-2.5 py-4 text-[15px] ${
            o.value === value ? 'bg-green/18 text-emerald-300' : 'bg-card'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
