interface SegmentedFieldProps<T extends string> {
  label: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (val: T) => void;
}

export function SegmentedField<T extends string>({
  label,
  value,
  options,
  onChange,
}: SegmentedFieldProps<T>) {
  return (
    <div className="space-y-1.5">
      <span className="block text-[11px] font-semibold tracking-tight text-[#475569] dark:text-[#94A3B8]">
        {label}
      </span>
      <div
        role="group"
        aria-label={label}
        className="flex p-0.5 rounded-lg bg-[#F1F5F9] dark:bg-[#1C212B] border border-[#E2E8F0] dark:border-[#2A313E]"
      >
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt.id)}
              className={`flex-1 px-2 py-1.5 text-[11px] font-medium rounded-md transition-all whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                active
                  ? 'bg-white dark:bg-[#0F766E]/30 text-[#0F766E] dark:text-[#5EEAD4] shadow-[0_1px_2px_rgba(15,23,42,0.08)] font-semibold'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
