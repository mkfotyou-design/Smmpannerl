import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export const CurrencySelector: React.FC<{
  className?: string;
  align?: 'left' | 'right';
}> = ({ className = '', align = 'right' }) => {
  const { bootstrap, activeCurrency, setActiveCurrencyCode } = useApp();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const currencies = bootstrap?.currencies ?? [activeCurrency];

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Select currency"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[14px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer select-none"
      >
        <span className="inline-flex items-center justify-center w-4 h-4 rounded-[6px] bg-white/20 text-[11px] font-mono leading-none">
          {activeCurrency.symbol}
        </span>
        <span className="tracking-wide">{activeCurrency.code}</span>
        <ChevronDown className={`w-3.5 h-3.5 opacity-90 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2 z-50 w-64 rounded-[18px] bg-white dark:bg-[#111A24] border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.04] flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Display Currency
            </span>
            <span className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
              {currencies.length} active
            </span>
          </div>
          <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
            {currencies.map((cur) => {
              const selected = cur.code === activeCurrency.code;
              const rate = Number(cur.rateToUsd) || 1;
              return (
                <button
                  key={cur.code}
                  type="button"
                  onClick={() => {
                    setActiveCurrencyCode(cur.code);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 rounded-[13px] text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                      : 'hover:bg-slate-100/80 dark:hover:bg-white/[0.06] text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-[11px] flex items-center justify-center text-sm font-mono font-bold shrink-0 ${
                        selected
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {cur.symbol}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-tight flex items-center gap-1.5">
                        <span>{cur.code}</span>
                        <span className="font-normal text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          · {cur.name}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        1 USD = {rate.toFixed(rate >= 10 ? 2 : 4)} {cur.code}
                      </div>
                    </div>
                  </div>
                  {selected && (
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
