import React from 'react';
import { CaretDown, CaretRight, DiceFive, Lock, LockOpen } from '@phosphor-icons/react';

interface AccordionSectionProps {
  id: string;
  index?: number;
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
  title,
  isOpen,
  onToggle,
  locked,
  onToggleLock,
  onRandomize,
  children,
}) => {
  return (
    <section className="rounded-xl border border-[#E2E8F0] dark:border-[#262C37] bg-white dark:bg-[#171B22] overflow-hidden">
      <div className="flex items-center justify-between gap-1 px-3 py-2 bg-[#F8FAFC] dark:bg-[#1B2029] hover:bg-[#F1F5F9] dark:hover:bg-[#202631] transition-colors">
        <button
          type="button"
          onClick={() => onToggle(id)}
          aria-expanded={isOpen}
          className="flex items-center gap-2 flex-1 min-w-0 text-left py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded"
        >
          {isOpen ? (
            <CaretDown size={13} weight="bold" className="text-[#0F766E] dark:text-[#14B8A6] shrink-0" />
          ) : (
            <CaretRight size={13} weight="bold" className="text-[#64748B] shrink-0" />
          )}
          <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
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
              className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F766E] dark:hover:text-[#5EEAD4] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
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
              className={`p-1.5 rounded-md transition-colors ${
                locked
                  ? 'text-[#D97706] bg-[#FEF3C7] dark:bg-[#78350F]/40'
                  : 'text-[#8A94A6] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {locked ? <Lock size={13} weight="fill" /> : <LockOpen size={13} />}
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="px-3 py-3 space-y-3 bg-white dark:bg-[#151920] border-t border-[#E2E8F0] dark:border-[#242A35]">
          {children}
        </div>
      )}
    </section>
  );
};
