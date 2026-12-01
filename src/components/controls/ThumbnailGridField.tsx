import { CatalogOption } from '../../core/catalog';
import { ThumbnailIcon } from '../ThumbnailIcon';

interface ThumbnailGridFieldProps<T extends string> {
  label: string;
  kind: 'artStyle' | 'hair' | 'eye' | 'eyebrow' | 'mouth' | 'top' | 'bottom' | 'shoe' | 'pattern' | 'accessory';
  value: T;
  options: CatalogOption<T>[];
  columns?: 2 | 3 | 4;
  accent?: string;
  onChange: (val: T) => void;
}

export function ThumbnailGridField<T extends string>({
  label,
  kind,
  value,
  options,
  columns = 3,
  accent,
  onChange,
}: ThumbnailGridFieldProps<T>) {
  const gridCols = columns === 2 ? 'grid-cols-2' : columns === 4 ? 'grid-cols-4' : 'grid-cols-3';
  return (
    <div className="space-y-1.5">
      <span className="block text-[11px] font-semibold tracking-tight text-[#475569] dark:text-[#94A3B8]">
        {label}
      </span>
      <div role="group" aria-label={label} className={`grid ${gridCols} gap-1.5`}>
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              aria-disabled={opt.disabled || undefined}
              disabled={opt.disabled}
              onClick={() => onChange(opt.id)}
              title={opt.disabled ? `${opt.description || opt.label} — indisponível no momento` : opt.description || opt.label}
              className={`flex flex-col items-center justify-center gap-1 px-1.5 py-2 rounded-lg border text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                opt.disabled
                  ? 'border-dashed border-[#D7DCE3] dark:border-[#303744] bg-[#F7F8FA] dark:bg-[#151920] text-[#94A3B8] dark:text-[#64748B] cursor-not-allowed opacity-70'
                  : active
                    ? 'border-[#0F766E] dark:border-[#14B8A6] bg-[#F0FDFA] dark:bg-[#0F766E]/25 text-[#0F766E] dark:text-[#5EEAD4] shadow-[0_1px_2px_rgba(15,118,110,0.12)]'
                    : 'border-[#E2E8F0] dark:border-[#272D38] bg-[#FAFBFD] dark:bg-[#181C24] text-[#475569] dark:text-[#CBD5E1] hover:border-[#94A3B8] dark:hover:border-[#475569] hover:bg-white dark:hover:bg-[#1E232D]'
              }`}
            >
              <ThumbnailIcon kind={kind} id={opt.id} accent={accent ?? '#0F766E'} />
              <span className="text-[10.5px] font-medium leading-tight line-clamp-1 w-full">
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
