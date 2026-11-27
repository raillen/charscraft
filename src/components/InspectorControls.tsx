import React from 'react';
import {
  ArrowCounterClockwise,
  CaretDown,
  CaretRight,
  DiceFive,
  Lock,
  LockOpen,
} from '@phosphor-icons/react';
import { CatalogOption } from '../core/catalog';
import { ThumbnailIcon } from './ThumbnailIcon';

interface AccordionSectionProps {
  id: string;
  index: number;
  title: string;
  isOpen: boolean;
  onToggle: (id: string) => void;
  locked?: boolean;
  onToggleLock?: () => void;
  onRandomize?: () => void;
  children: React.ReactNode;
}

export const AccordionSection: React.FC<AccordionSectionProps> = ({
  id,
  index,
  title,
  isOpen,
  onToggle,
  locked,
  onToggleLock,
  onRandomize,
  children,
}) => {
  return (
    <section className="border-b border-[#E2E5EA] dark:border-[#262B35]">
      <div className="flex items-center justify-between gap-1 px-3 py-2 bg-[#F8F9FB] dark:bg-[#191C22] hover:bg-[#F0F2F6] dark:hover:bg-[#1F232B] transition-colors">
        <button
          type="button"
          onClick={() => onToggle(id)}
          aria-expanded={isOpen}
          className="flex items-center gap-2 flex-1 min-w-0 text-left py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
        >
          {isOpen ? (
            <CaretDown size={13} weight="bold" className="text-[#64748B] shrink-0" />
          ) : (
            <CaretRight size={13} weight="bold" className="text-[#64748B] shrink-0" />
          )}
          <span className="font-mono-num text-[11px] text-[#8A94A6] shrink-0">
            {String(index).padStart(2, '0')}.
          </span>
          <span className="text-[12.5px] font-semibold text-[#181A1F] dark:text-[#F1F3F5] truncate">
            {title}
          </span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          {onRandomize && (
            <button
              type="button"
              onClick={onRandomize}
              title={`Randomizar ${title}`}
              aria-label={`Randomizar ${title}`}
              className="p-1.5 rounded text-[#64748B] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <DiceFive size={14} />
            </button>
          )}
          {onToggleLock && (
            <button
              type="button"
              onClick={onToggleLock}
              title={locked ? `Desbloquear ${title}` : `Bloquear ${title} na randomização`}
              aria-label={locked ? `Desbloquear ${title}` : `Bloquear ${title}`}
              className={`p-1.5 rounded transition-colors ${
                locked
                  ? 'text-[#D97706] bg-[#FEF3C7] dark:bg-[#78350F]/40'
                  : 'text-[#8A94A6] hover:text-[#181A1F] dark:hover:text-[#F1F3F5] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {locked ? <Lock size={13} weight="fill" /> : <LockOpen size={13} />}
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="px-3.5 py-3 space-y-3 bg-white dark:bg-[#14171C]">
          {children}
        </div>
      )}
    </section>
  );
};

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue?: number;
  locked?: boolean;
  onToggleLock?: () => void;
  onChange: (val: number) => void;
  tooltip?: string;
}

export const SliderField: React.FC<SliderFieldProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  unit = '',
  defaultValue,
  locked,
  onToggleLock,
  onChange,
  tooltip,
}) => {
  const decimals = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  const inputId = `slider-${label.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          title={tooltip}
          className="text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1] truncate"
        >
          {label}
        </label>
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            aria-label={`${label} valor numérico`}
            value={Number(value.toFixed(decimals))}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) {
                onChange(Math.min(max, Math.max(min, v)));
              }
            }}
            className="w-14 px-1.5 py-0.5 text-right font-mono-num text-[11px] bg-[#F4F5F7] dark:bg-[#1E222A] border border-[#E2E5EA] dark:border-[#2C323F] rounded text-[#181A1F] dark:text-[#F1F3F5] focus:outline-none focus:border-[#2563EB]"
          />
          {unit && <span className="text-[10.5px] text-[#8A94A6] font-mono-num">{unit}</span>}
          {defaultValue !== undefined && Math.abs(value - defaultValue) > step * 0.5 && (
            <button
              type="button"
              onClick={() => onChange(defaultValue)}
              title={`Resetar ${label}`}
              aria-label={`Resetar ${label}`}
              className="p-0.5 text-[#8A94A6] hover:text-[#2563EB] transition-colors"
            >
              <ArrowCounterClockwise size={12} />
            </button>
          )}
          {onToggleLock && (
            <button
              type="button"
              onClick={onToggleLock}
              title={locked ? `Desbloquear ${label}` : `Bloquear ${label}`}
              aria-label={locked ? `Desbloquear ${label}` : `Bloquear ${label}`}
              className={`p-0.5 rounded ${
                locked ? 'text-[#D97706]' : 'text-[#94A3B8] hover:text-[#475569]'
              }`}
            >
              {locked ? <Lock size={11} weight="fill" /> : <LockOpen size={11} />}
            </button>
          )}
        </div>
      </div>
      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider w-full"
      />
    </div>
  );
};

interface ColorFieldProps {
  label: string;
  value: string;
  swatches?: string[];
  locked?: boolean;
  onToggleLock?: () => void;
  onChange: (hex: string) => void;
}

export const ColorField: React.FC<ColorFieldProps> = ({
  label,
  value,
  swatches,
  locked,
  onToggleLock,
  onChange,
}) => {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">{label}</span>
        <div className="flex items-center gap-1.5">
          <label className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[#F4F5F7] dark:bg-[#1E222A] border border-[#E2E5EA] dark:border-[#2C323F] cursor-pointer">
            <input
              type="color"
              aria-label={label}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className="w-4 h-4 border-0 bg-transparent cursor-pointer p-0"
            />
            <span className="font-mono-num text-[10.5px] uppercase text-[#475569] dark:text-[#CBD5E1]">
              {value}
            </span>
          </label>
          {onToggleLock && (
            <button
              type="button"
              onClick={onToggleLock}
              aria-label={locked ? `Desbloquear ${label}` : `Bloquear ${label}`}
              className={`p-0.5 ${locked ? 'text-[#D97706]' : 'text-[#94A3B8] hover:text-[#475569]'}`}
            >
              {locked ? <Lock size={11} weight="fill" /> : <LockOpen size={11} />}
            </button>
          )}
        </div>
      </div>
      {swatches && swatches.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {swatches.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onChange(hex)}
              aria-label={`Cor ${hex}`}
              className={`w-5 h-5 rounded-sm border transition-transform hover:scale-110 ${
                value.toLowerCase() === hex.toLowerCase()
                  ? 'border-[#2563EB] ring-1 ring-[#2563EB]'
                  : 'border-black/15 dark:border-white/15'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      )}
    </div>
  );
};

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
    <div className="space-y-1">
      <span className="block text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">{label}</span>
      <div className="flex p-0.5 rounded bg-[#F1F3F6] dark:bg-[#1C2028] border border-[#E2E5EA] dark:border-[#2A303C]">
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`flex-1 px-2 py-1 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap truncate ${
                active
                  ? 'bg-white dark:bg-[#2A3140] text-[#181A1F] dark:text-[#F8FAFC] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#181A1F] dark:hover:text-[#F1F3F5]'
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

interface SwitchFieldProps {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
  description?: string;
}

export const SwitchField: React.FC<SwitchFieldProps> = ({
  label,
  checked,
  onChange,
  description,
}) => {
  return (
    <label className="flex items-center justify-between gap-2 cursor-pointer select-none py-0.5">
      <div className="min-w-0">
        <span className="block text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">{label}</span>
        {description && (
          <span className="block text-[10.5px] text-[#8A94A6] leading-tight">{description}</span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
          checked ? 'bg-[#2563EB]' : 'bg-[#CBD5E1] dark:bg-[#333B4A]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
          }`}
        />
      </button>
    </label>
  );
};

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (val: T) => void;
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: SelectFieldProps<T>) {
  const id = `select-${label.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1] shrink-0">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="w-40 px-2 py-1 text-[11.5px] bg-[#F4F5F7] dark:bg-[#1E222A] border border-[#E2E5EA] dark:border-[#2C323F] rounded text-[#181A1F] dark:text-[#F1F3F5] focus:outline-none focus:border-[#2563EB]"
      >
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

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
      <span className="block text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">{label}</span>
      <div className={`grid ${gridCols} gap-1.5`}>
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              title={opt.description || opt.label}
              className={`flex flex-col items-center justify-center gap-1 p-1.5 rounded border text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                active
                  ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#1D4ED8] dark:text-[#93C5FD]'
                  : 'border-[#E2E5EA] dark:border-[#272D38] bg-[#FAFBFD] dark:bg-[#181C23] text-[#475569] dark:text-[#CBD5E1] hover:border-[#B6C0CE] dark:hover:border-[#3D4657]'
              }`}
            >
              <ThumbnailIcon kind={kind} id={opt.id} accent={accent} />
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
